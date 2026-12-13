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
): PreviewScrollAnchor {
  const r = el.getBoundingClientRect();
  const start = parseInt(el.getAttribute('data-source-line') || '1', 10);
  const end = parseInt(el.getAttribute('data-source-end-line') || String(start), 10);
  const viewportOffset = r.top - containerTop;
  const fractionInBlock =
    r.height > 0 ? Math.max(0, Math.min(1, (containerTop - r.top) / r.height)) : 0;

  return {
    line: start,
    endLine: end,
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
      if (r.bottom > cRect.top + 8 && r.top < cRect.bottom - 8) {
        return buildAnchorForElement(cursorEl, cRect.top, true);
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
