export interface PreviewScrollAnchor {
  line: number;
  endLine: number;
  /** Element top relative to scroll container top (`elRect.top - containerRect.top`) */
  viewportOffset: number;
  /** Fraction [0..1] past element top when the anchored block straddles the top viewport edge */
  fractionInBlock: number;
  isCursorAnchor: boolean;
}

function normalizePreviewTargetElement(el: HTMLElement): HTMLElement {
  let targetEl =
    el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE'
      ? (el.parentElement as HTMLElement)
      : el;

  if (targetEl.parentElement?.tagName === 'BLOCKQUOTE') {
    targetEl = targetEl.parentElement as HTMLElement;
  } else {
    const bq = targetEl.closest('blockquote');
    if (bq) {
      targetEl = bq as HTMLElement;
    }
  }
  return targetEl;
}

const WRAPPER_CONTAINER_TAGS = new Set(['UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'BLOCKQUOTE']);

/**
 * Extracts 1-based `[start, end]` source line range from an element or its closest
 * attributed descendant/ancestor (e.g. `<pre>` wrapping `<code data-source-line="...">`).
 */
export function getSourceLineRange(el: HTMLElement): { start: number; end: number } | null {
  const readAttrs = (node: Element | null): { start: number; end: number } | null => {
    if (!node) return null;
    const rawStart = node.getAttribute('data-source-line');
    if (!rawStart) return null;
    const start = parseInt(rawStart, 10);
    if (!Number.isFinite(start) || start <= 0) return null;
    const rawEnd = node.getAttribute('data-source-end-line');
    const parsedEnd = rawEnd ? parseInt(rawEnd, 10) : start;
    const end = Number.isFinite(parsedEnd) && parsedEnd >= start ? parsedEnd : start;
    return { start, end };
  };

  return (
    readAttrs(el) ??
    readAttrs(el.querySelector('[data-source-line]')) ??
    readAttrs(el.closest('[data-source-line]'))
  );
}

/**
 * Finds the best rendered Preview DOM element corresponding to a 1-based Markdown source line.
 * When `normalizeBlockquote` is true, elements inside a blockquote expand to the outer blockquote (for focus styling).
 */
export function findPreviewElementForLine(
  container: HTMLElement,
  targetLine: number,
  normalizeBlockquote = true
): HTMLElement | null {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>('[data-source-line]')
  );
  if (candidates.length === 0) return null;

  let bestEl: HTMLElement | null = null;
  let minSpan = Infinity;
  let bestStartLine = -1;

  for (const el of candidates) {
    const start = parseInt(el.getAttribute('data-source-line') || '0', 10);
    const end = parseInt(el.getAttribute('data-source-end-line') || String(start), 10);

    if (start <= targetLine && targetLine <= end) {
      const span = end - start;
      if (span < minSpan) {
        minSpan = span;
        bestEl = el;
      }
    } else if (minSpan === Infinity && start <= targetLine && start > bestStartLine) {
      bestStartLine = start;
      bestEl = el;
    }
  }

  // If `targetLine` falls on a blank line inside a multi-line container (e.g. long `<ul>` or `<blockquote>`),
  // refine to the closest descendant block before `targetLine` instead of jumping up to line 1 of the container.
  if (
    bestEl &&
    minSpan > 0 &&
    WRAPPER_CONTAINER_TAGS.has(bestEl.tagName) &&
    (bestEl.tagName !== 'BLOCKQUOTE' || !normalizeBlockquote)
  ) {
    const descendants = Array.from(bestEl.querySelectorAll<HTMLElement>('[data-source-line]'));
    let childMatch: HTMLElement | null = null;
    let childStart = -1;
    let childSpan = Infinity;

    for (const child of descendants) {
      const cStart = parseInt(child.getAttribute('data-source-line') || '0', 10);
      const cEnd = parseInt(child.getAttribute('data-source-end-line') || String(cStart), 10);
      const cSpan = cEnd - cStart;
      if (cStart > 0 && cStart <= targetLine && cSpan < minSpan) {
        if (cStart > childStart || (cStart === childStart && cSpan < childSpan)) {
          childStart = cStart;
          childSpan = cSpan;
          childMatch = child;
        }
      }
    }

    if (childMatch) {
      bestEl = childMatch;
    }
  }

  if (!bestEl && targetLine <= 1) {
    bestEl = candidates[0];
  }

  if (!bestEl) return null;
  if (normalizeBlockquote) {
    return normalizePreviewTargetElement(bestEl);
  }
  return bestEl.tagName === 'CODE' && bestEl.parentElement?.tagName === 'PRE'
    ? (bestEl.parentElement as HTMLElement)
    : bestEl;
}

function buildAnchorForElement(
  el: HTMLElement,
  containerTop: number,
  isCursorAnchor: boolean
): PreviewScrollAnchor | null {
  const range = getSourceLineRange(el);
  if (!range) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 && r.height <= 0) return null;

  const viewportOffset = r.top - containerTop;
  const fractionInBlock =
    r.height > 0 ? Math.max(0, Math.min(1, (containerTop - r.top) / r.height)) : 0;

  return {
    line: range.start,
    endLine: range.end,
    viewportOffset,
    fractionInBlock,
    isCursorAnchor,
  };
}

/**
 * Captures a layout-independent anchor in Preview by preferring the active cursor block
 * when visible in the viewport, or falling back to the topmost visible `[data-source-line]` block.
 */
export function capturePreviewAnchor(
  container: HTMLElement,
  activeLine?: number
): PreviewScrollAnchor | null {
  if (!container || container.clientHeight <= 0) return null;

  if (container.scrollTop <= 2) {
    return {
      line: 1,
      endLine: 1,
      viewportOffset: 0,
      fractionInBlock: 0,
      isCursorAnchor: Boolean(activeLine && activeLine <= 1),
    };
  }

  const cRect = container.getBoundingClientRect();

  // Priority 1: keep active cursor block pinned at its viewport offset if currently visible
  if (typeof activeLine === 'number' && activeLine > 0) {
    const cursorEl = findPreviewElementForLine(container, activeLine, false);
    if (cursorEl) {
      const r = cursorEl.getBoundingClientRect();
      if (r.height > 0 && r.bottom > cRect.top + 8 && r.top < cRect.bottom - 8) {
        const anchor = buildAnchorForElement(cursorEl, cRect.top, true);
        if (anchor) return anchor;
      }
    }
  }

  // Priority 2: anchor to the topmost visible block (most specific nested element at top edge)
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>('[data-source-line]')
  );
  let bestEl: HTMLElement | null = null;
  let bestDist = Infinity;
  let bestSpan = Infinity;

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.height <= 0 || r.bottom <= cRect.top + 4 || r.top > cRect.bottom) {
      continue;
    }

    const start = parseInt(el.getAttribute('data-source-line') || '0', 10);
    const end = parseInt(el.getAttribute('data-source-end-line') || String(start), 10);
    const span = end - start;
    // Distance below top edge (0 if straddling the top edge)
    const dist = r.top <= cRect.top + 4 ? 0 : r.top - cRect.top;

    if (dist < bestDist - 2 || (Math.abs(dist - bestDist) <= 2 && span < bestSpan)) {
      bestDist = dist;
      bestSpan = span;
      bestEl = el;
    }
  }

  if (!bestEl) return null;
  return buildAnchorForElement(bestEl, cRect.top, false);
}

/**
 * Resolves a previously captured `PreviewScrollAnchor` into an exact pixel `scrollTop`
 * for the container's current width and reflowed layout.
 */
export function resolvePreviewAnchorScrollTop(
  container: HTMLElement,
  anchor: PreviewScrollAnchor
): number | null {
  if (!container || container.clientHeight <= 0) return null;

  if (anchor.line <= 1 && anchor.viewportOffset === 0 && anchor.fractionInBlock === 0) {
    return 0;
  }

  const el = findPreviewElementForLine(container, anchor.line, false);
  if (!el) return null;

  const cRect = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.width <= 0 && r.height <= 0) return null;
  const elTopInScroll = r.top - cRect.top + container.scrollTop;
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);

  let rawTop: number;
  if (anchor.viewportOffset >= 0) {
    const clampedOffset = Math.min(anchor.viewportOffset, Math.max(0, container.clientHeight - 40));
    rawTop = elTopInScroll - clampedOffset;
  } else {
    rawTop = elTopInScroll + anchor.fractionInBlock * r.height;
  }

  return Math.max(0, Math.min(maxScroll, rawTop));
}

/**
 * Computes centered `scrollTop` for a rendered Preview element, interpolating linearly
 * by `activeLine` when a single block (e.g. long fenced code block or multi-line paragraph)
 * is taller than the viewport.
 */
export function computeCenteredPreviewElementScrollTop(
  container: HTMLElement,
  targetEl: HTMLElement,
  activeLine?: number
): number | null {
  if (!container || !targetEl || container.clientHeight <= 0) return null;

  const cRect = container.getBoundingClientRect();
  const r = targetEl.getBoundingClientRect();
  if (r.width <= 0 && r.height <= 0) return null;

  const elTopInScroll = r.top - cRect.top + container.scrollTop;
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
  const range = getSourceLineRange(targetEl);

  if (
    range &&
    range.end > range.start &&
    typeof activeLine === 'number' &&
    r.height > container.clientHeight * 0.8
  ) {
    const clampedLine = Math.max(range.start, Math.min(range.end, activeLine));
    const progress = (clampedLine - range.start) / (range.end - range.start);
    const lineYInScroll = elTopInScroll + progress * r.height;
    return Math.max(0, Math.min(maxScroll, lineYInScroll - container.clientHeight / 2));
  }

  return Math.max(
    0,
    Math.min(maxScroll, elTopInScroll - Math.max(0, (container.clientHeight - r.height) / 2))
  );
}

/**
 * Computes a target `scrollTop` inside a scroll container for positioning a line block
 * either centered, aligned to top (`start`), or pinned at an explicit viewport offset (`yOffset`).
 */
export function computeEditorTargetScrollTop(
  blockTop: number,
  blockHeight: number,
  viewportHeight: number,
  options: { y?: 'center' | 'start'; yOffset?: number | null }
): number {
  const safeHeight = Math.max(0, viewportHeight);
  if (typeof options.yOffset === 'number' && Number.isFinite(options.yOffset)) {
    const clampedOffset = Math.max(0, Math.min(options.yOffset, Math.max(0, safeHeight - blockHeight)));
    return Math.max(0, blockTop - clampedOffset);
  }
  if (options.y === 'start') {
    return Math.max(0, blockTop);
  }
  return Math.max(0, blockTop - Math.max(0, (safeHeight - blockHeight) / 2));
}
