import MarkdownIt from 'markdown-it';
import { resolveImageSource } from './imagePath';
import { readImageData } from '../services/ipc';
import { markdownMathPlugin } from './markdownMath';
import { markdownMermaidPlugin } from './markdownMermaid';
import { PdfExportConfig } from '../types';
import footnote from 'markdown-it-footnote';
import mermaid from 'mermaid';

export const DEFAULT_PDF_EXPORT_CONFIG: PdfExportConfig = {
  enableHeader: false,
  headerLeft: '{title}',
  headerCenter: '',
  headerRight: '{date}',
  enableFooter: false,
  footerLeft: '{workspace}',
  footerCenter: '',
  footerRight: '{page} / {pages}',
  showDivider: true,
  hideOnFirstPage: false,
  fontSizePt: 9,
  textColor: '#64748b',
};

export interface PdfTemplateVars {
  title: string;
  date: string;
  workspace: string;
}

function escapeCssStringLiteral(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ');
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeCssColor(color: string | undefined): string {
  if (!color) return '#64748b';
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\)$/i.test(trimmed)) return trimmed;
  return '#64748b';
}

/**
 * Sanitizes a user-provided or extracted string into a clean PDF document title / filename stem.
 */
export function sanitizePdfFileName(rawName: string): string {
  if (!rawName) return '';
  const cleaned = rawName
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/\s*[:/\\|]+\s*/g, ' - ')
    .replace(/[<>"?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');

  if (cleaned.length <= 120) return cleaned;
  const sliced = cleaned.slice(0, 120);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).replace(/^[.\s-]+|[.\s-]+$/g, '');
}

/**
 * Extracts the file stem (without `.pdf`) from a chosen save path for PDF Title metadata.
 */
export function extractPdfTitleFromPath(filePath: string, fallbackTitle = 'Document'): string {
  const base = (filePath || '').replace(/\\/g, '/').split('/').pop() || '';
  const withoutExt = base.replace(/\.pdf$/i, '').trim();
  return withoutExt || sanitizePdfFileName(fallbackTitle) || 'Document';
}

/**
 * Resolves the default directory path for opening the PDF Save File dialog next to the active Markdown file.
 */
export function resolveDefaultPdfDirectory(relativePath: string, workspacePath?: string): string {
  const normRel = (relativePath || '').replace(/\\/g, '/');
  const lastSlash = normRel.lastIndexOf('/');
  const relDir = lastSlash > 0 ? normRel.slice(0, lastSlash) : '';
  const isAbsRel = /^[a-zA-Z]:\//.test(normRel) || normRel.startsWith('/') || normRel.startsWith('//');

  if (isAbsRel) {
    return relDir;
  }

  const cleanWs = (workspacePath || '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (!cleanWs) return relDir;
  return relDir ? `${cleanWs}/${relDir}` : cleanWs;
}

/**
 * Extracts a default PDF file name from the first meaningful line of the Markdown document
 * (typically the H1 heading), falling back to the Markdown file name when empty.
 */
export function extractDefaultPdfTitle(markdownContent: string, fallbackFileName: string): string {
  const normalizedFallback =
    sanitizePdfFileName((fallbackFileName || '').replace(/\.(md|markdown|txt)$/i, '')) || 'Document';

  if (!markdownContent || !markdownContent.trim()) {
    return normalizedFallback;
  }

  const lines = markdownContent.replace(/^\uFEFF/, '').split(/\r?\n/);
  let idx = 0;

  // Skip leading blank lines before checking optional YAML frontmatter
  while (idx < lines.length && !lines[idx].trim()) {
    idx++;
  }
  if (idx < lines.length && lines[idx].trim() === '---') {
    let closeIdx = idx + 1;
    while (closeIdx < lines.length && lines[closeIdx].trim() !== '---' && lines[closeIdx].trim() !== '...') {
      closeIdx++;
    }
    if (closeIdx < lines.length) {
      idx = closeIdx + 1;
    }
  }

  let candidate = '';
  for (; idx < lines.length; idx++) {
    const trimmed = lines[idx].trim();
    if (!trimmed) continue;
    if (/^<!--[\s\S]*-->$/.test(trimmed)) continue;
    if (/^(?:[-*_]){3,}$/.test(trimmed)) continue;
    candidate = trimmed;
    break;
  }

  if (!candidate) {
    return normalizedFallback;
  }

  // Strip Markdown heading/list/blockquote prefixes and inline formatting syntax
  const plainText = candidate
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/^\s*(?:>\s*)+/, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .trim();

  return sanitizePdfFileName(plainText) || normalizedFallback;
}

/**
 * Formats a header/footer template string for preview display (substituting {page} and {pages} placeholders too).
 */
export function formatPdfTemplatePreview(
  template: string,
  vars: PdfTemplateVars & { page?: string; pages?: string }
): string {
  if (!template) return '';
  return template
    .replace(/\{title\}/gi, vars.title)
    .replace(/\{date\}/gi, vars.date)
    .replace(/\{workspace\}/gi, vars.workspace)
    .replace(/\{page\}/gi, vars.page ?? '1')
    .replace(/\{pages\}/gi, vars.pages ?? '5');
}

/**
 * Converts a template string containing {title}, {date}, {workspace}, {page}, {pages}
 * into a CSS `content` expression using CSS `counter(page)` and `counter(pages)`.
 */
export function templateToCssContent(template: string, vars: PdfTemplateVars): string {
  if (!template || !template.trim()) return 'none';

  const resolvedStatic = template
    .replace(/\{title\}/gi, vars.title)
    .replace(/\{date\}/gi, vars.date)
    .replace(/\{workspace\}/gi, vars.workspace);

  const tokens = resolvedStatic.split(/(\{page\}|\{pages\})/gi).filter((part) => part.length > 0);
  if (tokens.length === 0) return 'none';

  const cssParts = tokens.map((part) => {
    const lower = part.toLowerCase();
    if (lower === '{page}') return 'counter(page)';
    if (lower === '{pages}') return 'counter(pages)';
    return `"${escapeCssStringLiteral(part)}"`;
  });

  return cssParts.join(' ');
}

/**
 * Generates CSS `@page` rules with custom margin boxes for PDF header & footer.
 */
export function buildPagedHeaderFooterCss(
  config: PdfExportConfig | undefined,
  vars: PdfTemplateVars
): string {
  const cfg = config || DEFAULT_PDF_EXPORT_CONFIG;

  const hasHeader =
    cfg.enableHeader &&
    [cfg.headerLeft, cfg.headerCenter, cfg.headerRight].some((s) => Boolean(s && s.trim()));
  const hasFooter =
    cfg.enableFooter &&
    [cfg.footerLeft, cfg.footerCenter, cfg.footerRight].some((s) => Boolean(s && s.trim()));

  const topMargin = hasHeader ? '22mm' : '18mm';
  const bottomMargin = hasFooter ? '22mm' : '18mm';

  // Empty string margin boxes (content: "") override and suppress Chromium/WebView2's built-in
  // default header/footer (such as the "tauri.localhost" URL footer) even when custom header/footer are off.
  const suppressEdgeBoxes = (slots: string[], clearBorders = false): string =>
    slots
      .map((slot) =>
        clearBorders
          ? `\n      ${slot} { content: ""; border: none; padding: 0; margin: 0; }`
          : `\n      ${slot} { content: ""; }`
      )
      .join('');

  const topSlots = ['@top-left', '@top-center', '@top-right'];
  const bottomSlots = ['@bottom-left', '@bottom-center', '@bottom-right'];

  const fontSizePt = Math.min(14, Math.max(7, Number(cfg.fontSizePt) || 9));
  const textColor = sanitizeCssColor(cfg.textColor);
  const sharedBoxStyle = `font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: ${fontSizePt}pt; color: ${textColor}; white-space: nowrap;`;

  const headerDividerStyle = cfg.showDivider
    ? 'border-bottom: 0.5pt solid #cbd5e1; padding-bottom: 4pt; margin-bottom: 4pt;'
    : '';
  const footerDividerStyle = cfg.showDivider
    ? 'border-top: 0.5pt solid #cbd5e1; padding-top: 4pt; margin-top: 4pt;'
    : '';

  const buildSlotRule = (slot: string, text: string, extraStyle: string) => {
    const contentExpr = text && text.trim() ? templateToCssContent(text, vars) : cfg.showDivider ? '""' : 'none';
    if (contentExpr === 'none') return '';
    return `\n      ${slot} {\n        content: ${contentExpr};\n        ${sharedBoxStyle}\n        ${extraStyle}\n      }`;
  };

  const headerCss = hasHeader
    ? buildSlotRule('@top-left', cfg.headerLeft, `${headerDividerStyle} vertical-align: bottom; text-align: left;`) +
      buildSlotRule('@top-center', cfg.headerCenter, `${headerDividerStyle} vertical-align: bottom; text-align: center;`) +
      buildSlotRule('@top-right', cfg.headerRight, `${headerDividerStyle} vertical-align: bottom; text-align: right;`)
    : suppressEdgeBoxes(topSlots);

  const footerCss = hasFooter
    ? buildSlotRule('@bottom-left', cfg.footerLeft, `${footerDividerStyle} vertical-align: top; text-align: left;`) +
      buildSlotRule('@bottom-center', cfg.footerCenter, `${footerDividerStyle} vertical-align: top; text-align: center;`) +
      buildSlotRule('@bottom-right', cfg.footerRight, `${footerDividerStyle} vertical-align: top; text-align: right;`)
    : suppressEdgeBoxes(bottomSlots);

  const firstPageRule =
    cfg.hideOnFirstPage && (hasHeader || hasFooter)
      ? `\n    @page :first {\n      margin-top: 18mm;\n      margin-bottom: 18mm;${suppressEdgeBoxes([...topSlots, ...bottomSlots], true)}\n    }`
      : '';

  return `@page {
      size: A4;
      margin: ${topMargin} 16mm ${bottomMargin} 16mm;${headerCss}${footerCss}
    }${firstPageRule}`;
}

/**
 * Compiles markdown content to a standalone, print-optimized HTML string
 * with embedded/resolved images and typography designed for clean PDF export.
 */
export async function generatePrintHtml(
  title: string,
  markdownContent: string,
  docRelativePath: string,
  workspacePath?: string,
  pdfConfig?: PdfExportConfig,
  pdfDocumentTitle?: string
): Promise<string> {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: true,
    typographer: true,
  });

  // Enable KaTeX math expressions in export
  md.use(markdownMathPlugin);

  // Enable Markdown Footnotes in export
  md.use(footnote);

  // Enable Mermaid diagram blocks in export
  md.use(markdownMermaidPlugin);

  // Render markdown to HTML
  let bodyHtml = md.render(markdownContent);

  // Convert image tags to use base64 data URLs where possible for 100% self-contained print HTML
  const imgMatches = Array.from(bodyHtml.matchAll(/<img\b([^>]*\bsrc=["'])([^"']+)(["'][^>]*)>/gi));
  for (const match of imgMatches) {
    const rawSrc = match[2];
    try {
      const dataUrl = await readImageData(rawSrc, docRelativePath);
      if (dataUrl) {
        bodyHtml = bodyHtml.replace(match[0], `<img${match[1]}${dataUrl}${match[3]}>`);
        continue;
      }
    } catch {
      // If IPC read fails or not in Tauri, fallback to resolveImageSource
    }
    const resolved = resolveImageSource(rawSrc, docRelativePath, workspacePath);
    bodyHtml = bodyHtml.replace(match[0], `<img${match[1]}${resolved}${match[3]}>`);
  }

  // Render Mermaid diagrams into clean vector SVGs for PDF export
  const mermaidRegex = /<div class="mermaid-diagram"[^>]*data-mermaid-code="([^"]+)"[^>]*>[\s\S]*?<\/div>\s*<\/div>/g;
  const mermaidMatches = Array.from(bodyHtml.matchAll(mermaidRegex));
  if (mermaidMatches.length > 0 && typeof document !== 'undefined') {
    try {
      mermaid.initialize({
        startOnLoad: false,
        theme: 'default',
        securityLevel: 'loose',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      });

      for (let i = 0; i < mermaidMatches.length; i++) {
        const match = mermaidMatches[i];
        const rawCode = decodeURIComponent(match[1]).trim();
        const id = `mermaid-pdf-${Date.now()}-${i}`;
        try {
          const { svg } = await mermaid.render(id, rawCode);
          bodyHtml = bodyHtml.replace(
            match[0],
            `<div class="mermaid-print-diagram" style="margin: 14pt 0; text-align: center; page-break-inside: avoid;">${svg}</div>`
          );
        } catch (renderErr) {
          console.warn('Failed to render mermaid diagram for PDF export:', renderErr);
        }
      }
    } catch (initErr) {
      console.warn('Failed to initialize mermaid for PDF export:', initErr);
    }
  }

  const cleanWorkspaceName = workspacePath
    ? workspacePath.replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() || ''
    : '';
  const todayStr = new Date().toLocaleDateString();
  const effectivePdfTitle =
    (pdfDocumentTitle ? pdfDocumentTitle.trim().replace(/\.pdf$/i, '') : '') ||
    title ||
    docRelativePath ||
    'Document';
  const pageRuleCss = buildPagedHeaderFooterCss(pdfConfig, {
    title: title || docRelativePath,
    date: todayStr,
    workspace: cleanWorkspaceName,
  });

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>${escapeHtmlText(effectivePdfTitle)}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css" crossorigin="anonymous">
  <style>
    ${pageRuleCss}
    *, *::before, *::after {
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.65;
      color: #1e293b;
      background: #ffffff !important;
      margin: 0;
      padding: 0;
    }
    h1, h2, h3, h4, h5, h6 {
      color: #0f172a;
      font-weight: 700;
      page-break-after: avoid;
      break-after: avoid;
    }
    h1 {
      font-size: 22pt;
      margin-top: 0;
      margin-bottom: 12pt;
      padding-bottom: 6pt;
      border-bottom: 2px solid #e2e8f0;
    }
    h2 {
      font-size: 16pt;
      margin-top: 18pt;
      margin-bottom: 8pt;
      padding-bottom: 4pt;
      border-bottom: 1px solid #e2e8f0;
    }
    h3 {
      font-size: 13pt;
      margin-top: 14pt;
      margin-bottom: 6pt;
    }
    p {
      margin-top: 0;
      margin-bottom: 10pt;
    }
    a {
      color: #4f46e5;
      text-decoration: underline;
    }
    code {
      font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace;
      font-size: 0.9em;
      background: #f1f5f9 !important;
      color: #4338ca !important;
      padding: 2px 5px;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    pre {
      background: #f8fafc !important;
      color: #0f172a !important;
      border: 1px solid #cbd5e1 !important;
      padding: 10pt 12pt !important;
      border-radius: 5pt !important;
      font-family: 'JetBrains Mono', 'Cascadia Mono', 'Consolas', 'Courier New', monospace !important;
      font-size: 9pt !important;
      line-height: 1.55 !important;
      tab-size: 4 !important;
      font-variant-ligatures: none !important;
      font-feature-settings: "liga" 0, "calt" 0 !important;
      overflow: visible !important;
      overflow-x: visible !important;
      white-space: pre-wrap !important;
      word-break: normal !important;
      overflow-wrap: anywhere !important;
      page-break-inside: avoid;
      break-inside: avoid;
      margin: 12pt 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    pre code {
      background: transparent !important;
      color: #0f172a !important;
      border: none !important;
      padding: 0 !important;
      font-family: inherit !important;
      font-size: 9pt !important;
      font-weight: 400 !important;
      line-height: 1.55 !important;
      white-space: pre-wrap !important;
      word-break: normal !important;
      overflow-wrap: anywhere !important;
    }
    .code-block-wrapper {
      margin: 12pt 0;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: visible !important;
    }
    .code-block-wrapper pre {
      margin: 0;
    }
    .code-copy-btn, .mermaid-copy-btn {
      display: none !important;
    }
    blockquote {
      border-left: 4px solid #6366f1;
      margin: 12pt 0;
      padding: 6pt 14pt;
      background: #f8fafc;
      color: #334155;
      page-break-inside: avoid;
      break-inside: avoid;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    blockquote > p {
      margin: 0;
      line-height: 1.5;
    }
    blockquote > p + p {
      margin-top: 6pt;
    }
    blockquote > :first-child {
      margin-top: 0;
    }
    blockquote > :last-child {
      margin-bottom: 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 12pt 0;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6pt 10pt;
      text-align: left;
      font-size: 10pt;
    }
    th {
      background: #f1f5f9;
      font-weight: 600;
      color: #0f172a;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    img {
      max-width: 100%;
      height: auto;
      border-radius: 4px;
      margin: 10pt 0;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    ul, ol {
      margin-top: 0;
      margin-bottom: 10pt;
      padding-left: 20pt;
    }
    li {
      margin-bottom: 4pt;
    }
    hr {
      border: none;
      border-top: 1px solid #cbd5e1;
      margin: 16pt 0;
    }
    /* Footnotes in Print / PDF */
    .footnote-ref {
      font-size: 0.75em;
      line-height: 0;
      vertical-align: super;
      padding-left: 1px;
    }
    .footnote-ref a {
      color: #4f46e5;
      text-decoration: none;
      font-weight: 600;
    }
    .footnotes-sep {
      margin: 24pt 0 12pt 0;
      border: 0;
      border-top: 1px solid #cbd5e1;
    }
    .footnotes {
      font-size: 9pt;
      color: #64748b;
      line-height: 1.5;
    }
    .footnotes-list {
      padding-left: 16pt;
      margin: 0;
    }
    .footnote-item {
      margin-bottom: 4pt;
    }
    .footnote-item p {
      display: inline;
      margin: 0;
    }
    .footnote-backref {
      color: #4f46e5;
      text-decoration: none;
      margin-left: 3pt;
    }
    /* Mermaid Diagrams in Print / PDF */
    .mermaid-print-diagram {
      margin: 16pt 0;
      text-align: center;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .mermaid-print-diagram svg {
      max-width: 100% !important;
      height: auto !important;
      display: inline-block;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

/**
 * Loads the HTML content into an isolated invisible iframe and triggers native print.
 * Synchronizes parent `document.title` for the duration of print so Chromium/WebView2 embeds
 * the chosen PDF file name into PDF metadata and default Save-as-PDF filename instead of the app shell title.
 */
export function printHtmlViaIframe(fullHtml: string, pdfTitle?: string): Promise<boolean> {
  return new Promise((resolve) => {
    // Remove any leftover print iframes first
    const existing = document.querySelectorAll('.bookmd-print-iframe');
    existing.forEach((node) => node.remove());

    const originalDocTitle = document.title;
    const cleanPdfTitle = pdfTitle ? sanitizePdfFileName(pdfTitle) : '';

    const iframe = document.createElement('iframe');
    iframe.className = 'bookmd-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    let printed = false;
    let finalized = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let onloadTimer: ReturnType<typeof setTimeout> | null = null;
    let postPrintSafetyTimer: ReturnType<typeof setTimeout> | null = null;

    const finalize = () => {
      if (finalized) return;
      finalized = true;
      if (postPrintSafetyTimer) {
        clearTimeout(postPrintSafetyTimer);
        postPrintSafetyTimer = null;
      }
      window.removeEventListener('afterprint', finalize);
      try {
        iframe.contentWindow?.removeEventListener('afterprint', finalize);
      } catch {
        // Ignore cross-frame access errors after tear-down
      }
      if (document.title !== originalDocTitle) {
        document.title = originalDocTitle;
      }
      if (iframe.parentNode) {
        document.body.removeChild(iframe);
      }
    };

    const schedulePostPrintCleanup = () => {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (onloadTimer) {
        clearTimeout(onloadTimer);
        onloadTimer = null;
      }
      // Keep custom document.title active until Chromium finishes printing (afterprint),
      // with a delayed fallback if the WebView omits the event.
      postPrintSafetyTimer = setTimeout(finalize, 15000);
    };

    const doPrint = () => {
      if (printed) return;
      printed = true;

      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (onloadTimer) {
        clearTimeout(onloadTimer);
        onloadTimer = null;
      }

      if (cleanPdfTitle) {
        document.title = cleanPdfTitle;
      }

      try {
        window.addEventListener('afterprint', finalize);
        iframe.contentWindow?.addEventListener('afterprint', finalize);
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        resolve(true);
        schedulePostPrintCleanup();
      } catch (err) {
        console.error('Print dialog error:', err);
        finalize();
        resolve(false);
      }
    };

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      finalize();
      resolve(false);
      return;
    }

    doc.open();
    doc.write(fullHtml);
    doc.close();

    if (iframe.contentWindow) {
      iframe.contentWindow.onload = () => {
        onloadTimer = setTimeout(doPrint, 150);
      };
      // Fallback timer in case onload already passed or didn't fire
      fallbackTimer = setTimeout(doPrint, 600);
    } else {
      doPrint();
    }
  });
}

