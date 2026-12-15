// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  findPreviewElementForLine,
  capturePreviewAnchor,
  resolvePreviewAnchorScrollTop,
  computeCenteredPreviewElementScrollTop,
  computeEditorTargetScrollTop,
} from '../src/utils/scrollAnchor';

function mockRect(top: number, height: number): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    left: 0,
    width: 600,
    height,
    right: 600,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

describe('Scroll Anchor & Focus Synchronization Utilities', () => {
  it('resolves line 1, nested blocks, and blockquote normalization accurately', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <h1 data-source-line="1" data-source-end-line="1">SQL Injection Introduction</h1>
      <blockquote data-source-line="10" data-source-end-line="15">
        <p data-source-line="11" data-source-end-line="13">Quoted paragraph</p>
      </blockquote>
      <pre data-source-line="20" data-source-end-line="25"><code>SELECT 1;</code></pre>
    `;

    const h1 = findPreviewElementForLine(container, 1);
    expect(h1?.tagName).toBe('H1');

    const normalizedBq = findPreviewElementForLine(container, 12, true);
    expect(normalizedBq?.tagName).toBe('BLOCKQUOTE');

    const exactInner = findPreviewElementForLine(container, 12, false);
    expect(exactInner?.tagName).toBe('P');

    const codePre = findPreviewElementForLine(container, 22, false);
    expect(codePre?.tagName).toBe('PRE');
  });

  it('keeps active cursor block pinned at identical viewportOffset across Split <-> Preview width reflow', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <h1 data-source-line="1" data-source-end-line="1">Title</h1>
      <p data-source-line="200" data-source-end-line="205">Middle paragraph</p>
      <p data-source-line="450" data-source-end-line="455">Active cursor paragraph</p>
    `;

    const p450 = container.querySelector('[data-source-line="450"]') as HTMLElement;
    const p200 = container.querySelector('[data-source-line="200"]') as HTMLElement;
    const h1 = container.querySelector('[data-source-line="1"]') as HTMLElement;

    // Simulate Split mode (50% width): scrollTop = 10000, p450 sits at top + 180px
    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 20000 });
    let scrollTop = 10000;
    Object.defineProperty(container, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (v) => { scrollTop = v; },
    });

    vi.spyOn(container, 'getBoundingClientRect').mockImplementation(() => mockRect(0, 600));
    vi.spyOn(h1, 'getBoundingClientRect').mockImplementation(() => mockRect(20 - scrollTop, 40));
    vi.spyOn(p200, 'getBoundingClientRect').mockImplementation(() => mockRect(4500 - scrollTop, 200));

    // In 50% Split mode, p450's document Y is 10180 (so viewport Y = 180 at scrollTop = 10000)
    let docY450 = 10180;
    let height450 = 160;
    vi.spyOn(p450, 'getBoundingClientRect').mockImplementation(() =>
      mockRect(docY450 - scrollTop, height450)
    );

    const anchor = capturePreviewAnchor(container, 452);
    expect(anchor).not.toBeNull();
    expect(anchor?.line).toBe(450);
    expect(anchor?.isCursorAnchor).toBe(true);
    expect(anchor?.viewportOffset).toBe(180);

    // Now switch to Preview mode (100% width): total height halves (11000), p450 reflows to docY = 5400, height = 80
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 11000 });
    docY450 = 5400;
    height450 = 80;
    // Before restoration, stale scrollTop was still 10000!
    const nextTop = resolvePreviewAnchorScrollTop(container, anchor!);
    // New scrollTop = 5400 - 180 = 5220 so p450 remains at exact viewportOffset = 180px
    expect(nextTop).toBe(5220);
  });

  it('preserves proportional scroll position when cursor is off-screen and top block straddles viewport', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <h1 data-source-line="1" data-source-end-line="1">Top</h1>
      <p data-source-line="500" data-source-end-line="510">Long wrapped block</p>
    `;

    const h1 = container.querySelector('[data-source-line="1"]') as HTMLElement;
    const p500 = container.querySelector('[data-source-line="500"]') as HTMLElement;

    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 18000 });
    let scrollTop = 8000;
    Object.defineProperty(container, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (v) => { scrollTop = v; },
    });

    vi.spyOn(container, 'getBoundingClientRect').mockImplementation(() => mockRect(0, 600));
    vi.spyOn(h1, 'getBoundingClientRect').mockImplementation(() => mockRect(0 - scrollTop, 40));

    // p500 starts at docY 7900 with height 400 -> viewport top = -100, so 25% scrolled through p500
    let docY500 = 7900;
    let height500 = 400;
    vi.spyOn(p500, 'getBoundingClientRect').mockImplementation(() =>
      mockRect(docY500 - scrollTop, height500)
    );

    // Cursor is at line 1 (off-screen), so Priority 2 picks p500 with fraction 0.25
    const anchor = capturePreviewAnchor(container, 1);
    expect(anchor?.isCursorAnchor).toBe(false);
    expect(anchor?.line).toBe(500);
    expect(anchor?.fractionInBlock).toBeCloseTo(0.25, 5);

    // Switch width: p500 moves to docY 4200 and shrinks to height 200
    docY500 = 4200;
    height500 = 200;
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 9500 });
    const nextTop = resolvePreviewAnchorScrollTop(container, anchor!);
    // Restored top = 4200 + 0.25 * 200 = 4250 (25% through p500!)
    expect(nextTop).toBe(4250);
  });

  it('computes CodeMirror target scrollTop safely for line 1, center jumps, and yOffset pinning', () => {
    // Line 1 (blockTop = 0) centered always clamps to 0
    expect(computeEditorTargetScrollTop(0, 22, 600, { y: 'center' })).toBe(0);
    // Line 880 centered places block vertically centered
    expect(computeEditorTargetScrollTop(18000, 20, 600, { y: 'center' })).toBe(17710);
    // Explicit top alignment
    expect(computeEditorTargetScrollTop(1200, 24, 600, { y: 'start' })).toBe(1200);
    // Preserving cursor viewport offset across Editor <-> Split reflow
    expect(computeEditorTargetScrollTop(15000, 20, 600, { yOffset: 240 })).toBe(14760);
  });

  it('retains dispatched cursor selection on line 1 and middle lines when focusing CodeMirror after external blur', () => {
    const host = document.createElement('div');
    const externalBtn = document.createElement('button');
    document.body.appendChild(externalBtn);
    document.body.appendChild(host);

    const docLines = ['# Header 1'];
    for (let i = 2; i <= 200; i++) {
      docLines.push(i === 100 ? '## Middle Header 100' : `Line ${i} body text`);
    }

    const view = new EditorView({
      state: EditorState.create({ doc: docLines.join('\n') }),
      parent: host,
    });

    // Simulate cursor previously active near the bottom (line 195), then external TOC focus/click
    const posBottom = view.state.doc.line(195).from;
    view.dispatch({ selection: { anchor: posBottom } });
    view.focus();
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(195);

    // Clicking TOC item blurs contentDOM first
    externalBtn.focus();

    // Dispatch selection to line 1 and focus via EditorView.prototype.focus() (DOMObserver-safe)
    const posLine1 = view.state.doc.line(1).from;
    view.dispatch({ selection: { anchor: posLine1 }, effects: EditorView.scrollIntoView(posLine1, { y: 'center' }) });
    view.focus();
    expect(view.state.selection.main.head).toBe(posLine1);
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(1);

    // Repeat jump to middle header (line 100) after external blur
    externalBtn.focus();
    const posLine100 = view.state.doc.line(100).from;
    view.dispatch({ selection: { anchor: posLine100 }, effects: EditorView.scrollIntoView(posLine100, { y: 'center' }) });
    view.focus();
    expect(view.state.selection.main.head).toBe(posLine100);
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(100);

    view.destroy();
    host.remove();
    externalBtn.remove();
  });

  it('captures fenced code block line from child <code> when <pre> lacks data-source-line (never falls back to line 1)', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <h1 data-source-line="1" data-source-end-line="1">Title</h1>
      <div class="code-block-wrapper">
        <pre><code data-source-line="520" data-source-end-line="540" class="language-bash">echo hello</code></pre>
      </div>
    `;

    const h1 = container.querySelector('[data-source-line="1"]') as HTMLElement;
    const pre = container.querySelector('pre') as HTMLElement;
    const code = container.querySelector('code') as HTMLElement;

    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 30000 });
    let scrollTop = 20000;
    Object.defineProperty(container, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (v) => { scrollTop = v; },
    });

    let docYPre = 20220;
    let heightPre = 180;
    vi.spyOn(container, 'getBoundingClientRect').mockImplementation(() => mockRect(0, 600));
    vi.spyOn(h1, 'getBoundingClientRect').mockImplementation(() => mockRect(24 - scrollTop, 40));
    vi.spyOn(pre, 'getBoundingClientRect').mockImplementation(() => mockRect(docYPre - scrollTop, heightPre));
    vi.spyOn(code, 'getBoundingClientRect').mockImplementation(() => mockRect(docYPre + 12 - scrollTop, heightPre - 24));

    const anchor = capturePreviewAnchor(container, 525);
    expect(anchor).not.toBeNull();
    expect(anchor?.line).toBe(520);
    expect(anchor?.endLine).toBe(540);
    expect(anchor?.isCursorAnchor).toBe(true);
    expect(anchor?.viewportOffset).toBe(220);

    // Split -> Preview reflow moves code block to docYPre = 11500
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 18000 });
    docYPre = 11500;
    const nextTop = resolvePreviewAnchorScrollTop(container, anchor!);
    expect(nextTop).toBe(11280);
  });

  it('refines blank lines inside long lists/blockquotes to nearest preceding child block and ignores 0x0 hidden blocks', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <ul data-source-line="10" data-source-end-line="900">
        <li data-source-line="10" data-source-end-line="12"><p data-source-line="10" data-source-end-line="12">First item</p></li>
        <li data-source-line="495" data-source-end-line="499"><p data-source-line="495" data-source-end-line="499">Target item</p></li>
        <li data-source-line="505" data-source-end-line="510"><p data-source-line="505" data-source-end-line="510">Next item</p></li>
      </ul>
      <details>
        <p data-source-line="700" data-source-end-line="702">Hidden inside collapsed details</p>
      </details>
    `;

    // Line 501 is a blank line between <li> (495..499) and <li> (505..510) inside <ul> (10..900)
    const targetForGap = findPreviewElementForLine(container, 501, false);
    expect(targetForGap?.getAttribute('data-source-line')).toBe('495');

    // Collapsed 0x0 element should return null rather than scrolling to top (0)
    const hiddenP = container.querySelector('[data-source-line="700"]') as HTMLElement;
    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 20000 });
    vi.spyOn(container, 'getBoundingClientRect').mockImplementation(() => mockRect(0, 600));
    vi.spyOn(hiddenP, 'getBoundingClientRect').mockImplementation(() => ({
      x: 0, y: 0, top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, toJSON: () => ({}),
    } as DOMRect));

    expect(
      resolvePreviewAnchorScrollTop(container, {
        line: 700,
        endLine: 702,
        viewportOffset: 200,
        fractionInBlock: 0,
        isCursorAnchor: true,
      })
    ).toBeNull();
  });

  it('interpolates scrollTop proportionally inside tall multi-line blocks instead of jumping to block start', () => {
    const container = document.createElement('div');
    container.innerHTML = `<pre><code data-source-line="100" data-source-end-line="500">long code block</code></pre>`;
    const pre = container.querySelector('pre') as HTMLElement;

    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 20000 });
    Object.defineProperty(container, 'scrollTop', { configurable: true, value: 0 });

    vi.spyOn(container, 'getBoundingClientRect').mockImplementation(() => mockRect(0, 600));
    // Pre starts at document Y = 2000 and is 8000px tall (much taller than 600px viewport)
    vi.spyOn(pre, 'getBoundingClientRect').mockImplementation(() => mockRect(2000, 8000));

    // Cursor at line 300 (50% through 100..500) -> 2000 + 0.5 * 8000 = 6000; centered = 6000 - 300 = 5700
    expect(computeCenteredPreviewElementScrollTop(container, pre, 300)).toBe(5700);
  });
});
