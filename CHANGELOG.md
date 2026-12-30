# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0] - 2026-12-30

### Fixed & Added
- **Fixed `Tainted canvases may not be exported` Error on `<foreignObject>` SVGs (`src/utils/svgPaste.ts`)**:
  - Replaced `URL.createObjectURL(blob)` with UTF-8 safe `data:image/svg+xml;base64,...` Data URIs (`encodeSvgDataUri`, `TextEncoder`/`TextDecoder`) when rasterizing SVGs to PNG, resolving Chromium/WebView2 canvas tainting on modern HTML-in-SVG diagrams (`<foreignObject>`, emojis, CSS Grid/Flexbox).
  - Added `sanitizeSvgForRasterization()` to strip external `<link href="http...">` stylesheet references ignored inside SVG `<img>` isolation while preserving HiDPI `viewBox` upscaling, and snapshotted synchronous clipboard fields upfront in `extractSvgFromClipboard()`.
- **Configurable 3-Mode SVG Paste Handling in Settings (`src/types/index.ts`, `src/components/Settings/SettingsModal.tsx`, `src/components/Editor/Editor.tsx`, `src-tauri/src/image.rs`, `src/i18n/*`, `src/App.tsx`)**:
  - Added **SVG Paste Handling (`svgPasteMode`: `'png' | 'svg' | 'text'`)** under **Settings > Image Handling** (persisted across restarts and applied immediately with bilingual VI/EN localization):
    1. **Convert to `.png` (Default)**: High-DPI rasterized PNG saved via standard naming rules.
    2. **Save `.svg` file & insert link**: Added `image/svg+xml` MIME decoding support in Rust (`decode_image_data` in `src-tauri/src/image.rs`) and `prepareSvgFilePayload()` so SVGs save cleanly with `.svg` extensions, auto-numbered filenames, and image reference links.
    3. **Keep raw `<svg>` text (No conversion)**: Pastes raw `<svg>...</svg>` XML verbatim when present in plain text, and fetches/extracts raw `<svg>` XML verbatim when copying SVG images from web pages.
- **Automated Tests (`test/svgPaste.test.ts`, `src-tauri/src/image.rs`)**:
  - Added unit tests for UTF-8 SVG Data URI round-tripping with emojis, `<foreignObject>` HiDPI sanitization, `.svg` asset payload/disk saving + reading, and synchronous clipboard snapshotting.

## [0.4.1] - 2026-12-30

### Fixed & Improved
- **Restored Clean PDF Export Modal (`src/components/Export/ExportPdfModal.tsx`, `src/i18n/*`)**:
  - Removed the extra PDF file name input field inside the modal, restoring the clean header/footer/guide layout.
- **Native Windows Save Dialog Pre-Fill & Exact PDF Title (`src-tauri/src/export.rs`, `src-tauri/src/lib.rs`, `src/services/ipc.ts`, `src/utils/exportPdf.ts`, `src/App.tsx`)**:
  - Opening Export PDF on Tauri desktop now opens the native Windows Save File dialog pre-populated with `<First line / Heading 1>.pdf` in the active Markdown document's folder (`resolveDefaultPdfDirectory`), then renders directly via a hidden WebView2 `PrintToPdf` window (`print_html_to_pdf`) without a second browser print prompt.
  - Sets the PDF document `<title>` metadata from the saved file name without `.pdf` (`extractPdfTitleFromPath`), so PDF viewers display the exported filename stem instead of `"BookMD - Technical Markdown Workspace"`.
- **Restored Inline Code Pill & Removed Left Purple Stripe on Fenced Codeblocks (`src/utils/exportPdf.ts`, `src/styles/index.css`, `src-tauri/src/export.rs`)**:
  - Restored inline `` `code` `` pill styling (`#4338ca` text on `#f1f5f9` background, `1px solid #e2e8f0` border, `2px 5px` padding, `4px` radius).
  - Removed the `3pt solid #4f46e5` left accent border on fenced `<pre>` codeblocks while retaining crisp `#0f172a` text on `#f8fafc` surface and `1px solid #cbd5e1` uniform border.
- **Automated Tests (`test/exportPdf.test.ts`, `src-tauri/src/export.rs`)**:
  - Added tests for `extractPdfTitleFromPath`, `resolveDefaultPdfDirectory`, restored inline code / borderless-stripe `<pre>` print styles, `TempHtmlGuard` RAII cleanup, `file_path_to_url`, and `clamp_print_margin_in`.

## [0.4.0] - 2026-12-30

### Improved & Added
- **Crisp, Publication-Grade PDF Codeblocks (`src/utils/exportPdf.ts`, `src/styles/index.css`, `src-tauri/src/export.rs`)**:
  - Replaced dark `#0f172a` code block backgrounds paired with near-white `#f8fafc` text (which appeared faint or invisible in Chromium/WebView2 when "Background graphics" was unchecked) with a high-contrast light `#f8fafc` surface, razor-sharp `#0f172a` ink, `0.75pt solid #cbd5e1` border, `3pt solid #4f46e5` left accent border, `tab-size: 4`, disabled ligatures (`font-variant-ligatures: none`), and `-webkit-print-color-adjust: exact` / `print-color-adjust: exact`.
  - Replaced `word-break: break-all` with `word-break: normal; overflow-wrap: anywhere` so normal identifiers and commands wrap cleanly at token boundaries instead of splitting mid-word, and sharpened inline `<code>`, blockquotes, and tables for A4 print clarity.
- **PDF Document Title Metadata Matches Exported File Name (`src/utils/exportPdf.ts`, `src/App.tsx`)**:
  - Updated `printHtmlViaIframe()` to temporarily synchronize parent `document.title` (and `<title>` in the print iframe) to the sanitized exported PDF file name until `afterprint`, ensuring PDF viewers display the exported file name rather than `"BookMD - Technical Markdown Workspace"`.
- **Editable Default PDF File Name from First Line / Heading 1 (`src/components/Export/ExportPdfModal.tsx`, `src/utils/exportPdf.ts`, `src/i18n/*`)**:
  - Added `extractDefaultPdfTitle()` and `sanitizePdfFileName()` to derive the default PDF filename from the first meaningful Markdown line (stripping `# ` headings, optional YAML frontmatter, and inline Markdown markers, falling back to the `.md` basename).
  - Added an editable PDF file name input inside `ExportPdfModal` whose text is automatically focused and selected (`select()`) on open so users can immediately overwrite or press Enter to export, with bilingual VI/EN localization.
- **Automated Tests (`test/exportPdf.test.ts`)**:
  - Added unit tests covering crisp codeblock print CSS rules, `extractDefaultPdfTitle` / `sanitizePdfFileName`, and `document.title` swap/restore across `printHtmlViaIframe`.

## [0.3.3] - 2026-12-15

### Fixed
- **Root Cause Fix for Intermittent Top-of-File Focus Jumps in `Split -> Preview` & `Preview -> Split` (`src/utils/scrollAnchor.ts`, `src/components/Preview/Preview.tsx`, `src/App.tsx`)**:
  - **Fenced Code Block `<pre><code>` Anchor Bug (`getSourceLineRange`, `Preview.tsx` `fence`)**: `markdown-it` attaches `data-source-line` to `<code>` rather than `<pre>` on fenced code blocks; `buildAnchorForElement(<pre>)` previously fell back to `'1'`, causing Preview to jump to line 1 (`scrollTop = 0`) whenever switching `Split -> Preview` with the cursor inside a fenced code block (and remain stuck at line 1 when switching back to `Split`). Added `getSourceLineRange()` descendant/ancestor lookup, eliminated the silent `|| '1'` fallback, and stamped `data-source-line` / `data-source-end-line` directly onto fenced `<pre>` tags.
  - **Container Gap Refinement & Tall Multi-Line Block Interpolation (`findPreviewElementForLine`, `computeCenteredPreviewElementScrollTop`)**: Blank lines inside long `<ul>`/`<ol>`/`<blockquote>`/`<table>` containers now refine to the nearest preceding child `[data-source-line]` block instead of jumping to the container's starting line, collapsed `0x0` hidden blocks are ignored instead of scrolling to `0`, and tall blocks taller than the viewport interpolate `scrollTop` linearly by `activeLine`.
  - **Mode-Switch Navigation Races & Stale Session Protection (`Preview.tsx`, `App.tsx`)**: Tracked unsettled cursor sync / smooth-scroll timers (`pendingCursorSyncRef`, `smoothAnchorTimerRef`), committed `savedAnchorRef` synchronously right after pre-paint restoration, guarded explicit tab jumps against `scrollTop = 0` overwrite on `innerHTML` replacement, handled stale `{ line: 1 }` anchors when switching `Editor -> Preview`, and aligned `<Preview workspacePath>` with `activeTab.workspacePath ?? workspace?.path`.
- **Automated Tests (`test/scrollAnchor.test.ts`)**:
  - Added tests for `<pre><code data-source-line>` lookup without line-1 fallback, blank-line refinement inside long lists, `0x0` collapsed `<details>` exclusion, and tall multi-line block linear scroll interpolation.

## [0.3.2] - 2026-12-13

### Fixed
- **DOMObserver-Safe Editor Cursor Focus & Middle/Top TOC Jumps (`src/components/Editor/Editor.tsx`)**:
  - Replaced direct `view.contentDOM.focus({ preventScroll: true })` calls with CodeMirror's `view.focus()`, which invokes `focusPreventScroll` and `docView.updateSelection()` inside `observer.ignore()`. Previously, clicking an Outline/TOC heading blurred `contentDOM` and triggered Chromium `DOMObserver.onSelectionChange` on refocus, snapping the caret and `.cm-activeLine` back to stale DOM selection near the bottom/middle of long documents (`L1` / mid-document jumps) and leaving Preview stuck on the old line.
  - Added immediate visible anchor capture inside `scrollToPosReliably()` (`captureEditorAnchors(view, true)`), cancelled in-flight rAF scroll restores when Editor becomes hidden, and re-verified `view.focus()` after `raf2` line-height stabilization.
- **Synchronous Pre-Paint `Split <-> Preview` Anchoring & Instant Long-Range Preview Jumps (`src/components/Preview/Preview.tsx`)**:
  - Switched visibility/reflow restoration from `useEffect` to `useLayoutEffect` with immediate pre-paint scroll application in `restorePreviewScrollReliably()`, eliminating visible frame flashes and native `overflow-anchor` drift during `Split <-> Preview` width reflows.
  - Removed `!isRestoringScrollRef.current` suppression from cursor/TOC focus tracking (`lineOrNavChanged`), cancelled stale restore timers before jumping, and used instant scroll + immediate anchor capture for distant TOC/Search jumps (`> 1.5x` viewport height) instead of reading mid-animation `smooth` offsets.
- **Regression Tests (`test/scrollAnchor.test.ts`)**:
  - Added CodeMirror `EditorView` integration test verifying cursor selection stays pinned to line 1 and middle lines when focusing via `view.focus()` after external blur.

## [0.3.1] - 2026-12-13

### Fixed
- **Reliable TOC & Cross-File Line Jumps (`#1` / Line 1 & Long-Distance Scroll, `src/components/Editor/Editor.tsx`, `src/components/Preview/Preview.tsx`, `src/App.tsx`)**:
  - Fixed a bug in both **Editor** and **Split** modes where clicking the `#1` (`L1`) heading in Outline/TOC (or jumping across unmeasured wrapped `BlockGap` sections) moved the cursor and Preview to line 1 while leaving CodeMirror's editor viewport stuck down at the previous scroll offset.
  - Added two-stage `scrollToPosReliably()` synchronization that sets an estimated `scrollTop` before dispatching `EditorView.scrollIntoView`, focuses with `{ preventScroll: true }`, cancels overlapping restores via `jumpCancelRef`, and re-aligns `scrollTop` after two animation frames once CodeMirror measures real wrapped line heights.
  - Added `pendingTargetLineRef` so TOC/line jumps performed while in **Preview** mode also center CodeMirror immediately when switching to **Split** or **Editor**, and passed `activeLineKey` to `Preview` so clicking the same TOC heading repeatedly after scrolling away always re-centers cleanly.
- **Zero-Jump `Split <-> Preview` & `Editor <-> Split` Focus/Scroll Anchoring (`src/utils/scrollAnchor.ts`, `src/components/Preview/Preview.tsx`, `src/components/Editor/Editor.tsx`, `src/utils/editorSession.ts`)**:
  - Eliminated the large vertical scroll jump when switching between **Split** (50% width) and **Preview** (100% width) in the middle of wrapped documents. Replaced raw pixel-only `previewScrollTop` restoration with semantic DOM block anchoring (`capturePreviewAnchor`, `resolvePreviewAnchorScrollTop`) that keeps the active cursor block (`[data-source-line]`) pinned at its exact viewport offset (or preserves proportional top-block progress when cursor is off-screen) across width reflows, and centers Preview on the cursor when switching from **Editor** mode after moving the cursor.
  - Upgraded `Editor.tsx` width-change detection to compare live `lastVisibleWidthRef` / `editorViewportWidth` across **all** transitions (including `Editor -> Preview -> Split` and `Split -> Preview -> Editor`) and anchor directly to the visible cursor offset (`cursorViewportOffset`) when the cursor is on screen, falling back to `topVisiblePos` only when scrolled away.
- **Automated Tests (`test/scrollAnchor.test.ts`)**:
  - Added unit tests covering line 1 & blockquote `[data-source-line]` element lookup, `Split <-> Preview` width-reflow anchoring, proportional straddled-block scroll preservation, and `computeEditorTargetScrollTop` clamping/pinning.

## [0.3.0] - 2026-12-07

### Added & Improved
- **Custom In-File Find & Replace (`Ctrl+F` / `Ctrl+H`) (`src/components/Search/FindReplaceBar.tsx`, `src/utils/inFileSearch.ts`, `src/components/Editor/Editor.tsx`, `src/components/Preview/Preview.tsx`)**:
  - Replaced WebView2's built-in find bar with BookMD's custom floating Find & Replace toolbar docked inside `.editor-area`.
  - Supports **Match Case (`Aa`)**, **Whole Word (`\b` with ASCII & Unicode boundaries)**, **Regular Expressions (`.*`)**, live match indexing (`i / N`), match stepping via `▲`/`▼`, `Enter`/`Shift+Enter`, `ArrowUp`/`ArrowDown` in the find input, `F3`/`Shift+F3`, and **Replace** / **Replace All** (`@codemirror/search`) in Editor and Split modes.
  - Highlights and navigates matches across all view modes (**Editor**, **Split**, and **Preview** via safe `<mark class="preview-find-match">` wrapping synced cleanly around `morphdom`).
  - Registered `findInFile` (`Ctrl+F`) and `replaceInFile` (`Ctrl+H`) in Keybindings Settings, Command Palette, and bilingual VI/EN localization.
- **Native WebView2 Browser Accelerator & DevTools Suppression (`src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`)**:
  - Configured `SetAreBrowserAcceleratorKeysEnabled(false)` via WebView2 `ICoreWebView2Settings3` in Tauri `.setup()` and set `"devtools": false` in `tauri.conf.json` to block WebView2's built-in `Ctrl+F`, `F3`, `F5`/`Ctrl+R`, `Ctrl+P`, and `F12` accelerators while preserving standard editing shortcuts.
- **Workspace Search Collapse/Expand & Seamless In-File Handoff (`src/components/Search/SearchModal.tsx`, `src/App.tsx`)**:
  - Added per-file **Expand/Collapse** chevron buttons (`.search-file-collapse-btn`) and a **Collapse All / Expand All** control in the Workspace Search modal (`Ctrl+Shift+F`).
  - Preserved the previous search keyword, options, and results across modal reopen (cleared only on workspace switch) and auto-selected (`input.select()`) the prior query on reopen for instant overwrite or repeat navigation.
  - Clicking any Workspace Search match redirects to the target file/line and hands off `{ query, caseSensitive, wholeWord, isRegex, anchorLine, anchorColumn }` directly into the custom In-File Find bar (`Ctrl+F`) anchored on the clicked match.
- **Automated Tests (`test/inFileSearch.test.ts`, `test/keybindings.test.ts`)**:
  - Added unit tests for regex/whole-word compilation (including Vietnamese Unicode boundaries), document line/column matching, Workspace Search anchor handoff selection, and Preview DOM highlight wrap/unwrap lifecycle.

## [0.2.4] - 2026-12-07

### Fixed
- **Clipboard `<br>` Line-Break Preservation (`src/utils/tablePaste.ts`)**:
  - Replaced raw `el.textContent` extraction inside `<pre>` code blocks and `<code>`/`<kbd>`/`<tt>` spans (including table-cell inline code) with `extractCodeText()`, preserving `<br>` tags and block-level line wrappers (`<div>`, `<p>`, `<li>`, `<tr>`) as newlines instead of collapsing multi-line snippets (such as pasted terminal blocks) onto a single line.
  - Expanded `<pre>` fenced-language detection (`/(?:language|lang)-([\w-]+)/i` checking both `<code>` and `<pre>`) so hyphenated identifiers such as `language-shell-session` are retained accurately.
- **Suppress Default `tauri.localhost` PDF Footer (`src/utils/exportPdf.ts`)**:
  - Updated `buildPagedHeaderFooterCss()` to emit empty CSS `@page` margin boxes (`content: "";`) for inactive header/footer edges (`@top-*` and `@bottom-*`) as well as `@page :first` when `hideOnFirstPage` is active.
  - Prevents Chromium/WebView2 from injecting its default `"tauri.localhost"` URL footer and page title header on default PDF exports, single-edge custom exports, and suppressed cover pages.
- **Automated Tests (`test/tablePaste.test.ts`, `test/exportPdf.test.ts`)**:
  - Added tests for `<br>` and block-wrapper line-break preservation in pasted HTML code snippets and for default/partial/first-page `@page` margin-box suppression in PDF print HTML.

## [0.2.3] - 2026-11-26

### Fixed & Added
- **Zero-Jump Multi-Tab Editor Architecture (`src/App.tsx`, `src/components/Editor/Editor.tsx`, `src/styles/index.css`)**:
  - Eliminated the scrollbar thumb jump / oscillation when switching between open tabs in Editor and Split modes.
  - Replaced single-editor `view.destroy()` / `new EditorView()` churn with persistent per-tab CodeMirror instances hosted inside `.editor-column` (`.tab-active` / `.tab-hidden`), keeping each tab's DOM, measured line-wrapping height map, Undo/Redo history, selection, and exact pixel `scrollTop` completely untouched across tab switches.
  - Preserved exact editor column width across `Split -> Preview -> Split` transitions so hidden editors never reflow width, and added `topVisiblePos` line anchoring when toggling full-width `Editor` ↔ half-width `Split` modes or reopening closed tabs.
  - Scoped `onChange` and `onCursorChange` callbacks strictly by tab identity so background edits or inactive tabs never overwrite StatusBar cursor state or active document edits.
- **Customizable PDF Header & Footer (`src/components/Export/ExportPdfModal.tsx`, `src/utils/exportPdf.ts`, `src/i18n/*`)**:
  - Added an interactive PDF export configuration dialog (`ExportPdfModal`) allowing users to toggle and customize Left / Center / Right slots for both Header and Footer before exporting to PDF.
  - Generates CSS Paged Media `@page` margin boxes (`@top-left`, `@top-center`, `@top-right`, `@bottom-left`, `@bottom-center`, `@bottom-right`) with dynamic variable placeholders (`{title}`, `{date}`, `{workspace}`, `{page}` → `counter(page)`, `{pages}` → `counter(pages)`), customizable font size (`8pt–11pt`), text color, optional full-width divider borders, and cover-page suppression (`@page :first`).
  - Persists user PDF Header/Footer preferences in `localStorage` (`bookmd_settings`) and includes a live A4 mini layout preview and full Vietnamese/English localization.
- **Automated Tests**:
  - Added `test/exportPdf.test.ts` (5 tests) covering CSS template compilation, `@page` margin box rules, divider borders, and `@page :first` suppression.

## [0.2.2] - 2026-11-26

### Fixed & Improved
- **Session-Wide Cursor & Scroll Persistence in Editor (`src/utils/editorSession.ts`, `src/components/Editor/Editor.tsx`, `src/components/Preview/Preview.tsx`, `src/styles/index.css`)**:
  - Fixed a regression where only the Preview pane (in Preview mode and the render side of Split mode) retained position across mode transitions, while the CodeMirror Editor pane reset to the top or lost per-file cursor locations when switching files/tabs or toggling Editor/Split/Preview modes.
  - Replaced `display: none` pane hiding with `.pane-hidden` (`position: absolute; inset: 0; visibility: hidden; pointer-events: none`) so `.editor-pane` and `.preview-pane` retain valid layout geometry in Chromium/WebView2 without collapsing `.cm-scroller.scrollTop` to `0` or invalidating CodeMirror 6 measurements.
  - Added CodeMirror `view.requestMeasure({ write })` + post-layout verification across `[isVisible, viewMode]` transitions to keep exact scrollTop and restore editor focus cleanly (`preventScroll: true`) even when word-wrapping reflows between Split (50%) and Editor (100%) widths.
  - Added an in-memory per-file session store (`editorSession.ts`) keyed by canonical `workspacePath::relativePath` to remember exact CodeMirror selection (`anchor`, `head`, `line`, `col`), `editorScrollTop`, and `previewScrollTop` when switching tabs or reopening files during the session, automatically updating across file renames (`renameFileSessionState`).
  - Prevented stale `targetLine` props from hijacking restored positions on file/tab switches (`targetLineKey` tracking in `App.tsx`) and safely preserves cursor offset on external document content updates.
- **Automated Tests**:
  - Added `test/editorSession.test.ts` (5 unit tests) verifying per-file persistence, cross-workspace isolation, partial updates, file rename transfer, and safe selection bounds clamping.

## [0.2.1] - 2026-11-26

### Fixed & Improved
- **Crisp HiDPI SVG-to-PNG Rasterization (`src/utils/svgPaste.ts`)**:
  - Fixed percentage dimension parsing bug where `parseFloat("100%")` evaluated to `100` px and skipped the `viewBox`, shrinking large diagrams into blurry `100x100` canvases. Added unit-aware `parseSvgLengthToPx` (`px`, `pt`, `pc`, `in`, `cm`, `mm`, `em`, `rem`) while ignoring `%`.
  - Automatically synthesizes `viewBox` when missing before vector scaling and clears inline CSS `width`/`height` style overrides so SVGs rasterize cleanly at full vector fidelity.
  - Added HiDPI oversampling (`2.5x–4x`, up to `3600px` canvas dimension) with `imageSmoothingQuality = 'high'` while returning logical display width (`naturalWidth`) so pasted diagrams render razor-sharp on HiDPI displays and PDF exports without inflating Markdown layout size.
- **Workspace Switching & Cross-Workspace Tab Isolation (`src/App.tsx`, `src/utils/tabUtils.ts`, `src-tauri/src/workspace.rs`)**:
  - Fixed an issue where switching between workspaces with the same folder name or identical directory structure (e.g. opening `test1/readme.md` in another workspace named `test`) opened the stale tab content from the previous workspace until manually closed.
  - Added `workspacePath` scoping to `OpenTab`, `TabBar` keys, CodeMirror `Editor` initialization, Preview `docIdentity`, and tab lookup (`findTabForWorkspace`), alongside exact boundary checks (`isPathInsideWorkspace`) to prevent sibling directory prefix collisions.
  - Automatically resets open tabs, cursor state, and `imageWidthCache` when switching to a different workspace, with a localized unsaved-changes confirmation dialog (*Save All & Switch / Discard & Switch / Cancel*).
  - Stripped Windows verbatim UNC prefix (`\\?\`) in `workspace::open_workspace` and normalized expanded-folder storage keys in `treeState.ts`.
- **Comprehensive 100% i18n Localization & Language Restart Prompt**:
  - Eliminated all remaining hardcoded Vietnamese UI strings across `SettingsModal` (Image Handling & Keybindings tabs), `keybindings.ts` (all 22 shortcut names and descriptions), `BackupModal`, `ConsolidateImagesModal`, `ImageFolderPickerModal`, `SearchModal`, `ToolsDropdown`, `FileTree`, `PromptModal`, `Preview`, `markdownMermaid.ts`, and `ipc.ts` native dialogs.
  - Fixed stale closures and imperative DOM tooltip/toast updates in `Preview.tsx` (adding missing `t` dependencies for copy buttons, Mermaid diagrams, and the right-click context menu).
  - Added an interactive **Restart Confirmation Prompt** in `SettingsModal` when switching languages (including an unsaved-changes guard with *Save All & Restart*, *Restart Now*, or *Later*).
- **Automated Tests**:
  - Added `test/tabUtils.test.ts` (4 tests) and expanded `test/svgPaste.test.ts` and `test/i18n.test.ts` (bringing the suite to **74 passing Vitest tests** and **17 passing Cargo tests**).

## [0.2.0] - 2026-11-24

### Added & Improved
- **Multi-Language Support (i18n & Localization)**:
  - Added native multi-language architecture with **Tiếng Việt (Vietnamese - Default)** and **English** support.
  - **Zero-Dependency & Type-Safe Architecture**: Built using a lightweight React Context + TypeScript schema dictionary without heavy third-party dependencies, guaranteeing compile-time type safety across all translation keys.
  - **One-Click Language Switcher**: Added an instant language toggle (`🇻🇳 Tiếng Việt` / `🇬🇧 English`) in `SettingsModal` under General Settings.
  - **Persistent Language Preference**: User's chosen language is automatically stored in `localStorage` (`bookmd_settings`) and preserved across app launches.
  - **Comprehensive UI Localization**: 100% of the application interface is fully translated:
    - **Header & Navigation**: Brand title, Sidebar toggle, File & Workspace opening, Quick search button, Command palette trigger, Theme switcher, Image handling settings, General settings, and Tools dropdown.
    - **Tools Dropdown**: Export PDF, Backup data, Consolidate & reorganize images, and status badges.
    - **Sidebar & Tabs**: File tree tab, Outline/TOC tab, New file/folder buttons, refresh, lazy-load indicators, empty workspace messages, active document outline, TOC filter search, line jumping, Tab close/dirty state, and Editor / Split / Preview mode buttons.
    - **Status Bar**: Current file status (Saved / Unsaved), word count, line & column indicator, document format, encoding, and version indicator (`v0.2.0`).
    - **Modals & Dialogs**: Search modal (regex, case sensitivity, match count, line snippets), Command Palette (all searchable commands), Settings modal (all tabs, hints, details, and shortcuts), Backup modal (scopes, conflict strategies, progress, and success screens), Consolidate Images modal (file tables, operation modes, status tags), Image folder picker modal, Confirm delete modal, and Prompt modal.
    - **Context Menus & Preview Pane**: Tree context menu, preview right-click menu, code block and Mermaid copy buttons with localized tooltips and copied confirmations.
    - **Editor & Toasts**: Paste notifications, SVG conversion status, file creation/rename/delete feedback, PDF export progress, and workspace alerts.
  - **Unit Test Coverage**: Added `test/i18n.test.ts` to ensure 100% key parity between Vietnamese and English dictionaries and verify string parameter interpolation.

## [0.1.18] - 2026-11-24

### Fixed & Improved
- **Silent Background Fetching (No Terminal Popup on Windows)**:
  - Added Windows process creation flag `CREATE_NO_WINDOW (0x08000000)` to `curl.exe` execution in `src-tauri/src/image.rs`.
  - Completely eliminates the black command prompt/terminal window that previously flashed in the background when downloading remote SVGs.
- **Optimized Network Performance & Connection Timeout**:
  - Added `--compressed`, `--connect-timeout 5`, and reduced `--max-time` to 10s for remote SVG fetches, accelerating download speeds from international CDNs (such as TryHackMe / CloudFront) while preventing long network hangs.
- **Smart SVG vs Rich Text Paste Discrimination**:
  - Implemented `isStandaloneImageHtml` to distinguish between copying a pure image (e.g. "Copy Image" on web graphics or direct SVG elements) versus copying rich text selections containing paragraphs and decorative inline icons.
  - When copying text with inline icons, BookMD now immediately processes it via the rich-text-to-markdown pipeline in ~2ms without losing the text paragraph or triggering unwanted SVG network fetches.
- **Immediate UI Paste Feedback**:
  - Added immediate visual toast feedback (`Đang tải & xử lý hình ảnh vector SVG...`) when pasting remote SVG images, preventing the editor from feeling frozen or unresponsive during network retrieval.

## [0.1.17] - 2026-11-21

### Fixed & Improved
- **Preserved Cursor Position & Scroll Offset Across View Modes**:
  - Fixed an issue where switching between Editor, Split, and Preview modes caused the active document to reset its cursor and scroll position to the very beginning of the file.
  - Both `<Editor>` and `<Preview>` components now remain mounted during mode transitions and are toggled via CSS visibility, preventing CodeMirror state destruction and preserving exact cursor locations, selections, and scroll offsets.
- **Pinned, Icon-Only Code Block & Mermaid Copy Buttons**:
  - Enclosed code blocks within a dedicated `.code-block-wrapper` container to fix an issue where horizontal scrolling in wide code blocks dragged the "Sao chép" button across the code. The copy button now stays cleanly pinned at the top-right corner regardless of horizontal scroll position.
  - Simplified the button into a compact, icon-only button (removing the text label "Sao chép") with checkmark confirmation feedback on copy.
- **Clean PDF & Print Code Block Rendering**:
  - Fixed an issue in PDF export where long lines in code blocks generated horizontal scrollbars and cut off overflow text in the generated PDF.
  - Added `white-space: pre-wrap !important; word-break: break-all !important; overflow: visible !important;` to ensure all code wraps naturally onto subsequent lines without clipping or printing unwanted scrollbars.

## [0.1.16] - 2026-11-21

### Added & Improved
- **Automatic SVG to PNG Image Paste Conversion**:
  - Automatically rasterizes pasted SVG vector images into high-resolution PNG bitmap images on the fly before saving and linking in Markdown documents.
  - **TryHackMe & Web Diagram Compatibility**: When copying images directly from web platforms like TryHackMe (which copy `<img src="...svg">` as HTML format without bitmap payloads into the clipboard), BookMD seamlessly detects the SVG reference, downloads or decodes the vector XML data via a dedicated backend fetch command (`image_fetch_svg`), and processes it as an image paste.
  - **Support for All SVG Paste Variants**:
    - HTML `<img src="...svg">` (remote URLs or data URIs).
    - Inline `<svg>...</svg>` elements from web pages.
    - Plain text containing raw `<svg>` markup.
    - Direct SVG files (`image/svg+xml`) copied from explorer or applications.
  - **High-Fidelity Rasterization via HTML5 Canvas**: Preserves full alpha transparency, extracts proportional dimensions from `viewBox` attributes when explicit `width`/`height` are omitted, and clamps to optimal max dimensions (2400px) to prevent canvas memory overflow.
  - **Seamless Image Pipeline Integration**: Converted PNGs automatically follow all existing user preferences (auto-naming via `imageNamingBaseDir`, target `imageDir`, Markdown `<img>` tag generation with dimensions, and instant file tree refresh).

## [0.1.15] - 2026-11-13

### Fixed & Improved
- **Robust Image Consolidation Engine (`image_consolidate_execute`)**:
  - **Two-Phase Staged Atomic Renaming**: Fixed permutation and cyclic renames (e.g., reordering `note_3.png` -> `1`, `note_1.png` -> `2`, `note_2.png` -> `3`). Previously, direct in-place renames prematurely overwrote destination files and caused cascading text replacements resulting in identical filenames (`3 3 3`). Now, all source files are safely staged into an isolated temporary folder before moving to their final targets, guaranteeing zero overwrite collisions and zero data loss.
  - **Collision-Free Reverse-Offset Markdown Replacement**: Replaced naive sequential `.replace()` with exact reverse-order span slicing. Prevents newly renamed links from accidentally triggering subsequent regex replacements.
  - **Duplicate Image Reference Deduplication**: When the same physical image is referenced multiple times in the document (e.g. `images/logo.png` at the top and bottom), it is assigned the same standardized name (`<stem>_1.png`) across all references without advancing the numeric counter or duplicating disk copies.
  - **Windows Path & Sharing Violation Fixes (OS Error 32)**:
    - Fixed path diff computation when comparing canonical Windows UNC paths (`\\?\C:\...`) with normal paths (`C:\...`), eliminating bizarre `../../../../../../C:/...` relative paths.
    - Added `paths_are_same_file` check to bypass redundant disk operations when a file is already at destination with the target name, preventing `os error 32` (sharing violation caused by self-copying).
    - Added retry backoff for Windows filesystem locks.
  - **Move by Default**: Changed default operation mode from Copy to **Move (Di chuyển)** to eliminate file clutter and prevent naming conflicts across folders.

## [0.1.14] - 2026-11-12

### Added
- **Document Image Consolidation & Standardization Tool (`ConsolidateImagesModal`)**:
  - Solves the problem of scattered image locations and inconsistent naming across Markdown documents by consolidating all referenced images into a unified directory with standardized naming.
  - **Automatic Document Scanning**: Parses the active Markdown file to extract all image paths from both standard Markdown `![alt](src)` and HTML `<img src="..." />` tags in exact document order.
  - **Smart Validation**: Automatically verifies file existence on disk, skipping missing local files or remote web URLs (`http://`, `https://`, `data:`).
  - **2 Target Folder Options**:
    1. **Thư mục tự động theo cài đặt (Default)**: Consolidates images into the configured directory (e.g. `images/` located right next to the current Markdown document).
    2. **Thư mục tùy chọn**: Allows picking any custom target folder inside the workspace or anywhere on disk.
  - **Standardized Image Naming (`<stem>_N.<ext>`)**:
    - Automatically numbers and renames images sequentially (e.g. `note_1.png`, `note_2.jpg`, etc.) based on the document stem and active Naming Base Directory setting.
    - Prominently displays the current Naming Base rule in a read-only badge with guidance on how to adjust it in Settings.
  - **Interactive Preview Table**:
    - Shows an in-depth preview of all detected images, their source paths, their target standardized filenames/paths, and status badges (Ready, Already in place, Missing, Online).
  - **Automated Editor Synchronization**:
    - Safely copies (default) or moves images to the target folder and automatically updates all image references in the editor so the document stays completely in sync.
- **Added to Tools Menu & Command Palette**:
  - Available directly from the titlebar **Tools** dropdown menu (`ToolsDropdown`) and Command Palette (`Ctrl+Shift+P` -> *Đồng bộ & Tổ chức lại ảnh trong tài liệu*).

## [0.1.13] - 2026-11-11

### Added
- **Integrated Backup Tool (`BackupModal`) for Maximum Data Safety**:
  - Added a dedicated, full-featured Backup Tool to safeguard notes and code against accidental loss, filesystem corruption, or unintentional deletions.
  - **3 Backup Scopes**:
    1. **Toàn bộ Workspace**: Safely clones the entire active workspace directory.
    2. **Thư mục tùy chọn**: Pick any folder inside or outside the workspace via native folder dialog.
    3. **File tùy chọn**: Pick any single markdown document or technical note (defaults to the currently active file).
  - **Flexible Destination Folder**: Choose any destination folder (local directory, external drive, or cloud sync folder) with automatic last-used path remembering.
  - **Smart Name Collision Handling**:
    - `auto_rename` (Default & Recommended): Automatically appends incrementing numbers `(1)`, `(2)` if an item with the same name already exists in the destination, completely preventing data loss.
    - `timestamp`: Automatically appends ISO-like timestamps `_YYYYMMDD_HHMMSS`.
    - `overwrite`: Explicitly allows replacing older copies if desired.
  - **Recursive Loop Guard**: Backend strictly verifies that the destination folder is not inside the source directory being copied, preventing infinite recursive expansion.
  - **Fast Build Exclusions**: Automatically skips heavy build directories (`node_modules`, `target`, `dist`, `.git`, `venv`, etc.) by default for instant backups.
  - **Instant Verification**: Completed backups provide a 1-click "Mở thư mục sao lưu" button (reveals in OS Explorer) and "Sao chép đường dẫn".
- **Unified "Tools" Header Dropdown Menu (`ToolsDropdown`)**:
  - Replaced the single "Xuất PDF" button in the titlebar with an extensible **Tools (Công cụ)** dropdown menu.
  - Seamlessly houses both **Xuất PDF** and the new **Sao lưu Dữ liệu (Backup Tool)**.
  - Designed as an extensible dropdown component for easily incorporating future tools.

## [0.1.12] - 2026-11-11

### Added
- **Mandatory User Confirmation Modal for File & Folder Deletion**:
  - Introduced a dedicated, high-visibility `ConfirmDeleteModal` for all delete operations across the application, completely replacing browser-native dialogs.
  - Fail-safe design: The "Hủy bỏ" (Cancel) button is focused by default on modal display, ensuring that accidental `Enter` or `Space` keypresses safely dismiss the prompt without deleting anything.
  - `Escape` key and outside clicks safely cancel immediately.
  - Shows clear item metadata: type icon (file or directory), complete relative path, and folder-specific warnings when deleting directories.
  - Reassurance notice: Informs users that deleted items are safely moved to the OS Recycle Bin (`Thùng rác hệ thống`) via `trash::delete`, allowing full restoration if needed.

### Fixed
- **Fixed File & Folder Disappearing Bug in On-Demand Lazy Directory Expansion**:
  - Resolved an issue where expanded directories in the sidebar file explorer suddenly collapsed or lost their child contents when interacting with files externally (e.g. in Windows Explorer, Git commands) or during document auto-saves.
  - Root cause: Filesystem watcher events (`fs-change`) previously reloaded the workspace using a shallow 1-depth tree, wiping out in-memory children for subdirectories at depth $\ge 2$.
  - Implemented `mergeTreePreservingChildren` algorithm: seamlessly preserves all previously loaded child branches while incorporating updated filesystem changes.
  - Automated re-hydration: Background refreshes automatically re-read child entries for all actively expanded folders (`expandedFoldersRef`).
  - Auto-healing lazy loader: If an expanded folder has unpopulated children, it triggers an on-demand background read without collapsing the folder.
  - Workspace expansion persistence: The list of expanded folder paths is persisted in `localStorage` per workspace, restoring tree state upon reopening.

## [0.1.11] - 2026-11-09

### Fixed
- **Instant Workspace Opening & Lazy Directory Expansion (Critical Fix for Large Projects)**:
  - Fixed a critical performance issue where opening large workspaces containing deep directories or massive numbers of files (e.g. decompiled APKs, JREs, build artifacts, dataset folders) caused BookMD to freeze ("Not Responding") for 10+ minutes with 10% CPU usage.
  - Replaced unbounded recursive filesystem traversal with **On-Demand Lazy Directory Expansion**: opening a workspace now scans only the top level and immediate subfolders in **1 to 5 milliseconds**.
  - Subdirectories are loaded asynchronously on-demand (`directory_read`) only when clicked/expanded in the file tree, mirroring the architecture of VS Code.
  - Added comprehensive ignore filters for heavy non-source directories (`node_modules`, `target`, `dist`, `build`, `out`, `bin`, `obj`, `venv`, `.venv`, `__pycache__`, `.gradle`, `.idea`, `.vscode`, etc.) across tree scanning, filesystem watcher events, and search indexing.
  - Added safety limits of 2,000 entries per directory and 15,000 files per search to guarantee zero freezing on any disk structure.

## [0.1.10] - 2026-11-09

### Added
- **Mermaid.js Diagram Rendering**:
  - Full native rendering for ```` ```mermaid ```` code blocks into interactive vector SVG diagrams directly in the Markdown preview pane.
  - Supports flowcharts (`graph TD` / `flowchart LR`), sequence diagrams, state diagrams, class diagrams, entity-relationship diagrams, Gantt charts, git graphs, and mindmaps.
  - Zero-latency, flicker-free image and diagram reconciliation using `morphdom` (unchanged Mermaid diagrams remain cached in memory during typing elsewhere in the document).
  - Theme-aware styling: automatically syncs diagram theme between dark and light modes.
  - Right-click context menu and one-click copy button on diagrams to copy raw Mermaid source code.
  - Seamless PDF export: Mermaid diagrams render directly into sharp vector SVGs during print / PDF generation.
- **Preserved Rich Formatting in Pasted Table Cells**:
  - Table paste now faithfully preserves and translates all inline formatting inside table cells (`<th>` and `<td>`), including:
    - Bold (`<b>`, `<strong>`, `font-weight: bold / >= 600`) -> `**text**`
    - Italic (`<i>`, `<em>`, `font-style: italic`) -> `*text*`
    - Bold + Italic -> `***text***`
    - Inline code (`<code>`, `<kbd>`, `<tt>`) -> `` `text` ``
    - Links (`<a href="...">`) -> `[text](url)`
    - Strikethrough (`<s>`, `<del>`, `<strike>`) -> `~~text~~`
    - Line breaks (`<br>`) and paragraphs (`<p>`, `<div>`) separated cleanly
    - Automatic escaping of pipe symbols `|` inside cell text or code (`\|`) to prevent breaking Markdown table columns.

## [0.1.9] - 2026-11-01

### Added
- **Full Rich-Text to Markdown Clipboard Paste**:
  - Automatically converts rich HTML clipboard data from browsers, Word, Google Docs, Notion, and web pages into clean Markdown.
  - Full support for bold (`**text**`), italic (`*text*`), inline code (``code``), code blocks (```lang), blockquotes (`> `), headings (`#` to `######`), text links (`[text](url)`), ordered & unordered lists (with nested levels), strikethrough (`~~text~~`), and tables.
  - Smart VS Code clipboard detection preserves raw code snippets without unwanted token parsing.
- **Collapsible & Refined Settings Hints**:
  - Redesigned image handling settings annotations into clean, compact descriptions with interactive collapsible callouts ("Xem chi tiết cách hoạt động").
  - Clear visual demarcation for session-scoped lifetime and document-local defaults without visual clutter.

## [0.1.8] - 2026-10-31

### Added
- **Dedicated Open Workspace Button**:
  - Added an intuitive "Mở thư mục / Workspace..." button (`FolderOpenIcon`) in the top titlebar directly next to the "Mở file Markdown..." button.
- **Smart Table Paste to Markdown**:
  - Automatically detects tabular clipboard data from web pages, Microsoft Excel, Google Sheets, Microsoft Word, or TSV data.
  - Surgically converts tables into clean GitHub-flavored Markdown tables.
  - Plain-text extraction within table cells prevents unwanted conversion of rich text elements (bold, italic, etc.).
- **Status Bar App Version Display**:
  - Added current app version badge (e.g. `v0.1.8`) permanently visible at the bottom right corner of the status bar.

### Changed
- **Default Image Naming Based on Active Markdown File**:
  - Image naming base directory setting now defaults directly to the active Markdown file being written (`<tên_file>_<số>.png`) without prepending workspace parent folders.
  - Preserved option to select workspace root (`/`) or specific parent directories when full folder context prefixing is needed.

## [0.1.7] - 2026-10-30

### Added
- **Editor Tab & Indentation**:
  - Full keyboard `Tab` and `Shift+Tab` indentation support in CodeMirror 6 editor.
  - Multi-line block indentation, single-line paragraph indent ("thụt đầu dòng"), and in-text tab spacing without losing focus.
- **Markdown Footnotes Support**:
  - Native rendering of Markdown footnotes (`[^1]` and `[^1]: Footnote text`) via `markdown-it-footnote`.
  - Seamless in-document bidirectional jumping between footnote references and footnote items with smooth scrolling.
  - Dedicated footnote styling for dark mode, light mode, and high-fidelity PDF export.

### Changed
- **Session-Scoped Image Directory & Naming Base Settings**:
  - Image directory and naming base directory settings are now session-scoped and automatically reset upon opening a new workspace or launching a new session.
  - Default image destination changed from workspace-root `assets/images` to `images/` placed directly inside the folder of the active Markdown file being edited.
  - Updated Settings UI annotations and placeholders to clearly explain session-scoped behaviors.
- **Italic Formatting Keybinding**:
  - Default shortcut updated to `Ctrl+Shift+I` to avoid browser/webview accelerator conflicts, while retaining `Ctrl+I` fallback.

## [0.1.6] - 2026-10-27

### Added
- **KaTeX LaTeX Math Expressions**:
  - Full support for inline `$math$` and display block `$$\nmath\n$$` formulas.
  - Offline, high-performance KaTeX styling in both live preview and PDF export.
- **Unicode & Vietnamese Diacritic Anchor Links**:
  - Unicode-aware slug generation (`\p{L}\p{N}`) preserving Vietnamese accented letters (`ô`, `ơ`, `ư`, `á`, `đ`, etc.).
  - Multi-strategy anchor lookup supporting URI-encoded and unaccented fallback matches.

### Fixed
- **Image Re-rendering & Flashing**:
  - Replaced destructive preview DOM replacements with `morphdom` reconciliation.
  - Image nodes (`<img>`) with identical sources are preserved intact in memory while typing in the editor, completely eliminating flicker and jitter.

## [0.1.0] - 2026-10-09

### Added
- **Core Backend (Tauri v2 + Rust)**:
  - Workspace management (`open_workspace`, `get_workspace_tree`).
  - File operations (`read_file`, `write_file`, `create_file`, `rename_file`, `delete_file`).
  - Real-time filesystem watcher (`notify` crate) with 300ms debouncing.
  - Full-text search engine powered by `grep-searcher` and `grep-regex` (ripgrep algorithms).
  - Image paste handler (`save_pasted_image`) with SHA-256 deduplication and slugged naming.
  - Image document rename sync (`rename_images_for_document`).
  - PDF export pipeline with custom print layout styles.
- **Frontend Workspace (React 19 + TypeScript + Vite)**:
  - Workspace sidebar with tree explorer and collapse/expand controls.
  - Multi-tab management with unsaved status indicators.
  - CodeMirror 6 markdown editor with syntax highlighting, search/replace, line numbers, and active line.
  - Live split-view & preview renderer with markdown-it GFM styling.
  - Workspace search modal (`Ctrl+K`) with instant file jumping.
  - Command palette (`Ctrl+P`) with fuzzy command search.
  - Context menus on files and directories.
  - Dark and Light themes with settings persistence.
  - Toast notification system and status bar.
- **Packaging & CI/CD**:
  - Tauri bundle configurations for Windows (NSIS, MSI), Linux (deb, AppImage), and macOS (dmg).
  - GitHub Actions release pipeline (`.github/workflows/release.yml`).
  - GitHub Actions CI validation pipeline (`.github/workflows/ci.yml`).
  - Complete project documentation and UI screenshots.
