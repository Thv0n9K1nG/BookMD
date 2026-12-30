use crate::error::AppError;
use std::path::{Path, PathBuf};

/// RAII guard that removes a temporary print HTML file when dropped.
struct TempHtmlGuard {
    path: PathBuf,
}

impl TempHtmlGuard {
    fn create(html_content: &str) -> Result<Self, String> {
        let temp_path = std::env::temp_dir().join(format!(
            "bookmd-print-{}.html",
            uuid::Uuid::new_v4()
        ));
        std::fs::write(&temp_path, html_content)
            .map_err(|e| format!("Failed to write temporary print HTML: {e}"))?;
        Ok(Self { path: temp_path })
    }
}

impl Drop for TempHtmlGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.path);
    }
}

#[cfg(any(windows, test))]
fn clamp_print_margin_in(value: Option<f64>, default_mm: f64) -> f64 {
    const MIN_MARGIN_IN: f64 = 0.0;
    const MAX_MARGIN_IN: f64 = 3.0;
    match value {
        Some(v) if v.is_finite() => v.clamp(MIN_MARGIN_IN, MAX_MARGIN_IN),
        _ => default_mm / 25.4,
    }
}

#[cfg(any(windows, test))]
fn file_path_to_url(path: &Path) -> Result<tauri::Url, String> {
    tauri::Url::from_file_path(path).map_err(|_| {
        format!(
            "Failed to convert temp HTML path to file URL: {}",
            path.display()
        )
    })
}

#[cfg(windows)]
struct WindowDestroyGuard(Option<tauri::WebviewWindow>);

#[cfg(windows)]
impl Drop for WindowDestroyGuard {
    fn drop(&mut self) {
        if let Some(win) = self.0.take() {
            let _ = win.destroy();
        }
    }
}

/// Render standalone print HTML into a PDF file via a hidden WebView2 window.
/// Saves directly to `destination` without a second OS print dialog and sets PDF title metadata
/// from the loaded document's `<title>`.
#[cfg(windows)]
pub async fn print_html_to_pdf(
    app_handle: tauri::AppHandle,
    html_content: String,
    destination: String,
    title: String,
    margin_top_in: Option<f64>,
    margin_bottom_in: Option<f64>,
) -> Result<String, String> {
    use std::sync::{Arc, Mutex};
    use std::time::Duration;
    use tokio::sync::oneshot;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2PrintSettings, ICoreWebView2_2, ICoreWebView2_7,
        ICoreWebView2Environment6,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows_core::{Interface, HSTRING};

    let dest_trimmed = destination.trim();
    if dest_trimmed.is_empty() {
        return Err("PDF destination path cannot be empty".to_string());
    }

    let dest_path = Path::new(dest_trimmed);
    if let Some(parent) = dest_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create destination folder: {e}"))?;
        }
    }

    // Write HTML to a temp file rather than NavigateToString so large documents (>2 MB with embedded images) work.
    let temp_html = TempHtmlGuard::create(&html_content)?;
    let file_url = file_path_to_url(&temp_html.path)?;

    let (load_tx, load_rx) = oneshot::channel::<()>();
    let load_tx_cb = Arc::new(Mutex::new(Some(load_tx)));

    let window_label = format!("print-pdf-{}", uuid::Uuid::new_v4().simple());
    let window_title = if title.trim().is_empty() {
        "Document"
    } else {
        title.trim()
    };

    let print_window = tauri::WebviewWindowBuilder::new(
        &app_handle,
        window_label,
        tauri::WebviewUrl::External(file_url),
    )
    .title(window_title)
    .visible(false)
    .skip_taskbar(true)
    .focused(false)
    .inner_size(794.0, 1123.0)
    .on_page_load(move |_window, payload| {
        if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
            && payload.url().scheme() == "file"
        {
            if let Ok(mut guard) = load_tx_cb.lock() {
                if let Some(tx) = guard.take() {
                    let _ = tx.send(());
                }
            }
        }
    })
    .build()
    .map_err(|e| format!("Failed to create hidden print webview: {e}"))?;

    let _window_guard = WindowDestroyGuard(Some(print_window.clone()));

    tokio::time::timeout(Duration::from_secs(30), load_rx)
        .await
        .map_err(|_| "Timed out waiting for PDF document to finish loading".to_string())?
        .map_err(|_| "Print webview closed before finishing page load".to_string())?;

    // Brief yield so layout and web fonts settle before invoking PrintToPdf.
    tokio::time::sleep(Duration::from_millis(60)).await;

    let top_in = clamp_print_margin_in(margin_top_in, 18.0);
    let bottom_in = clamp_print_margin_in(margin_bottom_in, 18.0);
    let side_in = 16.0 / 25.4;

    let (pdf_tx, pdf_rx) = oneshot::channel::<Result<String, String>>();
    let pdf_tx_init = Arc::new(Mutex::new(Some(pdf_tx)));
    let dest_owned = dest_trimmed.to_string();

    print_window
        .with_webview(move |webview| {
            let dest_for_cb = dest_owned.clone();
            let pdf_tx_cb = Arc::clone(&pdf_tx_init);

            let start_res: windows_core::Result<()> = (|| unsafe {
                let core = webview.controller().CoreWebView2()?;
                let core2: ICoreWebView2_2 = core.cast()?;
                let env6: ICoreWebView2Environment6 = core2.Environment()?.cast()?;
                let settings: ICoreWebView2PrintSettings = env6.CreatePrintSettings()?;

                // A4 paper size (210mm x 297mm)
                settings.SetPageWidth(8.2677)?;
                settings.SetPageHeight(11.6929)?;
                settings.SetMarginTop(top_in)?;
                settings.SetMarginBottom(bottom_in)?;
                settings.SetMarginLeft(side_in)?;
                settings.SetMarginRight(side_in)?;
                settings.SetShouldPrintBackgrounds(true)?;
                settings.SetShouldPrintHeaderAndFooter(false)?;

                let core7: ICoreWebView2_7 = core.cast()?;
                let dest_hstring = HSTRING::from(dest_owned.as_str());
                let handler = PrintToPdfCompletedHandler::create(Box::new(
                    move |res: windows_core::Result<()>, is_success: bool| {
                        let outcome = match res {
                            Err(e) => Err(format!("WebView2 PrintToPdf error: {e}")),
                            Ok(()) if !is_success => {
                                Err("WebView2 PrintToPdf failed to produce output".to_string())
                            }
                            Ok(()) => Ok(dest_for_cb.clone()),
                        };
                        if let Ok(mut guard) = pdf_tx_cb.lock() {
                            if let Some(tx) = guard.take() {
                                let _ = tx.send(outcome);
                            }
                        }
                        Ok(())
                    },
                ));

                core7.PrintToPdf(&dest_hstring, &settings, &handler)?;
                Ok(())
            })();

            if let Err(e) = start_res {
                if let Ok(mut guard) = pdf_tx_init.lock() {
                    if let Some(tx) = guard.take() {
                        let _ = tx.send(Err(format!("Failed to start WebView2 PrintToPdf: {e}")));
                    }
                }
            }
        })
        .map_err(|e| format!("Failed to access print webview COM controller: {e}"))?;

    tokio::time::timeout(Duration::from_secs(60), pdf_rx)
        .await
        .map_err(|_| "Timed out waiting for WebView2 PrintToPdf completion".to_string())?
        .map_err(|_| "PrintToPdf completion channel closed unexpectedly".to_string())?
}

#[cfg(not(windows))]
pub async fn print_html_to_pdf(
    _app_handle: tauri::AppHandle,
    _html_content: String,
    _destination: String,
    _title: String,
    _margin_top_in: Option<f64>,
    _margin_bottom_in: Option<f64>,
) -> Result<String, String> {
    Err("Native PrintToPdf is currently only supported on Windows".to_string())
}

/// Export markdown content to PDF using HTML rendering
/// Uses Tauri's webview print capability for consistent preview-to-PDF output
pub fn export_pdf(
    workspace_path: &str,
    markdown_file: &str,
    html_content: &str,
    destination: &str,
) -> Result<String, AppError> {
    let dest_path = std::path::Path::new(destination);
    
    // Create parent directory if needed
    if let Some(parent) = dest_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    // Build a standalone HTML document with embedded CSS for export
    let full_html = build_export_html(html_content, markdown_file);
    
    if !destination.is_empty() {
        std::fs::write(dest_path, &full_html)?;
        Ok(destination.to_string())
    } else {
        let temp_html_path = std::path::Path::new(workspace_path)
            .join(".bookmd_export_temp.html");
        std::fs::write(&temp_html_path, &full_html)?;
        Ok(temp_html_path.to_string_lossy().to_string())
    }
}

/// Clean up temporary export files
#[allow(dead_code)]
pub fn cleanup_export(workspace_path: &str) -> Result<(), AppError> {
    let temp_path = std::path::Path::new(workspace_path)
        .join(".bookmd_export_temp.html");
    if temp_path.exists() {
        std::fs::remove_file(&temp_path)?;
    }
    Ok(())
}

fn build_export_html(content: &str, title: &str) -> String {
    format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>{title}</title>
<style>
body {{
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    line-height: 1.6;
    color: #1a1a2e;
    max-width: 800px;
    margin: 0 auto;
    padding: 40px 20px;
}}
h1, h2, h3, h4, h5, h6 {{ color: #16213e; margin-top: 1.5em; }}
h1 {{ font-size: 2em; border-bottom: 2px solid #e2e8f0; padding-bottom: 0.3em; }}
h2 {{ font-size: 1.5em; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.2em; }}
code {{
    background: #f1f5f9 !important;
    color: #4338ca !important;
    border: 1px solid #e2e8f0;
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 0.9em;
    font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
}}
pre {{
    background: #f8fafc !important;
    color: #0f172a !important;
    border: 1px solid #cbd5e1;
    padding: 12px 14px;
    border-radius: 6px;
    line-height: 1.55;
    tab-size: 4;
    font-variant-ligatures: none;
    white-space: pre-wrap !important;
    word-break: normal !important;
    overflow-wrap: anywhere !important;
    overflow: visible !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
}}
pre code {{
    background: transparent !important;
    color: #0f172a !important;
    border: none;
    padding: 0;
    white-space: pre-wrap !important;
    word-break: normal !important;
    overflow-wrap: anywhere !important;
}}
.code-block-wrapper {{
    margin: 1em 0;
    overflow: visible !important;
}}
.code-block-wrapper pre {{
    margin: 0;
}}
.code-copy-btn, .mermaid-copy-btn {{
    display: none !important;
}}
blockquote {{
    border-left: 4px solid #6366f1;
    margin: 1em 0;
    padding: 0.5em 1em;
    background: #f8fafc;
    color: #475569;
}}
table {{
    border-collapse: collapse;
    width: 100%;
    margin: 1em 0;
}}
th, td {{
    border: 1px solid #e2e8f0;
    padding: 8px 12px;
    text-align: left;
}}
th {{ background: #f1f5f9; font-weight: 600; }}
img {{ max-width: 100%; height: auto; border-radius: 4px; }}
a {{ color: #6366f1; }}
hr {{ border: none; border-top: 1px solid #e2e8f0; margin: 2em 0; }}
</style>
</head>
<body>
{content}
</body>
</html>"#,
        content = content
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn temp_html_guard_writes_utf8_and_cleans_up_on_drop() {
        let html = "<!doctype html><html><head><title>Báo cáo Lab 1</title></head><body>Hi</body></html>";
        let path_copy: PathBuf;
        {
            let guard = TempHtmlGuard::create(html).expect("should create temp print file");
            path_copy = guard.path.clone();
            assert!(path_copy.exists());
            let disk = std::fs::read_to_string(&path_copy).expect("should read temp html");
            assert_eq!(disk, html);
            let url = file_path_to_url(&path_copy).expect("should turn temp path into file:// URL");
            assert_eq!(url.scheme(), "file");
        }
        assert!(!path_copy.exists(), "temp file must be removed when TempHtmlGuard drops");
    }

    #[test]
    fn clamp_print_margin_handles_defaults_and_bounds() {
        let default_18mm = 18.0 / 25.4;
        assert!((clamp_print_margin_in(None, 18.0) - default_18mm).abs() < 1e-9);
        assert!((clamp_print_margin_in(Some(f64::NAN), 18.0) - default_18mm).abs() < 1e-9);
        assert!((clamp_print_margin_in(Some(-1.0), 18.0) - 0.0).abs() < 1e-9);
        assert!((clamp_print_margin_in(Some(10.0), 18.0) - 3.0).abs() < 1e-9);
        assert!((clamp_print_margin_in(Some(0.866), 18.0) - 0.866).abs() < 1e-9);
    }

    #[test]
    fn build_export_html_restores_inline_code_and_removes_left_stripe() {
        let html = build_export_html("<pre><code>let x = 1;</code></pre>", "My Report");
        assert!(html.contains("<title>My Report</title>"));
        assert!(html.contains("color: #4338ca !important;"));
        assert!(html.contains("border: 1px solid #e2e8f0;"));
        assert!(!html.contains("border-left: 3pt solid #4f46e5"));
    }
}
