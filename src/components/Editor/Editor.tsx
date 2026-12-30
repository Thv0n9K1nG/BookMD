import React, { useEffect, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentMore, indentLess } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import {
  search,
  SearchQuery,
  setSearchQuery,
  findNext,
  findPrevious,
  replaceNext,
  replaceAll,
} from '@codemirror/search';
import { saveImage } from '../../services/ipc';
import {
  buildImageHtmlTag,
  cacheImageWidth,
  detectImageWidth,
  getCachedImageWidth,
  getImageNaturalWidth,
} from '../../utils/imagePath';
import {
  Theme,
  Settings,
  KeybindingAction,
  ViewMode,
  InFileSearchState,
  InFileSearchMatchInfo,
} from '../../types';
import {
  getKeybinding,
  matchKeybinding,
  executeFormattingCommand,
} from '../../utils/keybindings';
import { tryParseClipboardRichText } from '../../utils/tablePaste';
import {
  hasSvgInClipboard,
  extractSvgFromClipboard,
  convertSvgXmlToPngBase64,
  prepareSvgFilePayload,
  isRawSvgString,
} from '../../utils/svgPaste';
import {
  getFileSessionState,
  saveEditorSessionState,
  clampSelectionToDoc,
} from '../../utils/editorSession';
import {
  findDocumentMatches,
  findMatchIndexBySelection,
  selectAnchorMatchIndex,
  InFileMatch,
} from '../../utils/inFileSearch';
import { computeEditorTargetScrollTop } from '../../utils/scrollAnchor';
import { useTranslation } from '../../i18n';

export interface EditorSearchActions {
  findNext: () => void;
  findPrevious: () => void;
  replaceNext: () => void;
  replaceAll: () => void;
  getSelectedSingleLineText: () => string;
  focus: () => void;
}

interface EditorProps {
  content: string;
  relativePath: string;
  workspacePath?: string;
  theme: Theme;
  settings: Settings;
  targetLine?: number;
  targetLineKey?: number;
  viewMode?: ViewMode;
  isActiveTab?: boolean;
  isVisible?: boolean;
  inFileSearch?: InFileSearchState;
  onChange: (value: string) => void;
  onSave: () => void;
  onCursorChange?: (line: number, col: number) => void;
  onToast?: (msg: string, type?: 'info' | 'success' | 'error') => void;
  onImagePasted?: (imageRelativePath: string) => void;
  onInFileSearchMatchInfo?: (info: InFileSearchMatchInfo) => void;
  onRegisterSearchActions?: (actions: EditorSearchActions | null) => void;
}

export const Editor: React.FC<EditorProps> = ({
  content,
  relativePath,
  workspacePath,
  theme,
  settings,
  targetLine,
  targetLineKey,
  viewMode,
  isActiveTab = true,
  isVisible = true,
  inFileSearch,
  onChange,
  onSave,
  onCursorChange,
  onToast,
  onImagePasted,
  onInFileSearchMatchInfo,
  onRegisterSearchActions,
}) => {
  const { t } = useTranslation();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const savedScrollTopRef = useRef<number>(0);
  const savedTopVisiblePosRef = useRef<number>(0);
  const savedCursorOffsetRef = useRef<number | null>(null);
  const lastVisibleWidthRef = useRef<number>(0);
  const savedSessionWidthRef = useRef<number>(0);
  const pendingTargetLineRef = useRef<number | null>(null);
  const jumpCancelRef = useRef<(() => void) | null>(null);
  const isVisibleRef = useRef<boolean>(isVisible);
  isVisibleRef.current = isVisible;
  const isActiveTabRef = useRef<boolean>(isActiveTab);
  isActiveTabRef.current = isActiveTab;
  const wasVisibleRef = useRef<boolean>(isVisible);
  const isRestoringScrollRef = useRef<boolean>(false);
  const isInitialMountRestoreRef = useRef<boolean>(true);
  const contentRef = useRef(content);
  contentRef.current = content;

  // Use refs for settings and callbacks so event handlers always have fresh values without re-creating EditorView
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const workspacePathRef = useRef(workspacePath);
  workspacePathRef.current = workspacePath;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const onCursorChangeRef = useRef(onCursorChange);
  onCursorChangeRef.current = onCursorChange;

  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const onImagePastedRef = useRef(onImagePasted);
  onImagePastedRef.current = onImagePasted;

  const inFileSearchRef = useRef(inFileSearch);
  inFileSearchRef.current = inFileSearch;

  const onInFileSearchMatchInfoRef = useRef(onInFileSearchMatchInfo);
  onInFileSearchMatchInfoRef.current = onInFileSearchMatchInfo;

  const onRegisterSearchActionsRef = useRef(onRegisterSearchActions);
  onRegisterSearchActionsRef.current = onRegisterSearchActions;

  const prevSearchCriteriaKeyRef = useRef<string>('');

  const captureEditorAnchors = (view: EditorView, force = false) => {
    if (!isVisibleRef.current || (!force && isRestoringScrollRef.current)) return;
    const scroller = view.scrollDOM;
    if (!scroller || scroller.clientHeight <= 0) return;

    const scrollTop = scroller.scrollTop;
    const width = scroller.clientWidth;
    const topPos = view.lineBlockAtHeight(scrollTop).from;
    const sel = view.state.selection.main;
    const line = view.state.doc.lineAt(sel.head);

    let cursorOffset: number | null = null;
    const coords = view.coordsAtPos(sel.head);
    const sr = scroller.getBoundingClientRect();
    if (coords && coords.bottom > sr.top + 4 && coords.top < sr.bottom - 4) {
      cursorOffset = coords.top - sr.top;
    }

    savedScrollTopRef.current = scrollTop;
    savedTopVisiblePosRef.current = topPos;
    savedCursorOffsetRef.current = cursorOffset;
    if (width > 0) {
      lastVisibleWidthRef.current = width;
    }

    saveEditorSessionState(relativePath, workspacePathRef.current, {
      anchor: sel.anchor,
      head: sel.head,
      line: line.number,
      col: sel.head - line.from + 1,
      editorScrollTop: scrollTop,
      topVisiblePos: topPos,
      cursorViewportOffset: cursorOffset,
      editorViewportWidth: width > 0 ? width : undefined,
    });
  };

  /**
   * Reliably scrolls CodeMirror to `pos` across arbitrary viewport distances and wrapped lines,
   * avoiding CodeMirror 6's unmeasured BlockGap scrollIntoView stall on long jumps.
   */
  const scrollToPosReliably = (
    view: EditorView,
    pos: number,
    options: {
      y?: 'center' | 'start';
      yOffset?: number | null;
      select?: boolean;
      focus?: boolean;
      onSettled?: () => void;
    } = {}
  ) => {
    jumpCancelRef.current?.();

    const y = options.y || 'center';
    const safePos = Math.max(0, Math.min(pos, view.state.doc.length));
    const scroller = view.scrollDOM;
    const viewH = scroller.clientHeight || 500;
    const estBlock = view.lineBlockAt(safePos);
    const estTop = computeEditorTargetScrollTop(estBlock.top, estBlock.height, viewH, {
      y,
      yOffset: options.yOffset,
    });

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    const cancel = () => {
      cancelled = true;
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      isRestoringScrollRef.current = false;
    };
    jumpCancelRef.current = cancel;

    isRestoringScrollRef.current = true;
    scroller.scrollTop = estTop;

    view.dispatch({
      effects: EditorView.scrollIntoView(safePos, { y }),
      ...(options.select ? { selection: { anchor: safePos } } : {}),
    });

    if (
      options.focus &&
      isVisibleRef.current &&
      !inFileSearchRef.current?.isOpen &&
      !document.activeElement?.closest('.find-replace-bar')
    ) {
      view.focus();
    }

    // Immediately record the target anchor so a rapid Split -> Preview switch before rAF2
    // does not fall back to a stale pre-jump scrollTop/cursor offset.
    if (isVisibleRef.current && scroller.clientHeight > 0) {
      captureEditorAnchors(view, true);
    }

    // Wait two frames so CodeMirror measures actual wrapped heights around `safePos` before final adjustment
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (
          cancelled ||
          viewRef.current !== view ||
          !isVisibleRef.current ||
          !view.scrollDOM ||
          view.scrollDOM.clientHeight <= 0
        ) {
          isRestoringScrollRef.current = false;
          return;
        }
        const actualBlock = view.lineBlockAt(safePos);
        const h = view.scrollDOM.clientHeight;
        const targetTop = computeEditorTargetScrollTop(actualBlock.top, actualBlock.height, h, {
          y,
          yOffset: options.yOffset,
        });
        if (Math.abs(view.scrollDOM.scrollTop - targetTop) > 2) {
          view.scrollDOM.scrollTop = targetTop;
        }
        if (options.yOffset == null) {
          view.dispatch({ effects: EditorView.scrollIntoView(safePos, { y }) });
        }
        if (
          options.focus &&
          options.select &&
          isVisibleRef.current &&
          !inFileSearchRef.current?.isOpen &&
          !document.activeElement?.closest('.find-replace-bar')
        ) {
          view.focus();
        }
        isRestoringScrollRef.current = false;
        captureEditorAnchors(view);
        options.onSettled?.();
      });
    });
  };

  const computeAndPublishMatchInfo = (view: EditorView, searchState: InFileSearchState | undefined) => {
    if (!isActiveTabRef.current) return { matches: [] as InFileMatch[], invalidRegex: false };
    if (!searchState || !searchState.isOpen || !searchState.query) {
      onInFileSearchMatchInfoRef.current?.({ total: 0, currentIndex: -1, invalidRegex: false });
      return { matches: [] as InFileMatch[], invalidRegex: false };
    }
    const docText = view.state.doc.toString();
    const { matches, invalidRegex } = findDocumentMatches(docText, searchState.query, {
      caseSensitive: searchState.caseSensitive,
      wholeWord: searchState.wholeWord,
      isRegex: searchState.isRegex,
    });
    const sel = view.state.selection.main;
    const currentIndex = findMatchIndexBySelection(matches, sel.from, sel.to);
    onInFileSearchMatchInfoRef.current?.({
      total: matches.length,
      currentIndex,
      invalidRegex,
    });
    return { matches, invalidRegex };
  };

  // CodeMirror Compartments for dynamic reconfiguration of theme, line numbers, word wrap
  const themeCompartment = useRef(new Compartment());
  const lineNumbersCompartment = useRef(new Compartment());
  const wordWrapCompartment = useRef(new Compartment());

  // Custom Dark / Light CodeMirror Theme
  const getThemeExtension = (currentTheme: Theme, fontSize: number) => {
    const isDark = currentTheme === 'dark';
    return EditorView.theme({
      '&': {
        height: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: isDark ? 'var(--bg-editor)' : 'var(--bg-primary)',
        color: isDark ? 'var(--text-primary)' : '#1e293b',
      },
      '.cm-scroller': {
        fontFamily: 'var(--font-mono)',
        lineHeight: '1.6',
      },
      '.cm-content': {
        caretColor: 'var(--accent)',
        padding: '12px 16px',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? 'var(--bg-editor)' : 'var(--bg-secondary)',
        color: 'var(--text-tertiary)',
        borderRight: '1px solid var(--border-primary)',
        paddingLeft: '4px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isDark ? 'var(--bg-hover)' : 'rgba(99, 102, 241, 0.08)',
        color: 'var(--text-accent)',
      },
      '.cm-activeLine': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.04)' : 'rgba(99, 102, 241, 0.03)',
      },
      '&.cm-focused .cm-cursor': {
        borderLeftColor: 'var(--accent)',
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: isDark ? 'rgba(99, 102, 241, 0.25) !important' : 'rgba(99, 102, 241, 0.2) !important',
      },
      '.cm-searchMatch': {
        backgroundColor: isDark ? 'rgba(234, 179, 8, 0.28)' : 'rgba(234, 179, 8, 0.34)',
        borderRadius: '2px',
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: isDark ? 'rgba(249, 115, 22, 0.5)' : 'rgba(249, 115, 22, 0.42)',
        outline: isDark ? '1.5px solid #fb923c' : '1.5px solid #ea580c',
        borderRadius: '2px',
      },
    });
  };

  // Convert File to Base64
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Strip data:image/...;base64,
        const base64 = result.split(',')[1] || result;
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const saveAndInsertImage = async (
      view: EditorView,
      dataUri: string,
      naturalWidth: number | null,
      toastKey: 'editor.svgConverted' | 'editor.svgSaved' | 'editor.imageSaved'
    ) => {
      // Read image settings directly from settingsRef to avoid stale closures
      const currentImageDir = settingsRef.current.imageDir;
      const currentNamingBaseDir = settingsRef.current.imageNamingBaseDir;
      const currentReferenceType = settingsRef.current.imageReferenceType || 'relative';

      const res = await saveImage(relativePath, dataUri, {
        imageDir: currentImageDir,
        namingBaseDir: currentNamingBaseDir,
        referenceType: currentReferenceType,
      });

      if (naturalWidth) {
        cacheImageWidth(res.relativePath, naturalWidth);
      }

      // Insert HTML <img> tag: if referenceType is 'absolute', use full path, otherwise use docRelativePath
      const refSrc =
        currentReferenceType === 'absolute'
          ? res.path.replace(/\\/g, '/')
          : (res.docRelativePath || res.relativePath);

      const currentView = viewRef.current || view;
      const selection = currentView.state.selection.main;
      const refText = buildImageHtmlTag(refSrc, '', '', naturalWidth);

      currentView.dispatch({
        changes: {
          from: selection.from,
          to: selection.to,
          insert: refText,
        },
        selection: { anchor: selection.from + refText.length },
      });

      onToastRef.current?.(tRef.current(toastKey, { filename: res.filename }), 'success');

      // Notify parent to refresh the workspace file tree and auto-expand the image folder
      onImagePastedRef.current?.(res.relativePath);
    };

    // Paste handler for automatic image management
    const pasteHandler = EditorView.domEventHandlers({
      paste: (event, view) => {
        const clipboardData = event.clipboardData;
        if (!clipboardData) return false;

        // 1. Check if clipboard contains an SVG image (inline <svg>, HTML <img src="...svg">, or SVG file)
        if (hasSvgInClipboard(clipboardData)) {
          const svgMode = settingsRef.current.svgPasteMode || 'png';

          // Mode 3 ('text'): Keep raw SVG XML (native paste for text/plain, fetch/extract XML otherwise)
          if (svgMode === 'text') {
            const plainText = clipboardData.getData('text/plain');
            if (plainText && isRawSvgString(plainText)) {
              return false;
            }

            event.preventDefault();
            onToastRef.current?.(tRef.current('editor.svgDownloading'), 'info');

            extractSvgFromClipboard(clipboardData)
              .then((svgXml) => {
                if (!svgXml) {
                  onToastRef.current?.(tRef.current('editor.svgExtractError'), 'error');
                  return;
                }
                const currentView = viewRef.current || view;
                const selection = currentView.state.selection.main;
                currentView.dispatch({
                  changes: {
                    from: selection.from,
                    to: selection.to,
                    insert: svgXml,
                  },
                  selection: { anchor: selection.from + svgXml.length },
                  userEvent: 'input.paste',
                });
                onToastRef.current?.(tRef.current('editor.svgTextPasted'), 'success');
              })
              .catch((err: any) => {
                console.error('SVG text paste error:', err);
                onToastRef.current?.(
                  tRef.current('editor.svgError', { error: err?.message || err }),
                  'error'
                );
              });
            return true;
          }

          event.preventDefault();

          // Provide immediate user feedback so editor does not appear frozen while fetching
          onToastRef.current?.(tRef.current('editor.svgDownloading'), 'info');

          extractSvgFromClipboard(clipboardData).then(async (svgXml) => {
            if (!svgXml) {
              onToastRef.current?.(tRef.current('editor.svgExtractError'), 'error');
              return;
            }

            try {
              if (svgMode === 'svg') {
                const { dataUri, displayWidth } = prepareSvgFilePayload(svgXml);
                await saveAndInsertImage(view, dataUri, displayWidth, 'editor.svgSaved');
              } else {
                const { base64, naturalWidth } = await convertSvgXmlToPngBase64(svgXml);
                await saveAndInsertImage(view, base64, naturalWidth, 'editor.svgConverted');
              }
            } catch (err: any) {
              console.error('SVG paste convert error:', err);
              onToastRef.current?.(tRef.current('editor.svgError', { error: err?.message || err }), 'error');
            }
          });
          return true;
        }

        // 2. Normal bitmap image paste
        const items = clipboardData.items;
        if (items) {
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.type.startsWith('image/')) {
              const file = item.getAsFile();
              if (!file) continue;

              event.preventDefault();
              const blobUrl = URL.createObjectURL(file);
              getImageNaturalWidth(blobUrl).then(async (naturalWidth) => {
                URL.revokeObjectURL(blobUrl);
                try {
                  const base64 = await fileToBase64(file);
                  await saveAndInsertImage(view, base64, naturalWidth, 'editor.imageSaved');
                } catch (err: any) {
                  console.error('Save image error:', err);
                  onToastRef.current?.(tRef.current('editor.imageError', { error: err?.message || err }), 'error');
                }
              });
              return true;
            }
          }
        }

        // 3. Check for rich text or table paste (HTML tables, bold, italic, code, quotes, headings, links, lists)
        const parsed = tryParseClipboardRichText(clipboardData);
        if (parsed) {
          event.preventDefault();
          const selection = view.state.selection.main;
          view.dispatch({
            changes: {
              from: selection.from,
              to: selection.to,
              insert: parsed.markdown,
            },
            selection: { anchor: selection.from + parsed.markdown.length },
            userEvent: 'input.paste',
          });
          const toastMsg = parsed.isTable
            ? tRef.current('editor.tablePasted')
            : tRef.current('editor.richTextPasted');
          onToastRef.current?.(toastMsg, 'success');
          return true;
        }

        return false;
      },
    });

    // Auto-transform ![<text>](<image>) right before cursor when typing ')' into <img src="<image>" title="" alt="<text>" width="n"/>
    const tryTransformMarkdownImage = (view: EditorView, from: number, to: number): boolean => {
      const line = view.state.doc.lineAt(from);
      const textBefore = line.text.slice(0, from - line.from);
      const match = textBefore.match(/!\[([^\]]*)\]\(([^)]*)$/);
      if (!match) return false;

      const fullMatch = match[0];
      const altText = match[1];
      const rawSrc = match[2].trim().replace(/^<|>$/g, '');
      if (!rawSrc) return false;

      const matchStart = from - fullMatch.length;
      const cachedWidth = getCachedImageWidth(rawSrc);

      const tag = buildImageHtmlTag(rawSrc, altText, '', cachedWidth);

      view.dispatch({
        changes: {
          from: matchStart,
          to: to,
          insert: tag,
        },
        selection: { anchor: matchStart + tag.length },
      });

      // If width was not cached yet, asynchronously detect and inject width="n"
      if (!cachedWidth) {
        detectImageWidth(rawSrc, relativePath, workspacePathRef.current).then((detectedWidth) => {
          if (detectedWidth && viewRef.current) {
            const currentView = viewRef.current;
            const docText = currentView.state.doc.toString();
            const tagWithoutWidth = buildImageHtmlTag(rawSrc, altText, '', null);
            const tagWithWidth = buildImageHtmlTag(rawSrc, altText, '', detectedWidth);
            const idx = docText.indexOf(tagWithoutWidth);
            if (idx !== -1) {
              currentView.dispatch({
                changes: {
                  from: idx,
                  to: idx + tagWithoutWidth.length,
                  insert: tagWithWidth,
                },
              });
            }
          }
        });
      }

      return true;
    };

    const imageTransformHandler = EditorView.inputHandler.of((view, from, to, text) => {
      if (text === ')') {
        return tryTransformMarkdownImage(view, from, to);
      }
      return false;
    });

    const savedSession = getFileSessionState(relativePath, workspacePath);
    const initialSelection = savedSession
      ? clampSelectionToDoc(content.length, savedSession.anchor, savedSession.head)
      : { anchor: 0, head: 0 };

    const startState = EditorState.create({
      doc: content,
      selection: initialSelection,
      extensions: [
        lineNumbersCompartment.current.of(settings.lineNumbers ? lineNumbers() : []),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        search(),
        markdown(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        themeCompartment.current.of(getThemeExtension(theme, settings.fontSize)),
        wordWrapCompartment.current.of(settings.wordWrap ? EditorView.lineWrapping : []),
        pasteHandler,
        imageTransformHandler,
        EditorView.domEventHandlers({
          keydown: (e, view) => {
            const currentSettings = settingsRef.current;
            const keybindings = currentSettings?.keybindings;

            // Save shortcut
            const saveShortcut = getKeybinding('saveFile', keybindings);
            if (matchKeybinding(e, saveShortcut)) {
              e.preventDefault();
              e.stopPropagation();
              onSaveRef.current();
              return true;
            }

            // Formatting shortcuts
            const formattingActions: KeybindingAction[] = [
              'formatBold',
              'formatItalic',
              'formatInlineCode',
              'formatCodeBlock',
              'formatStrikethrough',
              'formatLink',
              'formatHeading1',
              'formatHeading2',
              'formatHeading3',
              'formatQuote',
              'formatBulletList',
              'formatNumberedList',
              'formatTaskList',
            ];

            for (const action of formattingActions) {
              const shortcut = getKeybinding(action, keybindings);
              if (shortcut && (matchKeybinding(e, shortcut) || (action === 'formatItalic' && matchKeybinding(e, 'Ctrl+I')))) {
                e.preventDefault();
                e.stopPropagation();
                return executeFormattingCommand(view, action);
              }
            }

            return false;
          },
        }),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          {
            key: 'Tab',
            run: (view) => {
              // If there is an active selection (multi-line or range), indent selected lines
              if (view.state.selection.ranges.some((r) => !r.empty)) {
                return indentMore(view);
              }
              const pos = view.state.selection.main.head;
              const line = view.state.doc.lineAt(pos);
              const textBefore = line.text.slice(0, pos - line.from);
              // If cursor is at start of line or in leading whitespace, indent the line
              if (/^\s*$/.test(textBefore)) {
                return indentMore(view);
              }
              // Otherwise, insert 2 spaces at cursor position
              view.dispatch(
                view.state.update(view.state.replaceSelection('  '), {
                  scrollIntoView: true,
                  userEvent: 'input',
                })
              );
              return true;
            },
            shift: indentLess,
          },
          {
            key: ')',
            run: (view) => {
              const selection = view.state.selection.main;
              if (selection.empty) {
                return tryTransformMarkdownImage(view, selection.from, selection.to);
              }
              return false;
            },
          },
          {
            key: 'Mod-s',
            run: () => {
              onSaveRef.current();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const newDoc = update.state.doc.toString();
            contentRef.current = newDoc;
            onChangeRef.current(newDoc);
          }
          if (update.selectionSet || update.docChanged) {
            const sel = update.state.selection.main;
            const line = update.state.doc.lineAt(sel.head);
            const col = sel.head - line.from + 1;
            if (isActiveTabRef.current) {
              onCursorChangeRef.current?.(line.number, col);
            }
            if (!isRestoringScrollRef.current && isVisibleRef.current) {
              captureEditorAnchors(update.view);
            } else {
              saveEditorSessionState(relativePath, workspacePath, {
                anchor: sel.anchor,
                head: sel.head,
                line: line.number,
                col,
              });
            }
            if (isActiveTabRef.current && inFileSearchRef.current?.isOpen) {
              computeAndPublishMatchInfo(update.view, inFileSearchRef.current);
            }
          }
        }),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: containerRef.current,
    });

    viewRef.current = view;

    // Sync initial/restored cursor position immediately with StatusBar and Preview when active
    if (isActiveTabRef.current) {
      const restoredLine = startState.doc.lineAt(initialSelection.head);
      onCursorChangeRef.current?.(
        restoredLine.number,
        initialSelection.head - restoredLine.from + 1
      );
    }

    const restoredScroll = savedSession?.editorScrollTop || 0;
    const restoredTopPos = savedSession?.topVisiblePos || 0;
    savedScrollTopRef.current = restoredScroll;
    savedTopVisiblePosRef.current = restoredTopPos;
    savedCursorOffsetRef.current = savedSession?.cursorViewportOffset ?? null;
    savedSessionWidthRef.current = savedSession?.editorViewportWidth || 0;
    lastVisibleWidthRef.current = scrollerWidthInit(view);
    isInitialMountRestoreRef.current = Boolean(savedSession);

    function scrollerWidthInit(v: EditorView) {
      return isVisibleRef.current && v.scrollDOM.clientWidth > 0 ? v.scrollDOM.clientWidth : 0;
    }

    const scroller = view.scrollDOM;
    const handleScroll = () => {
      captureEditorAnchors(view);
    };
    scroller.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      jumpCancelRef.current?.();
      const sel = view.state.selection.main;
      const line = view.state.doc.lineAt(sel.head);
      const topPos = isVisibleRef.current
        ? view.lineBlockAtHeight(scroller.scrollTop).from
        : savedTopVisiblePosRef.current;
      const w = isVisibleRef.current && scroller.clientWidth > 0 ? scroller.clientWidth : lastVisibleWidthRef.current;
      saveEditorSessionState(relativePath, workspacePath, {
        anchor: sel.anchor,
        head: sel.head,
        line: line.number,
        col: sel.head - line.from + 1,
        editorScrollTop: isVisibleRef.current ? scroller.scrollTop : savedScrollTopRef.current,
        topVisiblePos: topPos,
        cursorViewportOffset: savedCursorOffsetRef.current,
        editorViewportWidth: w > 0 ? w : undefined,
      });
      scroller.removeEventListener('scroll', handleScroll);
      view.destroy();
      viewRef.current = null;
    };
  }, [relativePath, workspacePath]);

  // Preserve & restore scroll/cursor seamlessly across tab activation and view mode changes
  useEffect(() => {
    const view = viewRef.current;
    const wasVisible = wasVisibleRef.current;
    wasVisibleRef.current = isVisible;

    if (!view) return;

    if (!isVisible) {
      jumpCancelRef.current?.();
      if (view.hasFocus) {
        view.contentDOM.blur();
      }
      return;
    }

    // Always sync StatusBar / Preview line immediately when this tab becomes active
    if (isActiveTab) {
      const sel = view.state.selection.main;
      const line = view.state.doc.lineAt(sel.head);
      onCursorChangeRef.current?.(line.number, sel.head - line.from + 1);
    }

    const isFreshSessionRestore = isInitialMountRestoreRef.current;
    isInitialMountRestoreRef.current = false;

    const shouldFocus =
      !wasVisible &&
      !inFileSearchRef.current?.isOpen &&
      !document.activeElement?.closest('.find-replace-bar');

    // Execute any TOC/line jump that occurred while Editor was hidden (e.g. in Preview mode)
    if (pendingTargetLineRef.current !== null) {
      const pendingLine = pendingTargetLineRef.current;
      pendingTargetLineRef.current = null;
      const validLine = Math.min(Math.max(1, pendingLine), view.state.doc.lines);
      const line = view.state.doc.line(validLine);
      scrollToPosReliably(view, line.from, { y: 'center', select: true, focus: shouldFocus });
      return;
    }

    const currentWidth = view.scrollDOM.clientWidth;
    const prevWidth = lastVisibleWidthRef.current || (isFreshSessionRestore ? savedSessionWidthRef.current : 0);
    const widthChanged =
      currentWidth > 0 && prevWidth > 0 && Math.abs(currentWidth - prevWidth) > 8;

    const targetScroll = savedScrollTopRef.current;
    const targetTopPos = savedTopVisiblePosRef.current;
    const needsScrollRestore =
      isFreshSessionRestore ||
      widthChanged ||
      Math.abs(view.scrollDOM.scrollTop - targetScroll) > 2;

    if (!needsScrollRestore) {
      if (currentWidth > 0) {
        lastVisibleWidthRef.current = currentWidth;
      }
      if (shouldFocus) {
        view.focus();
      }
      return;
    }

    if (widthChanged) {
      lastVisibleWidthRef.current = currentWidth;
      if (savedCursorOffsetRef.current !== null) {
        scrollToPosReliably(view, view.state.selection.main.head, {
          yOffset: savedCursorOffsetRef.current,
          select: false,
          focus: shouldFocus,
        });
      } else {
        scrollToPosReliably(view, targetTopPos, {
          y: 'start',
          select: false,
          focus: shouldFocus,
        });
      }
      return;
    }

    if (targetScroll <= 0 && targetTopPos <= 0) {
      if (view.scrollDOM.scrollTop !== 0) {
        view.scrollDOM.scrollTop = 0;
      }
      if (currentWidth > 0) {
        lastVisibleWidthRef.current = currentWidth;
      }
      if (shouldFocus) {
        view.focus();
      }
      return;
    }

    jumpCancelRef.current?.();

    let cancelled = false;
    isRestoringScrollRef.current = true;

    const rafId = requestAnimationFrame(() => {
      if (cancelled || viewRef.current !== view || !view.scrollDOM || view.scrollDOM.clientHeight <= 0) {
        isRestoringScrollRef.current = false;
        return;
      }
      view.scrollDOM.scrollTop = targetScroll;
      if (view.scrollDOM.clientWidth > 0) {
        lastVisibleWidthRef.current = view.scrollDOM.clientWidth;
      }
      if (shouldFocus) {
        view.focus();
      }
      isRestoringScrollRef.current = false;
    });

    const cancelRestore = () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      isRestoringScrollRef.current = false;
    };
    jumpCancelRef.current = cancelRestore;

    return cancelRestore;
  }, [isVisible, isActiveTab, viewMode, relativePath, workspacePath]);

  // Dynamically reconfigure theme and font size without recreating EditorView
  useEffect(() => {
    if (viewRef.current) {
      viewRef.current.dispatch({
        effects: themeCompartment.current.reconfigure(getThemeExtension(theme, settings.fontSize)),
      });
    }
  }, [theme, settings.fontSize]);

  // Dynamically reconfigure line numbers and word wrap
  useEffect(() => {
    if (viewRef.current) {
      viewRef.current.dispatch({
        effects: [
          lineNumbersCompartment.current.reconfigure(settings.lineNumbers ? lineNumbers() : []),
          wordWrapCompartment.current.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
        ],
      });
    }
  }, [settings.lineNumbers, settings.wordWrap]);

  // Sync external content update if doc changed from outside (e.g. image consolidation), preserving cursor
  useEffect(() => {
    const view = viewRef.current;
    if (view && content !== view.state.doc.toString()) {
      const prevSel = view.state.selection.main;
      const nextSel = clampSelectionToDoc(content.length, prevSel.anchor, prevSel.head);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: content },
        selection: nextSel,
      });
    }
  }, [content]);

  // Jump to target line if provided (e.g. from search navigation or TOC)
  useEffect(() => {
    if (targetLine && targetLine > 0 && viewRef.current) {
      const view = viewRef.current;
      const searchActive = Boolean(
        inFileSearchRef.current?.isOpen &&
          inFileSearchRef.current?.fromWorkspaceHandoff &&
          inFileSearchRef.current?.query
      );

      // When handing off from Workspace Search to In-File Search, let match selection own cursor placement
      if (searchActive) {
        return;
      }

      const totalLines = view.state.doc.lines;
      const validLine = Math.min(Math.max(1, targetLine), totalLines);
      const line = view.state.doc.line(validLine);

      if (!isVisibleRef.current) {
        // Editor is hidden (e.g. Preview mode): move selection cleanly and defer scroll until Editor becomes visible
        pendingTargetLineRef.current = validLine;
        view.dispatch({ selection: { anchor: line.from } });
        savedTopVisiblePosRef.current = line.from;
        savedCursorOffsetRef.current = null;
        saveEditorSessionState(relativePath, workspacePath, {
          anchor: line.from,
          head: line.from,
          line: validLine,
          col: 1,
          topVisiblePos: line.from,
          cursorViewportOffset: null,
        });
        return;
      }

      pendingTargetLineRef.current = null;
      scrollToPosReliably(view, line.from, {
        y: 'center',
        select: true,
        focus: true,
      });
    }
  }, [targetLine, targetLineKey, relativePath, workspacePath]);

  // Synchronize Custom In-File Search state into CodeMirror without opening CM's default panel
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !isActiveTab) return;

    const searchState = inFileSearch;
    if (!searchState || !searchState.isOpen || !searchState.query) {
      prevSearchCriteriaKeyRef.current = '';
      view.dispatch({
        effects: setSearchQuery.of(new SearchQuery({ search: '', literal: true })),
      });
      computeAndPublishMatchInfo(view, searchState);
      return;
    }

    const { matches, invalidRegex } = findDocumentMatches(
      view.state.doc.toString(),
      searchState.query,
      {
        caseSensitive: searchState.caseSensitive,
        wholeWord: searchState.wholeWord,
        isRegex: searchState.isRegex,
      }
    );

    const cmQuery = invalidRegex
      ? new SearchQuery({ search: '', literal: true })
      : new SearchQuery({
          search: searchState.query,
          replace: searchState.replaceText,
          caseSensitive: searchState.caseSensitive,
          wholeWord: searchState.wholeWord,
          regexp: searchState.isRegex,
          literal: true,
        });

    const criteriaKey = [
      searchState.isOpen,
      searchState.query,
      searchState.caseSensitive,
      searchState.wholeWord,
      searchState.isRegex,
      searchState.requestKey,
      relativePath,
      workspacePath || '',
    ].join('::');

    const criteriaChanged = prevSearchCriteriaKeyRef.current !== criteriaKey;
    prevSearchCriteriaKeyRef.current = criteriaKey;

    if (criteriaChanged && matches.length > 0) {
      let targetIdx = 0;
      if (searchState.fromWorkspaceHandoff && searchState.anchorLine) {
        targetIdx = selectAnchorMatchIndex(
          matches,
          searchState.anchorLine,
          searchState.anchorColumn
        );
      } else {
        const curFrom = view.state.selection.main.from;
        const nextIdx = matches.findIndex((m) => m.from >= curFrom);
        targetIdx = nextIdx >= 0 ? nextIdx : 0;
      }

      const targetMatch = matches[targetIdx];
      view.dispatch({
        effects: setSearchQuery.of(cmQuery),
        selection: { anchor: targetMatch.from, head: targetMatch.to },
      });
      if (isVisibleRef.current) {
        scrollToPosReliably(view, targetMatch.from, { y: 'center', select: false, focus: false });
      }

      onInFileSearchMatchInfoRef.current?.({
        total: matches.length,
        currentIndex: targetIdx,
        invalidRegex,
      });
    } else {
      view.dispatch({
        effects: setSearchQuery.of(cmQuery),
      });
      if (criteriaChanged && searchState.fromWorkspaceHandoff && searchState.anchorLine) {
        // Fallback: jump to anchorLine even if no regex match matched raw line
        const validLine = Math.min(Math.max(1, searchState.anchorLine), view.state.doc.lines);
        const line = view.state.doc.line(validLine);
        if (isVisibleRef.current) {
          scrollToPosReliably(view, line.from, { y: 'center', select: true, focus: false });
        } else {
          pendingTargetLineRef.current = validLine;
          view.dispatch({ selection: { anchor: line.from } });
        }
      }
      computeAndPublishMatchInfo(view, searchState);
    }
  }, [
    isActiveTab,
    viewMode,
    relativePath,
    workspacePath,
    inFileSearch?.isOpen,
    inFileSearch?.query,
    inFileSearch?.replaceText,
    inFileSearch?.caseSensitive,
    inFileSearch?.wholeWord,
    inFileSearch?.isRegex,
    inFileSearch?.requestKey,
    inFileSearch?.fromWorkspaceHandoff,
    inFileSearch?.anchorLine,
    inFileSearch?.anchorColumn,
  ]);

  // Register search/replace navigation commands for the active tab
  useEffect(() => {
    const view = viewRef.current;
    if (!isActiveTab || !view) return;

    const actions: EditorSearchActions = {
      findNext: () => {
        if (viewRef.current !== view) return;
        findNext(view);
        const sel = view.state.selection.main;
        if (isVisibleRef.current) {
          scrollToPosReliably(view, sel.from, { y: 'center', select: false, focus: false });
        }
        computeAndPublishMatchInfo(view, inFileSearchRef.current);
      },
      findPrevious: () => {
        if (viewRef.current !== view) return;
        findPrevious(view);
        const sel = view.state.selection.main;
        if (isVisibleRef.current) {
          scrollToPosReliably(view, sel.from, { y: 'center', select: false, focus: false });
        }
        computeAndPublishMatchInfo(view, inFileSearchRef.current);
      },
      replaceNext: () => {
        if (viewRef.current !== view) return;
        replaceNext(view);
        const sel = view.state.selection.main;
        if (isVisibleRef.current) {
          scrollToPosReliably(view, sel.from, { y: 'center', select: false, focus: false });
        }
        computeAndPublishMatchInfo(view, inFileSearchRef.current);
      },
      replaceAll: () => {
        if (viewRef.current !== view) return;
        replaceAll(view);
        computeAndPublishMatchInfo(view, inFileSearchRef.current);
      },
      getSelectedSingleLineText: () => {
        if (viewRef.current !== view) return '';
        const sel = view.state.selection.main;
        if (sel.empty || sel.to - sel.from > 200) return '';
        const selected = view.state.doc.sliceString(sel.from, sel.to);
        return selected.includes('\n') ? '' : selected;
      },
      focus: () => {
        if (viewRef.current === view && isVisibleRef.current) {
          view.focus();
        }
      },
    };

    onRegisterSearchActionsRef.current?.(actions);
    return () => {
      onRegisterSearchActionsRef.current?.(null);
    };
  }, [isActiveTab, relativePath, workspacePath]);

  return (
    <div
      className={`editor-pane ${isActiveTab ? 'tab-active' : 'tab-hidden'}`}
      aria-hidden={!isVisible}
      ref={containerRef}
    />
  );
};
