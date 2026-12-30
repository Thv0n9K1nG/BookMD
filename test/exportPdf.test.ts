// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import {
  DEFAULT_PDF_EXPORT_CONFIG,
  extractDefaultPdfTitle,
  extractPdfTitleFromPath,
  formatPdfTemplatePreview,
  templateToCssContent,
  buildPagedHeaderFooterCss,
  generatePrintHtml,
  printHtmlViaIframe,
  resolveDefaultPdfDirectory,
  sanitizePdfFileName,
} from '../src/utils/exportPdf';

describe('PDF Export Header & Footer Utilities', () => {
  it('converts template strings with placeholders and counters to valid CSS content expressions', () => {
    const vars = {
      title: 'Note "A"',
      date: '26/11/2026',
      workspace: 'SecNotes',
    };

    expect(templateToCssContent('', vars)).toBe('none');
    expect(templateToCssContent('{title}', vars)).toBe('"Note \\"A\\""');
    expect(templateToCssContent('Trang {page} / {pages}', vars)).toBe(
      '"Trang " counter(page) " / " counter(pages)'
    );
    expect(templateToCssContent('{workspace} - {date} ({page})', vars)).toBe(
      '"SecNotes - 26/11/2026 (" counter(page) ")"'
    );
  });

  it('formats live template preview with page defaults', () => {
    const formatted = formatPdfTemplatePreview('{title} | Trang {page}/{pages}', {
      title: 'Docker.md',
      date: '26/11/2026',
      workspace: 'DevOps',
      page: '2',
      pages: '8',
    });
    expect(formatted).toBe('Docker.md | Trang 2/8');
  });

  it('emits empty margin boxes when header and footer are disabled to suppress browser URL footer', () => {
    const css = buildPagedHeaderFooterCss(DEFAULT_PDF_EXPORT_CONFIG, {
      title: 'README.md',
      date: '26/11/2026',
      workspace: 'BookMD',
    });

    expect(css).toContain('size: A4;');
    expect(css).toContain('margin: 18mm 16mm 18mm 16mm;');
    expect(css).toContain('@top-left { content: ""; }');
    expect(css).toContain('@top-center { content: ""; }');
    expect(css).toContain('@top-right { content: ""; }');
    expect(css).toContain('@bottom-left { content: ""; }');
    expect(css).toContain('@bottom-center { content: ""; }');
    expect(css).toContain('@bottom-right { content: ""; }');
    expect(css).not.toContain('@page :first');
  });

  it('suppresses default browser footer even when only custom header is enabled', () => {
    const css = buildPagedHeaderFooterCss(
      {
        ...DEFAULT_PDF_EXPORT_CONFIG,
        enableHeader: true,
        headerLeft: '{title}',
        enableFooter: false,
      },
      {
        title: 'Notes.md',
        date: '26/11/2026',
        workspace: 'BookMD',
      }
    );

    expect(css).toContain('margin: 22mm 16mm 18mm 16mm;');
    expect(css).toContain('content: "Notes.md";');
    expect(css).toContain('@bottom-left { content: ""; }');
    expect(css).toContain('@bottom-center { content: ""; }');
    expect(css).toContain('@bottom-right { content: ""; }');
  });

  it('generates @page margin boxes, divider borders, and @page :first suppression when configured', () => {
    const css = buildPagedHeaderFooterCss(
      {
        ...DEFAULT_PDF_EXPORT_CONFIG,
        enableHeader: true,
        headerLeft: '{title}',
        headerCenter: '',
        headerRight: '{date}',
        enableFooter: true,
        footerLeft: '{workspace}',
        footerCenter: '',
        footerRight: '{page} / {pages}',
        showDivider: true,
        hideOnFirstPage: true,
        fontSizePt: 10,
        textColor: '#334155',
      },
      {
        title: 'Pentest.md',
        date: '26/11/2026',
        workspace: 'TryHackMe',
      }
    );

    expect(css).toContain('margin: 22mm 16mm 22mm 16mm;');
    expect(css).toContain('@top-left');
    expect(css).toContain('content: "Pentest.md";');
    expect(css).toContain('@top-center');
    expect(css).toContain('content: "";');
    expect(css).toContain('@top-right');
    expect(css).toContain('@bottom-right');
    expect(css).toContain('counter(page) " / " counter(pages)');
    expect(css).toContain('font-size: 10pt;');
    expect(css).toContain('color: #334155;');
    expect(css).toContain('border-bottom: 0.5pt solid #cbd5e1;');
    expect(css).toContain('@page :first');
    expect(css).toContain('@bottom-left { content: ""; border: none; padding: 0; margin: 0; }');
  });

  it('embeds generated @page rules cleanly inside generatePrintHtml output', async () => {
    const html = await generatePrintHtml(
      'Guide <v1>',
      '# Hello World\n\n```ts\nconst x = 1;\n```\n\nSome content.',
      'docs/guide.md',
      'C:/Projects/BookMD',
      {
        ...DEFAULT_PDF_EXPORT_CONFIG,
        enableHeader: true,
        headerLeft: '{title}',
        enableFooter: true,
        footerRight: 'Page {page} of {pages}',
      },
      'Hello World'
    );

    expect(html).toContain('<title>Hello World</title>');
    expect(html).toContain('@top-left');
    expect(html).toContain('"Guide <v1>"');
    expect(html).toContain('@bottom-right');
    expect(html).toContain('"Page " counter(page) " of " counter(pages)');
    expect(html).toContain('Hello World');
    expect(html).toContain('background: #f8fafc !important;');
    expect(html).toContain('color: #0f172a !important;');
    expect(html).toContain('color: #4338ca !important;');
    expect(html).toContain('border: 1px solid #e2e8f0;');
    expect(html).not.toContain('border-left: 3pt solid #4f46e5');
    expect(html).toContain('-webkit-print-color-adjust: exact !important;');
    expect(html).toContain('word-break: normal !important;');
  });

  it('extracts PDF title without extension and resolves default save directory', () => {
    expect(extractPdfTitleFromPath('C:\\Docs\\Hệ thống Cảnh báo Sớm.pdf')).toBe(
      'Hệ thống Cảnh báo Sớm'
    );
    expect(extractPdfTitleFromPath('/tmp/report.v2.PDF')).toBe('report.v2');
    expect(extractPdfTitleFromPath('', 'Fallback Title')).toBe('Fallback Title');

    expect(resolveDefaultPdfDirectory('notes/lab1.md', 'C:\\Users\\demo\\Workspace')).toBe(
      'C:/Users/demo/Workspace/notes'
    );
    expect(resolveDefaultPdfDirectory('README.md', 'C:/Users/demo/Workspace/')).toBe(
      'C:/Users/demo/Workspace'
    );
    expect(resolveDefaultPdfDirectory('C:\\Standalone\\doc.md', undefined)).toBe(
      'C:/Standalone'
    );
  });

  it('extracts default PDF title from first line / H1 and falls back cleanly', () => {
    expect(
      extractDefaultPdfTitle(
        '# Hệ thống Cảnh báo Sớm Sinh viên Có Nguy cơ Rớt môn\n\nNội dung...',
        'README.md'
      )
    ).toBe('Hệ thống Cảnh báo Sớm Sinh viên Có Nguy cơ Rớt môn');

    expect(
      extractDefaultPdfTitle(
        '---\nauthor: Team\n---\n\n## **Báo cáo** `Lab 1`: SQL Injection?\n\nText',
        'lab1.md'
      )
    ).toBe('Báo cáo Lab 1 - SQL Injection');

    expect(extractDefaultPdfTitle('\n\n   \n', 'Meeting_Notes.md')).toBe('Meeting_Notes');
    expect(sanitizePdfFileName('  Report: Q4/2026.pdf  ')).toBe('Report - Q4 - 2026');
  });

  it('temporarily updates parent document.title during iframe print and restores after afterprint', async () => {
    document.title = 'BookMD - Technical Markdown Workspace';

    vi.useFakeTimers();
    const printSpy = vi.fn();
    const afterPrintListeners = new Set<() => void>();
    const fakeWin: any = {
      document: { open: vi.fn(), write: vi.fn(), close: vi.fn() },
      focus: vi.fn(),
      print: printSpy,
      addEventListener: vi.fn((ev: string, fn: () => void) => {
        if (ev === 'afterprint') afterPrintListeners.add(fn);
      }),
      removeEventListener: vi.fn((ev: string, fn: () => void) => {
        if (ev === 'afterprint') afterPrintListeners.delete(fn);
      }),
      onload: null as null | (() => void),
    };
    const fakeIframe = document.createElement('div') as any;
    Object.defineProperty(fakeIframe, 'contentWindow', { value: fakeWin, configurable: true });
    const origCreateElement = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tagName: string, ...rest: any[]) => {
      if (tagName.toLowerCase() === 'iframe') return fakeIframe;
      return origCreateElement(tagName, ...rest);
    });

    try {
      const promise = printHtmlViaIframe(
        '<html><head><title>Custom PDF</title></head><body>Hi</body></html>',
        'Custom PDF: v1.pdf'
      );

      vi.advanceTimersByTime(650);
      await promise;

      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(document.title).toBe('Custom PDF - v1');

      window.dispatchEvent(new Event('afterprint'));
      expect(document.title).toBe('BookMD - Technical Markdown Workspace');
    } finally {
      createSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
