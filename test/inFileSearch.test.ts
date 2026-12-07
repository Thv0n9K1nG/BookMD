// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import {
  buildSearchRegex,
  findDocumentMatches,
  selectAnchorMatchIndex,
  findMatchIndexBySelection,
  wrapPreviewMatches,
  unwrapPreviewMatches,
} from '../src/utils/inFileSearch';

describe('In-File Search & Preview Highlight Utilities', () => {
  it('handles literal escaping, case sensitivity, wholeWord (ASCII + Unicode), and invalid regex safely', () => {
    const lit = buildSearchRegex('C:\\Users\\admin\\[test]', { caseSensitive: true });
    expect(lit.invalid).toBe(false);
    expect(lit.regex?.test('path C:\\Users\\admin\\[test] ok')).toBe(true);
    expect(lit.regex?.test('path C:\\Users\\ADMIN\\[test]')).toBe(false);

    const wholeAscii = buildSearchRegex('cat', { wholeWord: true });
    expect(wholeAscii.regex?.test('a cat sat')).toBe(true);
    wholeAscii.regex!.lastIndex = 0;
    expect(wholeAscii.regex?.test('category')).toBe(false);

    const wholeUnicode = buildSearchRegex('tìm', { wholeWord: true });
    expect(wholeUnicode.regex?.test('công cụ tìm kiếm')).toBe(true);
    wholeUnicode.regex!.lastIndex = 0;
    expect(wholeUnicode.regex?.test('tìm_kiếm')).toBe(false);

    const broken = buildSearchRegex('[unclosed(', { isRegex: true });
    expect(broken.invalid).toBe(true);
    expect(broken.regex).toBeNull();
  });

  it('computes accurate offsets, 1-based line numbers, and columns for multi-line markdown', () => {
    const doc = [
      '# Title token',
      'Plain text here',
      'First token then second token on line 3',
      'Final token line',
    ].join('\n');

    const { matches, invalidRegex } = findDocumentMatches(doc, 'token');
    expect(invalidRegex).toBe(false);
    expect(matches).toHaveLength(4);
    expect(matches[0]).toMatchObject({ line: 1, col: 9 });
    expect(matches[1]).toMatchObject({ line: 3, col: 7 });
    expect(matches[2]).toMatchObject({ line: 3, col: 25 });
    expect(matches[3]).toMatchObject({ line: 4, col: 7 });

    // Never hangs on zero-width regexes like ^
    const zeroWidth = findDocumentMatches(doc, '^', { isRegex: true });
    expect(zeroWidth.invalidRegex).toBe(false);
    expect(zeroWidth.matches).toEqual([]);
  });

  it('selects the anchored match from Workspace Search handoff using line and column', () => {
    const doc = [
      'alpha',
      'match one',
      'other',
      'first match and second match here',
      'match end',
    ].join('\n');

    const { matches } = findDocumentMatches(doc, 'match');
    expect(matches).toHaveLength(4);

    // Clicking first match on line 4
    expect(selectAnchorMatchIndex(matches, 4, 6)).toBe(1);
    // Clicking second match on line 4 (col 24 -> 0-based col 23)
    expect(selectAnchorMatchIndex(matches, 4, 23)).toBe(2);
    // Line 3 has no match -> falls forward to first match on line 4
    expect(selectAnchorMatchIndex(matches, 3)).toBe(1);

    // Selection range match lookup
    const idx = findMatchIndexBySelection(matches, matches[2].from, matches[2].to);
    expect(idx).toBe(2);
    expect(findMatchIndexBySelection(matches, 0, 1)).toBe(-1);
  });

  it('highlights matches in Preview DOM cleanly, supports wrap-around navigation, skips UI/mathml nodes, and unwraps cleanly', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <p data-source-line="1" data-source-end-line="1">Intro keyword paragraph.</p>
      <div class="code-block-wrapper">
        <button class="code-copy-btn">Copy keyword</button>
        <pre data-source-line="3" data-source-end-line="5"><code>keyword in code</code></pre>
      </div>
      <span class="katex-mathml">keyword hidden</span>
      <p data-source-line="8" data-source-end-line="9">Target paragraph with keyword anchor.</p>
    `;

    // Handoff anchored at line 8 selects mark #3 (index 2, skipping Copy button & katex-mathml)
    const handoff = wrapPreviewMatches(container, 'keyword', {}, -1, 8);
    expect(handoff.total).toBe(3);
    expect(handoff.currentIndex).toBe(2);
    expect(handoff.activeElement?.closest('p')?.getAttribute('data-source-line')).toBe('8');

    const marks = container.querySelectorAll('mark.preview-find-match');
    expect(marks).toHaveLength(3);
    expect(marks[2].classList.contains('active')).toBe(true);

    // Wrap-around stepping forward from index 2 -> wraps cleanly to index 0
    const wrappedNext = wrapPreviewMatches(container, 'keyword', {}, 3);
    expect(wrappedNext.total).toBe(3);
    expect(wrappedNext.currentIndex).toBe(0);
    expect(wrappedNext.activeElement?.closest('p')?.getAttribute('data-source-line')).toBe('1');

    // Wrap-around stepping backward (-1 -> last match 2)
    const wrappedPrev = wrapPreviewMatches(container, 'keyword', {}, -1);
    expect(wrappedPrev.currentIndex).toBe(2);

    // Unwrapping removes all <mark> tags and normalizes text nodes back cleanly
    unwrapPreviewMatches(container);
    expect(container.querySelectorAll('mark.preview-find-match')).toHaveLength(0);
    expect(container.querySelector('p')?.textContent).toBe('Intro keyword paragraph.');

    // Multi-word match across previously split text node still works after unwrap
    const phrase = wrapPreviewMatches(container, 'keyword paragraph', {}, 0);
    expect(phrase.total).toBe(1);
    expect(phrase.currentIndex).toBe(0);
  });
});
