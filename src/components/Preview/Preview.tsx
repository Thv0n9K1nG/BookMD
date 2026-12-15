import React, { useMemo, useRef, useEffect, useLayoutEffect, useState } from 'react';
import MarkdownIt from 'markdown-it';
import morphdom from 'morphdom';
import 'katex/dist/katex.min.css';
import { openUrl } from '@tauri-apps/plugin-opener';
import { resolveImageSource } from '../../utils/imagePath';
import { readImageData, isTauri } from '../../services/ipc';
import { ViewMode, InFileSearchState, InFileSearchMatchInfo } from '../../types';
import { CopyIcon } from '../common/Icons';
import { generateHeadingSlug, findHeadingElement } from '../../utils/slug';
import { markdownMathPlugin } from '../../utils/markdownMath';
import { markdownMermaidPlugin } from '../../utils/markdownMermaid';
import footnote from 'markdown-it-footnote';
import mermaid from 'mermaid';
import { getFileSessionState, saveEditorSessionState } from '../../utils/editorSession';
import { unwrapPreviewMatches, wrapPreviewMatches } from '../../utils/inFileSearch';
import {
  PreviewScrollAnchor,
  capturePreviewAnchor,
  computeCenteredPreviewElementScrollTop,
  findPreviewElementForLine,
  getSourceLineRange,
  resolvePreviewAnchorScrollTop,
} from '../../utils/scrollAnchor';
import { useTranslation } from '../../i18n';

interface PreviewProps {
  content: string;
  relativePath: string;
  workspacePath?: string;
  activeLine?: number;
  activeLineKey?: number;
  viewMode?: ViewMode;
  isVisible?: boolean;
  theme?: string;
  inFileSearch?: InFileSearchState;
  previewSearchNavCommand?: { direction: 'next' | 'prev'; seq: number };
  onPreviewSearchMatchInfo?: (info: InFileSearchMatchInfo) => void;
  onNavigateToFile?: (relPath: string) => void;
  onToast?: (message: string, type?: 'info' | 'success' | 'error') => void;
}

export const Preview: React.FC<PreviewProps> = ({
  content,
  relativePath,
  workspacePath,
  activeLine,
  activeLineKey,
  viewMode,
  isVisible,
  theme,
  inFileSearch,
  previewSearchNavCommand,
  onPreviewSearchMatchInfo,
  onNavigateToFile,
  onToast,
}) => {
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const containerRef = useRef<HTMLDivElement>(null);
  const activeFocusElRef = useRef<HTMLElement | null>(null);
  const scrollTimeoutRef = useRef<any>(null);
  const smoothAnchorTimerRef = useRef<any>(null);
  const pendingCursorSyncRef = useRef<number | null>(null);
  const prevDocPathRef = useRef<string>(`${workspacePath || ''}::${relativePath}`);
  const prevThemeRef = useRef<string | undefined>(theme);
  const savedScrollTopRef = useRef<number>(0);
  const savedAnchorRef = useRef<PreviewScrollAnchor | null>(null);
  const lastVisibleWidthRef = useRef<number>(0);
  const lastFocusDocLineRef = useRef<string>('');
  const isEffectiveVisible = isVisible ?? (viewMode === 'preview' || viewMode === 'split');
  const isEffectiveVisibleRef = useRef<boolean>(isEffectiveVisible);
  isEffectiveVisibleRef.current = isEffectiveVisible;
  const wasEffectiveVisibleRef = useRef<boolean>(isEffectiveVisible);
  const activeLineRef = useRef<number | undefined>(activeLine);
  activeLineRef.current = activeLine;
  const lastActiveLineWhileVisibleRef = useRef<number | undefined>(
    isEffectiveVisible ? activeLine : undefined
  );
  const hasBeenVisibleForDocRef = useRef<boolean>(isEffectiveVisible);
  const lastHandledNavKeyRef = useRef<number>(activeLineKey || 0);
  const isRestoringScrollRef = useRef<boolean>(false);
  const restoreCancelRef = useRef<(() => void) | null>(null);
  const onPreviewSearchMatchInfoRef = useRef(onPreviewSearchMatchInfo);
  onPreviewSearchMatchInfoRef.current = onPreviewSearchMatchInfo;
  const previewMatchIndexRef = useRef<number>(-1);
  const lastSearchNavSeqRef = useRef<number>(0);
  const lastPreviewCriteriaKeyRef = useRef<string>('');
  const [copyMenu, setCopyMenu] = useState<{
    x: number;
    y: number;
    text: string;
    label: string;
  } | null>(null);

  const md = useMemo(() => {
    const instance = new MarkdownIt({
      html: true,
      linkify: true,
      typographer: true,
      breaks: true,
    });

    // Support LaTeX math expressions ($...$ and $$...$$)
    instance.use(markdownMathPlugin);

    // Support Markdown Footnotes ([^1] and [^1]: ...)
    instance.use(footnote);

    // Support Mermaid diagram blocks (```mermaid ... ```)
    instance.use(markdownMermaidPlugin, {
      loadingText: t('preview.mermaidLoading'),
    });

    // Wrap code blocks (fences) in a dedicated non-scrolling wrapper so the copy button stays pinned in place
    const prevFence =
      instance.renderer.rules.fence ||
      function (tokens, idx, options, _env, self) {
        return self.renderToken(tokens, idx, options);
      };

    instance.renderer.rules.fence = (tokens, idx, options, env, self) => {
      const token = tokens[idx];
      const info = token.info ? token.info.trim() : '';
      if (info === 'mermaid') {
        return prevFence(tokens, idx, options, env, self);
      }
      const rawFence = prevFence(tokens, idx, options, env, self);
      const lineAttr = token.map
        ? ` data-source-line="${token.map[0] + 1}" data-source-end-line="${token.map[1]}"`
        : '';
      const attributedFence =
        lineAttr && rawFence.startsWith('<pre') && !rawFence.slice(0, 60).includes('data-source-line=')
          ? rawFence.replace('<pre', `<pre${lineAttr}`)
          : rawFence;
      return `<div class="code-block-wrapper">${attributedFence}</div>`;
    };

    // 1. Map source lines to block tokens for split-view scroll sync and focus zooming
    instance.core.ruler.push('source_lines', (state) => {
      state.tokens.forEach((token) => {
        if (token.map && token.nesting >= 0) {
          token.attrSet('data-source-line', String(token.map[0] + 1));
          token.attrSet('data-source-end-line', String(token.map[1]));
        }
      });
    });

    // 2. Automatically generate unique IDs for headings for internal anchor jumps (Vietnamese/Unicode supported)
    instance.core.ruler.push('heading_ids', (state) => {
      const seenSlugs = new Map<string, number>();
      state.tokens.forEach((token, idx) => {
        if (token.type === 'heading_open') {
          const nextToken = state.tokens[idx + 1];
          if (nextToken && nextToken.type === 'inline' && nextToken.content) {
            let slug = generateHeadingSlug(nextToken.content);
            if (slug) {
              const count = seenSlugs.get(slug) || 0;
              seenSlugs.set(slug, count + 1);
              if (count > 0) {
                slug = `${slug}-${count}`;
              }
              if (!token.attrGet('id')) {
                token.attrSet('id', slug);
              }
            }
          }
        }
      });
    });

    // 3. Mark external links with target="_blank" and noopener
    const defaultLinkRule =
      instance.renderer.rules.link_open ||
      function (tokens, idx, options, _env, self) {
        return self.renderToken(tokens, idx, options);
      };

    instance.renderer.rules.link_open = function (tokens, idx, options, env, self) {
      const token = tokens[idx];
      const hrefIndex = token.attrIndex('href');
      if (hrefIndex >= 0 && token.attrs) {
        const href = String(token.attrs[hrefIndex][1]);
        if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) {
          token.attrSet('target', '_blank');
          token.attrSet('rel', 'noopener noreferrer');
        }
      }
      return defaultLinkRule(tokens, idx, options, env, self);
    };

    // 4. Intercept markdown image tokens: resolve path and attach data-original-src for fallback
    const defaultImageRule =
      instance.renderer.rules.image ||
      function (tokens, idx, options, _env, self) {
        return self.renderToken(tokens, idx, options);
      };

    instance.renderer.rules.image = function (tokens, idx, options, env, self) {
      const token = tokens[idx];
      const srcIndex = token.attrIndex('src');
      if (srcIndex >= 0 && token.attrs) {
        const rawSrc = String(token.attrs[srcIndex][1]);
        const resolved = resolveImageSource(rawSrc, relativePath, workspacePath);
        token.attrs[srcIndex][1] = resolved;
        token.attrSet('data-original-src', rawSrc);
      }
      return defaultImageRule(tokens, idx, options, env, self);
    };

    return instance;
  }, [relativePath, workspacePath, t]);

  const renderedHtml = useMemo(() => {
    if (!content) {
      return `<div style="color: var(--text-tertiary); font-style: italic; margin-top: 2rem;">${t('preview.emptyPreview')}</div>`;
    }
    try {
      let html = md.render(content);
      // Rewrite any raw HTML <img> tags with relative or local src
      html = html.replace(/<img\b([^>]*\bsrc=["'])([^"']+)(["'])([^>]*?)(\/?)>/gi, (match, before, srcVal, quote, rest, selfClose) => {
        if (match.includes('data-original-src=')) {
          return match;
        }
        const resolved = resolveImageSource(srcVal, relativePath, workspacePath);
        return `<img${before}${resolved}${quote}${rest} data-original-src="${srcVal}"${selfClose ? ' /' : ''}>`;
      });
      return html;
    } catch (err: any) {
      return `<div style="color: var(--error);">${t('preview.renderError', { error: err?.message || err })}</div>`;
    }
  }, [content, md, relativePath, workspacePath, t]);

  const capturePreviewAnchors = (container: HTMLElement) => {
    if (!isEffectiveVisibleRef.current || isRestoringScrollRef.current || container.clientHeight <= 0) {
      return;
    }
    const anchor = capturePreviewAnchor(container, activeLineRef.current);
    const width = container.clientWidth;
    savedScrollTopRef.current = container.scrollTop;
    savedAnchorRef.current = anchor;
    if (width > 0) {
      lastVisibleWidthRef.current = width;
    }
    saveEditorSessionState(relativePath, workspacePath, {
      previewScrollTop: container.scrollTop,
      previewAnchor: anchor,
      previewViewportWidth: width > 0 ? width : undefined,
    });
  };

  const restorePreviewScrollReliably = (
    container: HTMLElement,
    computeTargetTop: () => number | null
  ) => {
    restoreCancelRef.current?.();

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    const cancel = () => {
      cancelled = true;
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      isRestoringScrollRef.current = false;
    };
    restoreCancelRef.current = cancel;

    isRestoringScrollRef.current = true;

    const applyTarget = (): boolean => {
      if (cancelled || containerRef.current !== container || container.clientHeight <= 0) {
        return false;
      }
      const target = computeTargetTop();
      if (target !== null) {
        container.scrollTop = target;
        savedScrollTopRef.current = container.scrollTop;
        return true;
      }
      return false;
    };

    // Apply synchronously (pre-paint when called from useLayoutEffect) so width reflows
    // never flash at Chromium's overflow-anchor offset, then refine across two frames.
    if (applyTarget()) {
      const syncAnchor = capturePreviewAnchor(container, activeLineRef.current);
      if (syncAnchor) {
        savedAnchorRef.current = syncAnchor;
      }
    }
    raf1 = requestAnimationFrame(() => {
      applyTarget();
      raf2 = requestAnimationFrame(() => {
        applyTarget();
        if (!cancelled && containerRef.current === container) {
          isRestoringScrollRef.current = false;
          capturePreviewAnchors(container);
        } else {
          isRestoringScrollRef.current = false;
        }
      });
    });

    return cancel;
  };

  // Robust DOM reconciliation using morphdom to eliminate image flickering on typing
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const docIdentity = `${workspacePath || ''}::${relativePath}`;

    // Full reset if switching to a different file/workspace or first render
    if (prevDocPathRef.current !== docIdentity || !container.hasChildNodes()) {
      prevDocPathRef.current = docIdentity;
      restoreCancelRef.current?.();
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
      if (smoothAnchorTimerRef.current) {
        clearTimeout(smoothAnchorTimerRef.current);
        smoothAnchorTimerRef.current = null;
      }
      pendingCursorSyncRef.current = null;
      container.innerHTML = renderedHtml;

      const session = getFileSessionState(relativePath, workspacePath);
      const savedScroll = session?.previewScrollTop || 0;
      const savedAnchor = session?.previewAnchor ?? null;
      const savedWidth = session?.previewViewportWidth || 0;
      savedScrollTopRef.current = savedScroll;
      savedAnchorRef.current = savedAnchor;
      hasBeenVisibleForDocRef.current = isEffectiveVisibleRef.current;
      lastActiveLineWhileVisibleRef.current = isEffectiveVisibleRef.current
        ? activeLineRef.current
        : undefined;
      if (isEffectiveVisibleRef.current && container.clientWidth > 0) {
        lastVisibleWidthRef.current = container.clientWidth;
      }

      // Skip restoring old session scroll if user explicitly jumped to a line via TOC / Search
      const isExplicitNavJump =
        typeof activeLineKey === 'number' && activeLineKey !== lastHandledNavKeyRef.current;

      if (isEffectiveVisibleRef.current) {
        if (isExplicitNavJump && typeof activeLine === 'number' && activeLine > 0) {
          lastHandledNavKeyRef.current = activeLineKey || 0;
          lastFocusDocLineRef.current = `${workspacePath || ''}::${relativePath}::${activeLine}::${activeLineKey || 0}`;
          restorePreviewScrollReliably(container, () => {
            const targetEl = findPreviewElementForLine(container, activeLine, true);
            return targetEl
              ? computeCenteredPreviewElementScrollTop(container, targetEl, activeLine)
              : null;
          });
        } else if (!isExplicitNavJump) {
          if (savedScroll > 0 && typeof activeLine === 'number') {
            lastFocusDocLineRef.current = `${workspacePath || ''}::${relativePath}::${activeLine}::${activeLineKey || 0}`;
          }
          restorePreviewScrollReliably(container, () => {
            const curW = container.clientWidth;
            if (savedAnchor && curW > 0 && savedWidth > 0 && Math.abs(curW - savedWidth) > 8) {
              return resolvePreviewAnchorScrollTop(container, savedAnchor);
            }
            if (savedAnchor && savedScroll === 0) {
              return 0;
            }
            if (savedScroll > 0) {
              return savedScroll;
            }
            return null;
          });
        }
      }
      return;
    }

    // Morph the DOM tree smoothly, preserving existing image elements and focus
    unwrapPreviewMatches(container);
    const temp = document.createElement('div');
    temp.className = 'preview-pane';
    temp.id = 'bookmd-preview';
    temp.innerHTML = renderedHtml;

    morphdom(container, temp, {
      childrenOnly: true,
      onBeforeElUpdated(fromEl, toEl) {
        // Preserve code copy buttons inside <pre> and mermaid diagrams
        if (
          fromEl.classList &&
          (fromEl.classList.contains('code-copy-btn') || fromEl.classList.contains('mermaid-copy-btn'))
        ) {
          return false;
        }

        // Mermaid diagram stability: If code hasn't changed and diagram is already rendered, retain it untouched!
        if (fromEl.classList && fromEl.classList.contains('mermaid-diagram')) {
          const fromCode = fromEl.getAttribute('data-mermaid-code');
          const toCode = toEl.getAttribute('data-mermaid-code');
          if (fromCode && fromCode === toCode && fromEl.getAttribute('data-rendered') === 'true') {
            return false;
          }
        }

        // Image stability: If image source hasn't changed, retain the existing DOM node completely!
        if (fromEl.tagName === 'IMG') {
          const fromSrc = fromEl.getAttribute('data-original-src') || fromEl.getAttribute('src');
          const toSrc = toEl.getAttribute('data-original-src') || toEl.getAttribute('src');
          if (fromSrc && fromSrc === toSrc) {
            // Update attributes if needed, but do not replace or reload the image DOM element
            if (toEl.hasAttribute('alt')) fromEl.setAttribute('alt', toEl.getAttribute('alt')!);
            if (toEl.hasAttribute('title')) fromEl.setAttribute('title', toEl.getAttribute('title')!);
            if (toEl.hasAttribute('width')) fromEl.setAttribute('width', toEl.getAttribute('width')!);
            return false;
          }
        }

        // Preserve current active focus indicator
        if (fromEl.classList && fromEl.classList.contains('preview-active-focus')) {
          toEl.classList.add('preview-active-focus');
        }

        return true;
      },
    });
  }, [renderedHtml, relativePath, workspacePath]);

  // Robust fallback: if webview blocks asset protocol (403, CSP, drive letter), load image bytes via IPC
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleError = (e: Event) => {
      const target = e.target as HTMLImageElement;
      if (target && target.tagName === 'IMG') {
        const originalSrc = target.getAttribute('data-original-src') || target.getAttribute('src');
        if (originalSrc && !target.getAttribute('data-fallback-attempted')) {
          target.setAttribute('data-fallback-attempted', 'true');
          readImageData(originalSrc, relativePath)
            .then((dataUrl) => {
              if (dataUrl) {
                target.src = dataUrl;
              }
            })
            .catch((err) => {
              console.warn('IPC image load fallback failed:', err);
            });
        }
      }
    };

    container.addEventListener('error', handleError, true);
    return () => {
      container.removeEventListener('error', handleError, true);
    };
  }, [relativePath]);

  // Intercept all link clicks in preview:
  // - NEVER navigate the current webview (prevents app from becoming a web browser)
  // - External URLs open in system browser via @tauri-apps/plugin-opener
  // - Anchors scroll smoothly within preview (Vietnamese/Unicode support)
  // - Relative markdown links open inside BookMD tabs
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleLinkClick = async (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement)?.closest('a');
      if (!anchor) return;

      const href = anchor.getAttribute('href');
      if (!href) return;

      // Crucial: prevent webview navigation
      e.preventDefault();
      e.stopPropagation();

      // In-page anchor link (e.g. #1-môi-trường-phân-tích--quy-trình-tái-lập-độc-lập)
      if (href.startsWith('#')) {
        const target = findHeadingElement(container, href);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      // External web / mailto links: open in system default browser
      if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) {
        try {
          if (isTauri) {
            await openUrl(href);
          } else {
            window.open(href, '_blank', 'noopener,noreferrer');
          }
        } catch (err) {
          console.error('Failed to open external URL:', err);
          window.open(href, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      // Relative markdown files (e.g. guide.md or ./docs/setup.md)
      if (href.endsWith('.md') || href.includes('.md#')) {
        onNavigateToFile?.(href);
        return;
      }
    };

    container.addEventListener('click', handleLinkClick);
    return () => {
      container.removeEventListener('click', handleLinkClick);
    };
  }, [onNavigateToFile]);

  // Synchronized zoom/focus in Split and Preview modes:
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if ((viewMode !== 'split' && viewMode !== 'preview') || typeof activeLine !== 'number') {
      if (activeFocusElRef.current) {
        activeFocusElRef.current.classList.remove('preview-active-focus');
        activeFocusElRef.current = null;
      }
      return;
    }

    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }

    const upcomingFocusKey = `${workspacePath || ''}::${relativePath}::${activeLine}::${activeLineKey || 0}`;
    if (lastFocusDocLineRef.current !== upcomingFocusKey) {
      pendingCursorSyncRef.current = activeLine;
    }

    scrollTimeoutRef.current = setTimeout(() => {
      scrollTimeoutRef.current = null;
      const targetEl = findPreviewElementForLine(container, activeLine, true);
      if (!targetEl) {
        pendingCursorSyncRef.current = null;
        return;
      }

      const focusKey = `${workspacePath || ''}::${relativePath}::${activeLine}::${activeLineKey || 0}`;
      const lineOrNavChanged = lastFocusDocLineRef.current !== focusKey;
      lastFocusDocLineRef.current = focusKey;
      lastHandledNavKeyRef.current = activeLineKey || 0;
      if (isEffectiveVisibleRef.current) {
        lastActiveLineWhileVisibleRef.current = activeLine;
      }

      if (activeFocusElRef.current !== targetEl) {
        if (activeFocusElRef.current) {
          activeFocusElRef.current.classList.remove('preview-active-focus');
        }
        targetEl.classList.add('preview-active-focus');
        activeFocusElRef.current = targetEl;
      } else if (!targetEl.classList.contains('preview-active-focus')) {
        targetEl.classList.add('preview-active-focus');
      }

      // Scroll into view when active cursor line moved OR an explicit TOC/Search navigation occurred
      if (lineOrNavChanged) {
        restoreCancelRef.current?.();
        if (smoothAnchorTimerRef.current) {
          clearTimeout(smoothAnchorTimerRef.current);
          smoothAnchorTimerRef.current = null;
        }
        const containerRect = container.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        if (targetRect.width <= 0 && targetRect.height <= 0) {
          pendingCursorSyncRef.current = null;
          return;
        }
        const range = getSourceLineRange(targetEl);
        let isComfortablyVisible: boolean;
        if (
          range &&
          range.end > range.start &&
          targetRect.height > container.clientHeight * 0.8
        ) {
          const clamped = Math.max(range.start, Math.min(range.end, activeLine));
          const progress = (clamped - range.start) / (range.end - range.start);
          const focusPointY = targetRect.top + progress * targetRect.height;
          isComfortablyVisible =
            focusPointY >= containerRect.top + 40 && focusPointY <= containerRect.bottom - 40;
        } else {
          isComfortablyVisible =
            targetRect.top >= containerRect.top + 40 &&
            targetRect.bottom <= containerRect.bottom - 40;
        }

        if (!isComfortablyVisible) {
          const targetTop =
            computeCenteredPreviewElementScrollTop(container, targetEl, activeLine) ??
            container.scrollTop;
          const isDistantJump = Math.abs(targetTop - container.scrollTop) > container.clientHeight * 1.5;

          if (isDistantJump) {
            // Instant jump for long-distance TOC/Search navigation so the scroll settles
            // immediately and anchor capture records the final target instead of a mid-animation frame.
            pendingCursorSyncRef.current = null;
            container.scrollTop = targetTop;
            capturePreviewAnchors(container);
            requestAnimationFrame(() => {
              if (containerRef.current === container) {
                capturePreviewAnchors(container);
              }
            });
          } else {
            pendingCursorSyncRef.current = activeLine;
            if (targetRect.height > container.clientHeight * 0.8) {
              container.scrollTo({ top: targetTop, behavior: 'smooth' });
            } else {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            // Keep anchor synced with current focus element after smooth scroll settles
            smoothAnchorTimerRef.current = setTimeout(() => {
              smoothAnchorTimerRef.current = null;
              pendingCursorSyncRef.current = null;
              if (containerRef.current === container) {
                capturePreviewAnchors(container);
              }
            }, 350);
          }
        } else {
          pendingCursorSyncRef.current = null;
          capturePreviewAnchors(container);
        }
      } else {
        pendingCursorSyncRef.current = null;
      }
    }, 60);

    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
    };
  }, [activeLine, activeLineKey, viewMode, renderedHtml, relativePath, workspacePath]);

  // 1. Add copy buttons to code blocks in the rendered markdown
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const preElements = container.querySelectorAll<HTMLPreElement>('pre');
    preElements.forEach((pre) => {
      if (pre.closest('.mermaid-diagram')) return;

      // Ensure pre is enclosed in a dedicated .code-block-wrapper so the copy button stays pinned in place during horizontal scrolling
      let wrapper = pre.parentElement;
      if (!wrapper || !wrapper.classList.contains('code-block-wrapper')) {
        wrapper = document.createElement('div');
        wrapper.className = 'code-block-wrapper';
        pre.parentNode?.insertBefore(wrapper, pre);
        wrapper.appendChild(pre);
      }

      const existingBtn = wrapper.querySelector<HTMLButtonElement>('.code-copy-btn');
      if (existingBtn) {
        if (!existingBtn.classList.contains('copied')) {
          existingBtn.title = t('preview.copy');
        }
        existingBtn.setAttribute('aria-label', t('preview.copy'));
        return;
      }

      const btn = document.createElement('button');
      btn.className = 'code-copy-btn';
      btn.type = 'button';
      btn.title = t('preview.copy');
      btn.setAttribute('aria-label', t('preview.copy'));
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
      btn.onclick = (e) => {
        e.stopPropagation();
        const code = pre.querySelector('code');
        const codeText = code ? code.innerText : pre.innerText;
        navigator.clipboard.writeText(codeText);
        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
        btn.classList.add('copied');
        btn.title = tRef.current('common.copied');
        onToastRef.current?.(tRef.current('preview.copiedCode'), 'success');
        setTimeout(() => {
          btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
          btn.classList.remove('copied');
          btn.title = tRef.current('preview.copy');
        }, 2000);
      };
      wrapper.appendChild(btn);
    });
  }, [renderedHtml, t]);

  // 2. Render Mermaid diagrams into SVGs with DOM caching & error handling
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Update tooltips on already-rendered mermaid copy buttons when language changes
    container.querySelectorAll<HTMLButtonElement>('.mermaid-copy-btn').forEach((existingBtn) => {
      if (!existingBtn.classList.contains('copied')) {
        existingBtn.title = t('preview.copy');
      }
      existingBtn.setAttribute('aria-label', t('preview.copyMermaidCode'));
    });

    // Invalidate rendered diagrams if theme changed
    if (prevThemeRef.current !== theme) {
      prevThemeRef.current = theme;
      const allDiagrams = container.querySelectorAll<HTMLElement>('.mermaid-diagram');
      allDiagrams.forEach((el) => {
        el.removeAttribute('data-rendered');
      });
    }

    const unrendered = Array.from(
      container.querySelectorAll<HTMLElement>('.mermaid-diagram:not([data-rendered="true"])')
    );
    if (unrendered.length === 0) return;

    let isCancelled = false;

    const renderDiagrams = async () => {
      const isDark =
        theme === 'dark' || document.documentElement.getAttribute('data-theme') === 'dark';
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: isDark ? 'dark' : 'default',
          securityLevel: 'loose',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        });
      } catch (e) {
        console.warn('Mermaid initialization warning:', e);
      }

      for (let i = 0; i < unrendered.length; i++) {
        if (isCancelled) break;
        const el = unrendered[i];
        const rawCode = decodeURIComponent(el.getAttribute('data-mermaid-code') || '').trim();
        if (!rawCode) continue;

        const target = (el.querySelector('.mermaid-target') as HTMLElement) || el;
        const id = `mermaid-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`;

        try {
          const { svg } = await mermaid.render(id, rawCode);
          if (isCancelled) break;
          target.innerHTML = svg;
          el.setAttribute('data-rendered', 'true');
          el.classList.remove('has-error');

          // Attach copy button to mermaid diagram if not present
          if (!el.querySelector('.mermaid-copy-btn')) {
            const btn = document.createElement('button');
            btn.className = 'mermaid-copy-btn';
            btn.type = 'button';
            btn.title = tRef.current('preview.copy');
            btn.setAttribute('aria-label', tRef.current('preview.copyMermaidCode'));
            btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
            btn.onclick = (e) => {
              e.stopPropagation();
              navigator.clipboard.writeText(rawCode);
              btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
              btn.classList.add('copied');
              btn.title = tRef.current('common.copied');
              onToastRef.current?.(tRef.current('preview.copiedMermaid'), 'success');
              setTimeout(() => {
                btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
                btn.classList.remove('copied');
                btn.title = tRef.current('preview.copy');
              }, 2000);
            };
            el.appendChild(btn);
          }
        } catch (err: any) {
          if (isCancelled) break;
          const stray = document.getElementById(id) || document.getElementById(`d${id}`);
          if (stray) stray.remove();

          el.setAttribute('data-rendered', 'error');
          el.classList.add('has-error');
          target.innerHTML = `
            <div class="mermaid-error">
              <div class="mermaid-error-title">${tRef.current('preview.mermaidErrorTitle')}</div>
              <div class="mermaid-error-desc">${err?.message || tRef.current('preview.mermaidInvalidSyntax')}</div>
            </div>
          `;
        }
      }
    };

    renderDiagrams();

    return () => {
      isCancelled = true;
    };
  }, [renderedHtml, theme, t]);

  // In-File Find DOM highlighting for Preview & Split modes
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!inFileSearch?.isOpen || !inFileSearch.query) {
      unwrapPreviewMatches(container);
      previewMatchIndexRef.current = -1;
      lastPreviewCriteriaKeyRef.current = '';
      if (viewMode === 'preview') {
        onPreviewSearchMatchInfoRef.current?.({ total: 0, currentIndex: -1, invalidRegex: false });
      }
      return;
    }

    const criteriaKey = [
      inFileSearch.isOpen,
      inFileSearch.query,
      inFileSearch.caseSensitive,
      inFileSearch.wholeWord,
      inFileSearch.isRegex,
      inFileSearch.requestKey,
      relativePath,
      workspacePath || '',
    ].join('::');

    const navSeq = previewSearchNavCommand?.seq || 0;
    const navTriggered = navSeq > 0 && navSeq !== lastSearchNavSeqRef.current;
    const criteriaChanged = criteriaKey !== lastPreviewCriteriaKeyRef.current;

    lastSearchNavSeqRef.current = navSeq;
    lastPreviewCriteriaKeyRef.current = criteriaKey;

    let desiredIndex = Math.max(0, previewMatchIndexRef.current);
    let anchorLine: number | undefined;

    if (navTriggered) {
      const prevIdx = previewMatchIndexRef.current;
      if (prevIdx < 0) {
        desiredIndex = 0;
      } else {
        desiredIndex =
          previewSearchNavCommand?.direction === 'prev' ? prevIdx - 1 : prevIdx + 1;
      }
    } else if (criteriaChanged) {
      if (inFileSearch.fromWorkspaceHandoff && inFileSearch.anchorLine) {
        desiredIndex = -1;
        anchorLine = inFileSearch.anchorLine;
      } else {
        desiredIndex = 0;
      }
    }

    const res = wrapPreviewMatches(
      container,
      inFileSearch.query,
      {
        caseSensitive: inFileSearch.caseSensitive,
        wholeWord: inFileSearch.wholeWord,
        isRegex: inFileSearch.isRegex,
      },
      desiredIndex,
      anchorLine
    );

    previewMatchIndexRef.current = res.currentIndex;

    if (viewMode === 'preview') {
      onPreviewSearchMatchInfoRef.current?.({
        total: res.total,
        currentIndex: res.currentIndex,
        invalidRegex: res.invalidRegex,
      });
      if ((navTriggered || criteriaChanged) && res.activeElement) {
        const elToScroll = res.activeElement;
        requestAnimationFrame(() => {
          elToScroll.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    }
  }, [
    renderedHtml,
    viewMode,
    relativePath,
    workspacePath,
    inFileSearch?.isOpen,
    inFileSearch?.query,
    inFileSearch?.caseSensitive,
    inFileSearch?.wholeWord,
    inFileSearch?.isRegex,
    inFileSearch?.requestKey,
    inFileSearch?.fromWorkspaceHandoff,
    inFileSearch?.anchorLine,
    previewSearchNavCommand?.seq,
    previewSearchNavCommand?.direction,
  ]);

  // 3. Right-click context menu for selected text, code blocks, or mermaid diagrams
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleContextMenu = (e: MouseEvent) => {
      const selection = window.getSelection();
      const selectedText = selection ? selection.toString() : '';
      if (selectedText.trim()) {
        e.preventDefault();
        setCopyMenu({
          x: e.clientX,
          y: e.clientY,
          text: selectedText,
          label: tRef.current('preview.copySelected'),
        });
        return;
      }

      const mermaidBlock = (e.target as HTMLElement)?.closest('.mermaid-diagram');
      if (mermaidBlock) {
        const rawCode = decodeURIComponent(mermaidBlock.getAttribute('data-mermaid-code') || '');
        if (rawCode) {
          e.preventDefault();
          setCopyMenu({
            x: e.clientX,
            y: e.clientY,
            text: rawCode,
            label: tRef.current('preview.copyMermaidCode'),
          });
          return;
        }
      }

      const preBlock = (e.target as HTMLElement)?.closest('pre');
      if (preBlock) {
        e.preventDefault();
        const codeEl = preBlock.querySelector('code');
        const text = codeEl ? codeEl.innerText : preBlock.innerText;
        setCopyMenu({
          x: e.clientX,
          y: e.clientY,
          text,
          label: tRef.current('preview.copyFullBlock'),
        });
        return;
      }
    };

    container.addEventListener('contextmenu', handleContextMenu);
    return () => {
      container.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [t]);

  // 3. Dismiss context menu on click outside or contextmenu elsewhere
  useEffect(() => {
    if (!copyMenu) return;
    const handleOutside = () => setCopyMenu(null);
    window.addEventListener('click', handleOutside);
    window.addEventListener('contextmenu', handleOutside);
    return () => {
      window.removeEventListener('click', handleOutside);
      window.removeEventListener('contextmenu', handleOutside);
    };
  }, [copyMenu]);

  // Track scroll position and source-line anchor in preview per file
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      capturePreviewAnchors(el);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      restoreCancelRef.current?.();
      el.removeEventListener('scroll', onScroll);
    };
  }, [relativePath, workspacePath]);

  // Preserve & restore scroll anchor across Split <-> Preview width changes and Editor -> Preview transitions
  useLayoutEffect(() => {
    const container = containerRef.current;
    const wasVisible = wasEffectiveVisibleRef.current;
    wasEffectiveVisibleRef.current = isEffectiveVisible;

    if (!container) return;

    if (!isEffectiveVisible) {
      if (smoothAnchorTimerRef.current) {
        clearTimeout(smoothAnchorTimerRef.current);
        smoothAnchorTimerRef.current = null;
      }
      lastActiveLineWhileVisibleRef.current = activeLineRef.current;
      return;
    }

    const pendingCursorTarget = pendingCursorSyncRef.current;
    pendingCursorSyncRef.current = null;
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = null;
    }
    if (smoothAnchorTimerRef.current) {
      clearTimeout(smoothAnchorTimerRef.current);
      smoothAnchorTimerRef.current = null;
    }

    const currentActiveLine = activeLineRef.current;
    const staleTopAnchorForCursor =
      (!savedAnchorRef.current ||
        (savedAnchorRef.current.line <= 1 && savedScrollTopRef.current <= 2)) &&
      typeof currentActiveLine === 'number' &&
      currentActiveLine > 1;
    const cursorMovedWhileHidden =
      !wasVisible &&
      typeof currentActiveLine === 'number' &&
      (!hasBeenVisibleForDocRef.current
        ? staleTopAnchorForCursor
        : lastActiveLineWhileVisibleRef.current !== undefined &&
          currentActiveLine !== lastActiveLineWhileVisibleRef.current);

    const inconsistentCursorAnchor =
      typeof currentActiveLine === 'number' &&
      currentActiveLine > 1 &&
      Boolean(
        savedAnchorRef.current?.isCursorAnchor &&
          savedAnchorRef.current.endLine < currentActiveLine &&
          Math.abs(savedAnchorRef.current.line - currentActiveLine) > 10
      );

    const shouldCenterOnCursor =
      typeof currentActiveLine === 'number' &&
      (cursorMovedWhileHidden ||
        pendingCursorTarget !== null ||
        inconsistentCursorAnchor ||
        (!savedAnchorRef.current && currentActiveLine > 1));

    hasBeenVisibleForDocRef.current = true;
    lastActiveLineWhileVisibleRef.current = currentActiveLine;

    const currentWidth = container.clientWidth;
    const prevWidth = lastVisibleWidthRef.current;
    const widthChanged =
      currentWidth > 0 && prevWidth > 0 && Math.abs(currentWidth - prevWidth) > 8;
    if (currentWidth > 0) {
      lastVisibleWidthRef.current = currentWidth;
    }

    const computeCenteredCursorTop = (): number | null => {
      if (typeof currentActiveLine !== 'number') return null;
      const targetEl = findPreviewElementForLine(container, currentActiveLine, true);
      return targetEl
        ? computeCenteredPreviewElementScrollTop(container, targetEl, currentActiveLine)
        : null;
    };

    if (shouldCenterOnCursor && typeof currentActiveLine === 'number') {
      const targetEl = findPreviewElementForLine(container, currentActiveLine, true);
      if (targetEl) {
        if (activeFocusElRef.current !== targetEl) {
          activeFocusElRef.current?.classList.remove('preview-active-focus');
          targetEl.classList.add('preview-active-focus');
          activeFocusElRef.current = targetEl;
        }
        lastFocusDocLineRef.current = `${workspacePath || ''}::${relativePath}::${currentActiveLine}::${activeLineKey || 0}`;
      }
    }

    const cancel = restorePreviewScrollReliably(container, () => {
      // Case 1: Unsettled cursor jump, cursor moved while hidden, or missing/stale cursor anchor -> focus on cursor
      if (shouldCenterOnCursor) {
        const centered = computeCenteredCursorTop();
        if (centered !== null) {
          return centered;
        }
      }

      // Case 2: Split <-> Preview width reflow OR anchor saved -> resolve exact DOM block anchor
      if (savedAnchorRef.current && (widthChanged || !wasVisible)) {
        const resolved = resolvePreviewAnchorScrollTop(container, savedAnchorRef.current);
        if (resolved !== null) {
          return resolved;
        }
        if (typeof currentActiveLine === 'number' && currentActiveLine > 1) {
          const fallbackCentered = computeCenteredCursorTop();
          if (fallbackCentered !== null) {
            return fallbackCentered;
          }
        }
      }

      // Case 3: Restore exact saved scrollTop if unchanged width & hidden -> visible
      if (!wasVisible && savedScrollTopRef.current > 0) {
        return savedScrollTopRef.current;
      }

      return null;
    });

    return cancel;
  }, [isEffectiveVisible, viewMode]);

  return (
    <>
      <div
        className={`preview-pane${isEffectiveVisible ? '' : ' pane-hidden'}`}
        id="bookmd-preview"
        aria-hidden={!isEffectiveVisible}
        ref={containerRef}
      />

      {copyMenu && (
        <div
          className="context-menu"
          style={{
            position: 'fixed',
            left: `${Math.min(copyMenu.x, window.innerWidth - 250)}px`,
            top: `${Math.min(copyMenu.y, window.innerHeight - 80)}px`,
            zIndex: 9999,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="context-menu-item"
            onClick={() => {
              navigator.clipboard.writeText(copyMenu.text);
              onToast?.(t('preview.copiedToClipboard'), 'success');
              setCopyMenu(null);
            }}
          >
            <CopyIcon size={14} style={{ marginRight: '8px' }} />
            <span>{copyMenu.label}</span>
          </div>
        </div>
      )}
    </>
  );
};
