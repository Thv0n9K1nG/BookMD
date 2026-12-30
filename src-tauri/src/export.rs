use crate::error::AppError;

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
    color: #0f172a !important;
    border: 1px solid #cbd5e1;
    padding: 0.2em 0.4em;
    border-radius: 3px;
    font-size: 0.9em;
    font-family: 'JetBrains Mono', 'Cascadia Mono', 'Consolas', 'Courier New', monospace;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
}}
pre {{
    background: #f8fafc !important;
    color: #0f172a !important;
    border: 1px solid #cbd5e1;
    border-left: 3pt solid #4f46e5;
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
