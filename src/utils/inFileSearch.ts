export interface InFileMatchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  isRegex?: boolean;
}

export interface InFileMatch {
  from: number;
  to: number;
  line: number;
  /** 1-based column offset within the line */
  col: number;
}

export interface PreviewHighlightResult {
  total: number;
  currentIndex: number;
  activeElement: HTMLElement | null;
  invalidRegex: boolean;
}

const MAX_MATCHES = 10000;

/**
 * Compiles a search query into a global RegExp matching the requested flags.
 * Uses literal string escaping unless `isRegex` is enabled, and boundary assertions for `wholeWord`.
 */
export function buildSearchRegex(
  query: string,
  options: InFileMatchOptions = {}
): { regex: RegExp | null; invalid: boolean } {
  if (!query) {
    return { regex: null, invalid: false };
  }

  const body = options.isRegex
    ? query
    : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const flags = options.caseSensitive ? 'g' : 'gi';

  if (options.wholeWord) {
    // Prefer Unicode letter/digit boundaries so non-ASCII languages (e.g. Vietnamese) match whole words accurately
    const unicodePattern = `(?<![\\p{L}\\p{N}_])(?:${body})(?![\\p{L}\\p{N}_])`;
    try {
      return { regex: new RegExp(unicodePattern, `${flags}u`), invalid: false };
    } catch {
      // Fallback for user regexes with non-Unicode identity escapes
      const asciiPattern = `(?<!\\w)(?:${body})(?!\\w)`;
      try {
        return { regex: new RegExp(asciiPattern, flags), invalid: false };
      } catch {
        return { regex: null, invalid: true };
      }
    }
  }

  try {
    return { regex: new RegExp(body, flags), invalid: false };
  } catch {
    return { regex: null, invalid: true };
  }
}

/**
 * Finds all match offsets and 1-based line/column positions inside a Markdown document string.
 */
export function findDocumentMatches(
  text: string,
  query: string,
  options: InFileMatchOptions = {}
): { matches: InFileMatch[]; invalidRegex: boolean } {
  const { regex, invalid } = buildSearchRegex(query, options);
  if (!regex || invalid) {
    return { matches: [], invalidRegex: invalid };
  }

  const matches: InFileMatch[] = [];
  let line = 1;
  let lastLineStart = 0;
  let scannedUntil = 0;

  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null && matches.length < MAX_MATCHES) {
    if (m[0].length === 0) {
      if (regex.lastIndex >= text.length) break;
      regex.lastIndex += 1;
      continue;
    }

    const from = m.index;
    const to = from + m[0].length;

    // Advance incremental line counter up to `from`
    for (let i = scannedUntil; i < from; i++) {
      if (text.charCodeAt(i) === 10 /* \n */) {
        line++;
        lastLineStart = i + 1;
      }
    }
    scannedUntil = from;

    matches.push({
      from,
      to,
      line,
      col: from - lastLineStart + 1,
    });
  }

  return { matches, invalidRegex: false };
}

/**
 * Picks the best match index matching an anchor (line + optional column) from Workspace Search,
 * or falls back to the first match on/after that line.
 */
export function selectAnchorMatchIndex(
  matches: ReadonlyArray<InFileMatch>,
  anchorLine?: number,
  anchorColumn?: number
): number {
  if (matches.length === 0) return -1;
  if (!anchorLine || anchorLine <= 0) return 0;

  const sameLineIndices: number[] = [];
  for (let i = 0; i < matches.length; i++) {
    if (matches[i].line === anchorLine) {
      sameLineIndices.push(i);
    }
  }

  if (sameLineIndices.length > 0) {
    if (typeof anchorColumn === 'number' && anchorColumn >= 0) {
      let bestIdx = sameLineIndices[0];
      let bestDist = Infinity;
      for (const idx of sameLineIndices) {
        // anchorColumn from Rust can be 0-based or 1-based; compare against 1-based col safely
        const dist = Math.abs(matches[idx].col - 1 - anchorColumn);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      }
      return bestIdx;
    }
    return sameLineIndices[0];
  }

  for (let i = 0; i < matches.length; i++) {
    if (matches[i].line >= anchorLine) {
      return i;
    }
  }

  return 0;
}

/**
 * Finds the 0-based match index matching a CodeMirror selection range `[from, to]`.
 */
export function findMatchIndexBySelection(
  matches: ReadonlyArray<InFileMatch>,
  selFrom: number,
  selTo: number
): number {
  for (let i = 0; i < matches.length; i++) {
    if (matches[i].from === selFrom && matches[i].to === selTo) {
      return i;
    }
  }
  return -1;
}

/**
 * Removes all `<mark class="preview-find-match">` wrappers and merges adjacent text nodes
 * so subsequent morphdom reconciliation or searches see clean text.
 */
export function unwrapPreviewMatches(container: HTMLElement): void {
  const existing = container.querySelectorAll('mark.preview-find-match');
  if (existing.length === 0) return;

  const parentsToNormalize = new Set<Node>();
  existing.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parentsToNormalize.add(parent);
    const textNode = container.ownerDocument.createTextNode(mark.textContent || '');
    parent.replaceChild(textNode, mark);
  });

  parentsToNormalize.forEach((parent) => {
    if (typeof (parent as HTMLElement).normalize === 'function') {
      (parent as HTMLElement).normalize();
    }
  });
}

function shouldSkipPreviewNode(node: Text): boolean {
  const el = node.parentElement;
  if (!el) return true;
  if (el.closest('script, style, textarea, .code-copy-btn, .mermaid-copy-btn, .mermaid-loading, .katex-mathml, [aria-hidden="true"]')) {
    return true;
  }
  return false;
}

/**
 * Highlights all regex matches in the rendered Preview DOM using `<mark class="preview-find-match">`
 * and activates the requested match index (or the match corresponding to `anchorLine`).
 */
export function wrapPreviewMatches(
  container: HTMLElement,
  query: string,
  options: InFileMatchOptions = {},
  desiredIndex = 0,
  anchorLine?: number
): PreviewHighlightResult {
  unwrapPreviewMatches(container);

  const { regex, invalid } = buildSearchRegex(query, options);
  if (!regex || invalid) {
    return {
      total: 0,
      currentIndex: -1,
      activeElement: null,
      invalidRegex: invalid,
    };
  }

  const doc = container.ownerDocument;
  const textNodes: Text[] = [];
  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const t = current as Text;
    if (t.nodeValue && !shouldSkipPreviewNode(t)) {
      textNodes.push(t);
    }
    current = walker.nextNode();
  }

  const marks: HTMLElement[] = [];

  for (const textNode of textNodes) {
    const text = textNode.nodeValue || '';
    regex.lastIndex = 0;
    const ranges: Array<{ start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null && marks.length + ranges.length < MAX_MATCHES) {
      if (m[0].length === 0) {
        if (regex.lastIndex >= text.length) break;
        regex.lastIndex += 1;
        continue;
      }
      ranges.push({ start: m.index, end: m.index + m[0].length });
    }
    if (ranges.length === 0) continue;

    const fragment = doc.createDocumentFragment();
    let cursor = 0;
    for (const r of ranges) {
      if (r.start > cursor) {
        fragment.appendChild(doc.createTextNode(text.slice(cursor, r.start)));
      }
      const mark = doc.createElement('mark');
      mark.className = 'preview-find-match';
      mark.textContent = text.slice(r.start, r.end);
      marks.push(mark);
      fragment.appendChild(mark);
      cursor = r.end;
    }
    if (cursor < text.length) {
      fragment.appendChild(doc.createTextNode(text.slice(cursor)));
    }
    textNode.parentNode?.replaceChild(fragment, textNode);
    if (marks.length >= MAX_MATCHES) break;
  }

  if (marks.length === 0) {
    return { total: 0, currentIndex: -1, activeElement: null, invalidRegex: false };
  }

  let resolvedIndex = desiredIndex;
  if (resolvedIndex < 0 && anchorLine && anchorLine > 0) {
    resolvedIndex = 0;
    for (let i = 0; i < marks.length; i++) {
      const lineHost = marks[i].closest('[data-source-line]') as HTMLElement | null;
      if (!lineHost) continue;
      const startLine = parseInt(lineHost.getAttribute('data-source-line') || '0', 10);
      const endLine = parseInt(lineHost.getAttribute('data-source-end-line') || String(startLine), 10);
      if ((startLine <= anchorLine && anchorLine <= endLine) || startLine >= anchorLine) {
        resolvedIndex = i;
        break;
      }
    }
  } else {
    resolvedIndex = ((desiredIndex % marks.length) + marks.length) % marks.length;
  }

  const activeElement = marks[resolvedIndex] || null;
  if (activeElement) {
    activeElement.classList.add('active');
  }

  return {
    total: marks.length,
    currentIndex: resolvedIndex,
    activeElement,
    invalidRegex: false,
  };
}
