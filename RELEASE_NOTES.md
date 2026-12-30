# Release Notes — BookMD v0.5.0

**BookMD v0.5.0** fixes the Chromium/WebView2 canvas tainting failure on `<foreignObject>` SVG diagrams and introduces **3 configurable SVG paste modes** in Settings.

---

## 🎯 Fixes & New Features

### 1. Fixed `Tainted canvases may not be exported` on TryHackMe `<foreignObject>` SVGs
- **Root-Cause Fix**: Modern SVG diagrams built with `<foreignObject>` (embedded XHTML + CSS + emojis) triggered Chromium/WebView2 canvas tainting when loaded via `blob:` URLs. BookMD now encodes rasterization sources as UTF-8 `data:image/svg+xml;base64,...` URIs and strips external HTTP `<link>` tags, so converting both copied web images and raw XML SVGs to HiDPI PNG works reliably.

### 2. Configurable 3-Mode SVG Paste Handling (**Settings → Image Handling**)
- **1. Convert SVG to `.png` image (Default)**: Automatically renders crisp HiDPI PNGs and inserts standard image references.
- **2. Save as `.svg` file & insert image link**: Saves original vector `<svg>` files directly with `.svg` extensions following your configured image directory, naming prefix, and relative/absolute reference rules.
- **3. No conversion — keep raw `<svg>` text**: Inserts raw `<svg>...</svg>` XML verbatim into the Markdown editor (fetching the XML text automatically if copied as an image element from a web browser).

---

# Release Notes — BookMD v0.4.1

**BookMD v0.4.1** refines **PDF Export** with native Windows Save dialog filename pre-fill, automatic PDF title metadata matching the saved filename, restored inline code pill styling, and clean uniform-border codeblocks.

---

## 🎯 Fixes & Improvements

### 1. Restored PDF Export Popup + Native Windows Save Dialog Pre-Fill
- **Clean Export Modal**: Removed the extra PDF file name field from the Export PDF modal, restoring the classic header, footer, live preview, and guide layout.
- **Default File Name Right in Windows Save Dialog**: Clicking **Export PDF** now opens Windows Save As pre-filled with `<First line / Heading 1>.pdf` (highlighted for immediate editing or pressing Save) in the active file's directory, then exports directly via WebView2 `PrintToPdf`.
- **PDF Title Matches Saved Filename**: Automatically embeds the chosen filename **without `.pdf`** as the PDF document title metadata (`/Title`), replacing `"BookMD - Technical Markdown Workspace"`.

### 2. Code & Inline Code Styling Polish
- **Restored Inline Code (`` `code` ``)**: Restored crisp indigo `#4338ca` inline code pills on `#f1f5f9` with a subtle `1px solid #e2e8f0` border.
- **Clean Codeblocks (```` ``` ````)**: Removed the left purple stripe from fenced code blocks, leaving a uniform `1px solid #cbd5e1` border around high-contrast `#0f172a` text on `#f8fafc`.

---

# Release Notes — BookMD v0.4.0

**BookMD v0.4.0** upgrades **PDF Export** with razor-sharp, high-contrast codeblocks modeled after GitHub/Typora/Notion PDF output, proper PDF document title metadata, and an auto-selected default PDF filename derived from your document's first line.

---

## 🎯 Key Improvements

### 1. Crisp, High-Contrast Codeblocks in Exported PDFs
- **No More Faint / Washed-Out Codeblocks**: Switched PDF `<pre>` codeblocks from white-on-dark (which became unreadable light text whenever WebView2 "Background graphics" was disabled) to a clean light `#f8fafc` surface with dark `#0f172a` monospace ink, `0.75pt solid #cbd5e1` border + `3pt` indigo accent stripe, `print-color-adjust: exact`, crisp inline `<code>` pills, and `tab-size: 4` without ligatures.
- **Clean Word Wrapping**: Replaced aggressive `word-break: break-all` with `word-break: normal; overflow-wrap: anywhere` so identifiers and commands stay intact instead of breaking mid-word.

### 2. PDF Viewer Title Matches Your Exported File Name
- **Proper PDF Title Metadata**: Exporting to PDF temporarily syncs `document.title` and the print iframe `<title>` until `afterprint` completes, so PDF viewers show your chosen document/file name instead of `"BookMD - Technical Markdown Workspace"`.

### 3. Smart Default PDF File Name (Pre-Selected for Instant Editing)
- **First-Line / Heading 1 Auto-Fill**: Opening **Export PDF** automatically extracts the first meaningful line (typically `# Header 1`, falling back to the Markdown file name), sanitizes filename characters, and focuses + highlights the entire name in the modal so you can type a custom name right away or press Enter to export.

---

# Release Notes — BookMD v0.3.3

**BookMD v0.3.3** eliminates the intermittent bug where switching to **Preview** (`Split ↔ Preview` or `Editor → Preview`) jumped the rendered view back to the top of the file while the cursor was elsewhere—and stayed stuck at the top upon returning to **Split**.

---

## 🎯 Key Fixes

### 1. Fenced Code Block & Container Block Anchoring (`scrollAnchor.ts`, `Preview.tsx`)
- **Fixed Fenced Code Block Line-1 Fallback**: Previously, `markdown-it` placed `data-source-line` on `<code>` rather than `<pre>`, causing `<pre>` anchor resolution to fall back to line `1` whenever the cursor sat inside a fenced code block (```` ```...``` ````). Switching `Split → Preview` then snapped to line 1 (`scrollTop = 0`) and locked Preview at the top when switching back to `Split`. BookMD now stamps `data-source-line` directly onto fenced `<pre>` elements and resolves attributed descendants safely without ever defaulting to line `1`.
- **List/Blockquote Gap Refinement & Tall-Block Interpolation**: Placing the cursor on a blank line inside a long list or blockquote now anchors to the closest child item instead of jumping back to the start of the container, hidden `0×0` blocks (such as collapsed `<details>`) are ignored, and blocks taller than the viewport interpolate `scrollTop` proportionally to the active cursor line.

### 2. Race-Free `Split ↔ Preview` and `Editor → Preview` Synchronization (`Preview.tsx`, `App.tsx`)
- **Pre-Paint Cursor & Anchor Coherency**: Cancelled pending cursor/smooth-scroll timers cleanly on view-mode switches, synced `savedAnchorRef` immediately during pre-paint restoration, prevented explicit cross-tab jumps from overwriting anchors with `0`, and recovered cleanly to the active cursor whenever a stale top-of-file anchor conflicts with `Editor` position.

---

# Release Notes — BookMD v0.3.2

**BookMD v0.3.2** resolves a critical regression from `v0.3.1` where Outline/TOC jumps (such as clicking `#1` / `L1` or middle headings) scrolled the editor without moving the caret cleanly—causing CodeMirror to revert cursor selection back to the old position and leaving Split Preview stuck—and eliminates `Split ↔ Preview` scroll drift with synchronous pre-paint anchoring.

---

## 🎯 Key Fixes

### 1. Reliable Cursor Placement & Focus on TOC / Middle-File Jumps (`Editor.tsx`)
- **CodeMirror `DOMObserver`-Safe Focusing**: Replaced raw `view.contentDOM.focus({ preventScroll: true })` with `view.focus()` across `scrollToPosReliably()` and view visibility transitions. Because `view.focus()` updates DOM selection inside CodeMirror's `observer.ignore()` guard, clicking a heading in Outline/TOC after editing at the bottom or middle of a long document cleanly moves both `.cm-activeLine` and the browser caret to the target line without reverting to stale DOM selections.
- **Immediate Anchor Commit Across Fast Switches**: Recorded editor anchors immediately upon jumping and cancelled pending `rAF` scroll restores when hiding the pane, preventing rapid `Split → Preview → Split` toggles from restoring a pre-jump scroll position.

### 2. Instant Preview Jumps & Zero-Drift `Split ↔ Preview` Reflow (`Preview.tsx`)
- **Instant Long-Distance Jumps & Always-On TOC Sync**: Long-range cursor/TOC jumps (`> 1.5×` viewport height) now scroll Preview instantaneously and capture the settled `[data-source-line]` anchor right away without waiting for a smooth-scroll animation or dropping jumps while a restore frame is active.
- **Pre-Paint `useLayoutEffect` Restoration**: Switched Preview reflow restoration to `useLayoutEffect` with immediate target scroll placement before paint, keeping the active cursor element locked at its viewport offset across repeated `Split ↔ Preview` and `Editor → Preview → Split` switches.

---

# Release Notes — BookMD v0.3.1

**BookMD v0.3.1** fixes long-distance Outline/TOC jumps failing to scroll CodeMirror (such as jumping from deep inside a file back to `#1` / Line 1) and eliminates the severe scroll jump when toggling between **Split** and **Preview** (as well as **Editor ↔ Split / Preview**).

---

## 🎯 Key Fixes

### 1. Reliable Outline / TOC & Line Jumps (`#1` / Long-Range Jumps)
- **Two-Stage Viewport Stabilization (`Editor.tsx`)**: Replaced bare `EditorView.scrollIntoView()` calls with `scrollToPosReliably()`, pre-positioning `scrollTop` into CodeMirror's target viewport and re-aligning once wrapped line heights stabilize, while focusing with `preventScroll: true`. Clicking `L1` (or any distant heading/match) now reliably scrolls both **Editor** and **Preview** in **Editor**, **Split**, and **Preview** modes.
- **Repeat TOC Clicks & Cross-Mode Jumps**: Clicking the same heading again after scrolling away always re-centers Preview (`activeLineKey`), and heading jumps made while in Preview mode carry straight into **Split** / **Editor** cleanly.

### 2. Zero-Jump Mode Switching (`Split ↔ Preview` & `Editor ↔ Split`)
- **DOM-Anchored Preview Reflow (`scrollAnchor.ts`, `Preview.tsx`)**: Switching between **Split** (50% width) and **Preview** (100% width) no longer applies raw pixel offsets from the previous width. Preview now anchors to the active cursor's `[data-source-line]` element (keeping it at the same screen Y offset, or preserving proportional scroll inside the topmost visible block when cursor is off-screen), and automatically tracks cursor moves made while Preview was hidden in **Editor** mode.
- **Cursor-Pinned Editor Reflow (`Editor.tsx`)**: Width changes across **Editor ↔ Split** and **Editor → Preview → Split** detect actual container width differences and keep the active cursor pinned at its exact viewport offset when visible.

---

# Release Notes — BookMD v0.3.0

**BookMD v0.3.0** disables WebView2's built-in browser shortcuts (`Ctrl+F`, `F5`/`Ctrl+R`, `F12`, etc.), introduces a custom **In-File Find & Replace** toolbar (`Ctrl+F` / `Ctrl+H`) working across Editor, Split, and Preview modes, and upgrades **Workspace Search (`Ctrl+Shift+F`)** with per-file collapse controls and seamless keyword handoff.

---

## 🎯 Key Features & Improvements

### 1. Upgraded Workspace Search (`Ctrl+Shift+F`)
- **Expand / Collapse per File**: Each file group header now has an interactive chevron button to expand or collapse its matches, plus a **Collapse all / Expand all** toggle in the summary bar when multiple files match.
- **Preserved & Auto-Selected Keyword**: Reopening Workspace Search keeps your previous keyword, flags, and results (resetting only when switching workspaces) and highlights (`select()`) the query text so you can immediately type a new query or pick another file.
- **Direct Handoff to In-File Search**: Clicking any matched entry opens the file at that line and automatically populates the custom `Ctrl+F` bar right on the matched occurrence, ready for stepping forward/backward through all matches inside the file.

### 2. Custom In-File Find & Replace (`Ctrl+F` / `Ctrl+H`)
- **Works in Editor, Split & Preview**: Highlights matches via `@codemirror/search` in CodeMirror and `<mark>` overlays in Preview, showing live `i / N` match counts.
- **Fast Arrow Navigation & Replace**: Supports `▲` / `▼` buttons, `ArrowUp` / `ArrowDown` and `Enter` / `Shift+Enter` inside the Find input, `F3` / `Shift+F3`, and **Replace / Replace All** (`Ctrl+H`) in Editor and Split modes.
- **Customizable Shortcuts & Full Localization**: Added `Find in Active Document` (`Ctrl+F`) and `Find & Replace in Document` (`Ctrl+H`) to Settings → Keybindings and Command Palette in both Vietnamese and English.

### 3. Native WebView2 Accelerator Disabling
- Disabled WebView2's built-in browser accelerators (`SetAreBrowserAcceleratorKeysEnabled(false)`) and `devtools` (`"devtools": false`), eliminating the default browser Find overlay and preventing accidental browser reload/DevTools shortcuts without affecting standard clipboard/editing hotkeys.

---

# Release Notes — BookMD v0.2.4

**BookMD v0.2.4** fixes `<br>` line-break loss when pasting rich HTML code snippets from web pages/terminals and removes Chromium/WebView2's unwanted `"tauri.localhost"` URL footer during default PDF exports.

---

## 🎯 Key Fixes & Improvements

### 1. Preserve `<br>` Line Breaks in Pasted Code Blocks
- **Accurate Code Extraction (`tablePaste.ts`)**: Pasting HTML code blocks whose lines are separated by `<br>` elements inside `<pre><code><span>...</span></code></pre>` (such as TryHackMe terminal blocks) or `<div>`/`<p>` line wrappers now preserves every line break in the generated Markdown fenced block instead of merging lines together.
- **Inline Code & Hyphenated Languages**: Inline `<code>` containing `<br>` cleanly inserts spaces between wrapped tokens, and hyphenated language classes such as `language-shell-session` are preserved intact.

### 2. Clean Default PDF Export Without `tauri.localhost` Footer
- **Automatic Default Header/Footer Suppression (`exportPdf.ts`)**: When exporting to PDF with custom Header/Footer disabled (or with only one of Header/Footer enabled, or Cover-Page suppression active), BookMD now emits empty CSS `@page` margin boxes (`content: "";`) so Chromium/WebView2 suppresses its default `"tauri.localhost"` URL footer and automatic page header.

---

# Release Notes — BookMD v0.2.3

**BookMD v0.2.3** introduces a zero-jump persistent multi-tab editor architecture that completely eliminates scrollbar flickering when switching between tabs, alongside an experimental **Customizable PDF Header & Footer** workflow (`ExportPdfModal`) powered by CSS Paged Media (`@page` margin boxes).

---

## 🎯 Key Fixes & Improvements

### 1. Zero-Jump Multi-Tab Editor (`Editor` & `Split` Modes)
- **Persistent Per-Tab CodeMirror Instances**: Switching tabs no longer destroys and recreates `EditorView` from scratch. Each open tab retains its own live CodeMirror instance inside `.editor-column`, preserving 100% of its measured line-wrapping heights, exact scrollbar thumb position, cursor selection, and Undo/Redo history instantaneously on tab switches.
- **Width & Line-Anchored Stability**: Preserved column pixel width when hiding the editor in `Preview` mode and anchored re-measures by top visible character offset (`topVisiblePos`) when toggling between `Editor` (100%) and `Split` (50%) widths.

### 2. Customizable PDF Header & Footer (Experimental Preview)
- **Configure Before Printing (`ExportPdfModal`)**: Triggering PDF Export (`Tools` menu, Command Palette, or `Ctrl+Shift+E`) now opens a clean configuration modal to customize **Header** and **Footer** (Left / Center / Right).
- **Dynamic Placeholders & Styling**: Supports clickable `{title}`, `{date}`, `{workspace}`, `{page}`, and `{pages}` variables (`counter(page)` / `counter(pages)`), divider lines, font size (`8pt–11pt`), text color swatches, cover-page suppression (`@page :first`), and a live mini A4 layout preview.

---

# Release Notes — BookMD v0.2.2

**BookMD v0.2.2** resolves a frustrating editor navigation bug where cursor location and scroll position were only preserved reliably in the Preview pane (Preview mode & Split render side) and lost in the CodeMirror Editor across view mode transitions, tab switches, or reopening files within a session.

---

## 🎯 Key Fixes & Improvements

### 1. True Editor + Preview Cursor & Scroll Persistence Across Modes
- **Preserved CodeMirror Geometry While Hidden**: Replaced `display: none` on inactive `.editor-pane` and `.preview-pane` elements with off-flow `.pane-hidden` visibility styling. Because Chromium no longer collapses `.cm-scroller` to `0×0`, CodeMirror keeps its measured height map and exact scroll offset intact when switching between **Editor**, **Split**, and **Preview**.
- **Measurement-Synchronized Restoration**: Integrated CodeMirror 6 `view.requestMeasure({ write })` restoration across both visibility and `viewMode` (`Editor` ↔ `Split` word-wrap width changes) transitions, restoring exact pixel scroll offset and editor caret focus (`preventScroll: true`).

### 2. Per-File Session Memory (`editorSession.ts`)
- **Remember Last Position for Every File in Session**: Closing a file or switching between tabs (`File A` → `File B` → `File A`) no longer resets CodeMirror to Line 1, Col 1. BookMD now remembers each document's exact cursor selection (`anchor`/`head`), line/column, `editorScrollTop`, and `previewScrollTop` for the entire session (keyed safely per `workspacePath::relativePath` and preserved across renames).
- **Clean Sync with StatusBar & Outline**: Restored cursor positions immediately update the StatusBar and Preview highlight, while stale `targetLine` jumps are isolated so switching tabs never snaps back to an old search/TOC target.

---

# Release Notes — BookMD v0.2.1

**BookMD v0.2.1** is a quality & stability release resolving crisp HiDPI SVG rasterization, cross-workspace tab isolation when opening workspaces with identical folder names/structures, and completing 100% end-to-end localization coverage alongside a restart prompt when switching languages.

---

## 🛠️ Key Fixes & Improvements

### 🖼️ 1. Razor-Sharp HiDPI SVG-to-PNG Conversion
- **Fixed `width="100%"` / Unit Parsing Bug**: Previously, SVG diagrams with `width="100%" height="100%"` and a `viewBox` had `parseFloat("100%")` evaluated as `100px`, skipping `viewBox` extraction and crushing entire diagrams into blurry `100×100` thumbnails. Percentage lengths are now ignored in favor of `viewBox`, and CSS length units (`pt`, `cm`, `mm`, `in`, etc.) are accurately converted to CSS pixels.
- **HiDPI Vector Oversampling**: SVGs are now rasterized at `2.5x–4x` pixel density (up to `3600px`) directly through the browser vector engine with high-quality smoothing enabled, while preserving the logical `width="..."` attribute in Markdown so images look crisp on Windows HiDPI screens and exported PDFs without overflowing the page.

### 📂 2. Reliable Workspace Switching & Tab Isolation
- **Fixed Same-Name / Same-Structure Workspace Collisions**: Switching to another workspace that shares the same folder name or identical file structure (e.g. `test1/readme.md`) previously reused cached tabs from the old workspace because tabs were keyed solely by relative path and not cleared across workspaces.
- **Clean Workspace Boundaries**: BookMD now clears open tabs and image caches on workspace change (prompting safely if any open documents have unsaved edits), scopes tabs and `Editor`/`Preview` identities to canonical `workspacePath`, and fixes sibling folder path-prefix edge cases.

### 🌐 3. 100% Complete Localization & Language Restart Prompt
- **Full Translation Audit**: Translated ~150+ previously hardcoded strings across **Settings** (Image Handling & Keybindings tabs), all **22 Keybinding definitions**, **Backup Tool**, **Image Consolidation**, **Folder Picker**, **Search Modal**, **Tools Dropdown**, **File Tree**, **Preview**, and **Native File/Folder Dialogs**.
- **Eliminated Stale Closures in Preview**: Fixed right-click context menu and code/Mermaid copy button tooltips & toasts in `Preview` that previously stayed frozen in the initial mount language.
- **Restart Prompt on Language Change**: Selecting a different language in Settings now persists the setting immediately and presents a clean prompt (*Restart Now* / *Save All & Restart* / *Later*) so the entire UI can reload consistently.

---

# Release Notes — BookMD v0.2.0

**BookMD v0.2.0** marks a major milestone with the introduction of comprehensive **Multi-Language Support (i18n & Localization)**, featuring **Tiếng Việt (Vietnamese - Default)** and **English** across 100% of the application's interface. Built with a zero-dependency, type-safe architecture, BookMD enables instant switching between Vietnamese and English without application restart, retaining complete fidelity for technical notes, cybersecurity documentation, and markdown editing workflows.

---

## 🚀 Key Highlights & What's New

### 🌐 1. Native Multi-Language Architecture (Vietnamese & English)
- **Zero-Dependency & High-Performance**: Designed without heavy third-party localization libraries. The core i18n engine utilizes a lightweight React Context with typed key schemas, parameter interpolation, and negligible bundle overhead (< 3KB).
- **Compile-Time Type Safety**: 100% type-safe translation keys ensure missing keys or dictionary discrepancies are caught at build time.
- **Seamless One-Click Toggle**: Switch between `🇻🇳 Tiếng Việt` and `🇬🇧 English` with a single click in **Settings > General Settings**. The interface updates instantaneously across all open tabs, panels, and modals.
- **Persistent Preferences**: Language settings are stored in local storage (`bookmd_settings`) and automatically restored upon subsequent launches.

### 🎨 2. Comprehensive 100% UI Localization
Every single UI element, modal, tooltip, notification, and menu is fully translated:
- **Titlebar & Tools**: Workspace brand, search trigger, command palette shortcut, theme switchers, image settings, general settings, and the BookMD Tools menu (Export PDF, Backup, Consolidate Images).
- **Sidebar & Outline (TOC)**: File tree navigation, folder operations, lazy-load indicators, outline filter and line-jump links, and empty state guides.
- **Tab Bar & View Modes**: Tab titles, unsaved badges, tab close actions, and mode toggles (**Editor**, **Split**, **Preview**).
- **Status Bar**: Real-time document status (*Saved / Unsaved*), word counts, cursor position (*Ln X, Col Y*), format info, and version badge (**v0.2.0**).
- **Modals & Dialogs**:
  - **Search Modal**: Match case, whole word, regex controls, file result counts, and line snippets.
  - **Command Palette**: Fully searchable actions in both languages.
  - **Settings Modal**: Detailed descriptions, image naming rule explainers, reference syntax guides, and custom keybinding recorder.
  - **Backup Tool**: Scope selections (*Workspace, Folder, File*), conflict resolution strategies, progress tracking, and success summaries.
  - **Image Consolidation Tool**: Step-by-step image relocation and renaming preview tables.
  - **Image Folder Picker**: Hierarchical directory tree navigation and preset suggestions.
  - **Confirm Delete & Prompt Dialogs**: Safe confirmations with clear system Recycle Bin notes.
- **Editor & Preview Panes**: Context menus, code block & Mermaid copy buttons with localized tooltips and copied confirmations, and clipboard paste notifications.

### 🧪 3. Continuous Quality Assurance & Key Parity Tests
- Added `test/i18n.test.ts` to Vitest test suite, verifying automated parity checks between Vietnamese and English key mappings and validating parameter interpolation.

---

# Release Notes — BookMD v0.1.18

**BookMD v0.1.18** brings critical UX, performance, and process isolation improvements to the SVG image handling pipeline: permanently eliminating the flashing black terminal window on Windows, optimizing network transfer speeds, distinguishing between pure image pastes and rich-text selections with inline icons, and providing immediate visual feedback during remote vector fetches.

---

## 🚀 Key Highlights & What's New

### 🪟 1. Silent Background Vector Fetching (Zero Terminal Flashes)
- **The Problem**: On Windows, spawning `curl.exe` from a GUI process without console flags caused Windows Kernel to spawn `conhost.exe`, flashing a black terminal window on the user's screen during remote image downloads.
- **The Solution**: Configured Win32 `CREATE_NO_WINDOW (0x08000000)` process flags on all backend fetch commands. SVG downloads now execute 100% silently in the background with zero visible console windows.

### ⚡ 2. Compressed CDN Transfers & Fast Connection Timeouts
- **Network Acceleration**: Added `--compressed` HTTP compression and a strict `--connect-timeout 5` to remote vector downloads. SVG payloads transfer faster from international CDNs (such as TryHackMe / CloudFront) while preventing long network stalls.

### 🧠 3. Smart SVG vs Rich Text Paste Discrimination
- **Preserving Rich Text Selections**: Previously, copying a paragraph containing an inline SVG icon (e.g. TryHackMe room descriptions with difficulty icons) caused BookMD to treat the entire clipboard as an image, discarding the text paragraph.
- **Seamless Separation**: BookMD now checks `isStandaloneImageHtml`. Standalone "Copy Image" operations are rasterized into PNGs, while rich-text selections containing inline icons immediately convert to Markdown in 2ms without text loss or network delay.

### 💬 4. Immediate User Feedback on Paste
- Added instant toast feedback (`Đang tải & xử lý hình ảnh vector SVG...`) when a vector image is being retrieved, ensuring the editor never feels frozen or unresponsive.

---

# Release Notes — BookMD v0.1.17

**BookMD v0.1.17** delivers targeted UX refinements across view mode switching, code block interactions, and PDF export quality: preserving editor cursor and scroll state when toggling between Editor, Split, and Preview modes; pinning a sleek, icon-only copy button that never drifts during horizontal scrolling; and ensuring all code blocks in exported PDFs wrap completely without clipping or printing scrollbars.

---

## 🚀 Key Highlights & What's New

### 🎯 1. Persistent Cursor Position & Scroll Offset Across View Modes
- **The Problem**: Previously, switching to Preview mode unmounted the CodeMirror editor instance. Returning to Split or Editor mode re-instantiated the editor at position 0, frustratingly jumping the user back to the top of the document.
- **The Solution**: Both `<Editor>` and `<Preview>` now persist in the DOM and are toggled via visibility rather than unmounting. The active line, character column, text selection, and pixel scroll offsets are 100% preserved when switching between Editor, Split, and Preview modes.

### 📌 2. Pinned, Icon-Only Code Block Copy Button
- **Fixed Drift During Horizontal Scrolling**: Previously, the copy button was nested directly inside the horizontally scrolling `<pre>` element. Scrolling wide code lines caused the button to drag across the text. Now, code blocks are wrapped in a non-scrolling `.code-block-wrapper`, guaranteeing that the copy button stays permanently pinned at the top-right corner.
- **Clean, Icon-Only Design**: Removed the text label "Sao chép" in favor of a sleek, compact square icon button with subtle hover transitions and animated checkmark feedback on copy.

### 📄 3. Flawless PDF Code Block Rendering (Zero Scrollbars, No Clipped Code)
- **The Problem**: In PDF export, code lines exceeding page width caused the browser print engine to print the physical horizontal scrollbar onto the page while clipping the hidden text.
- **The Solution**: Configured PDF export styles with `white-space: pre-wrap !important; word-break: break-all !important; overflow: visible !important;`. Long code lines wrap cleanly and seamlessly across the printable page with no clipping, zero scrollbars, and optimal readability.

---

# Release Notes — BookMD v0.1.16

**BookMD v0.1.16** introduces seamless **Automatic SVG to PNG Image Paste Conversion**, specifically solving the issue where vector images copied from web platforms like **TryHackMe** (or any web page / SVG file) fail to paste into the editor. Pasted SVGs are now automatically converted into crisp PNG images and routed through BookMD's image handling pipeline with automatic naming, folder organization, and file tree synchronization.

---

## 🚀 Key Highlights & What's New

### 🎨 1. Automatic SVG to PNG Conversion on Paste
- **The Problem**: Web platforms like TryHackMe, GitHub, and various documentation sites render diagrams as vector SVGs. When using "Copy Image" in Chromium browsers on an SVG element, the browser does not create a standard bitmap image in the clipboard, but instead places an HTML snippet with an `<img src="...svg">` tag (or inline SVG markup). Previously, BookMD only handled clipboard items with standard image MIME types (`image/png`, `image/jpeg`), ignoring SVG pastes completely.
- **Unified SVG Detection**:
  - Detects HTML containing `<img src="...svg">` references (remote HTTP/HTTPS or `data:image/svg+xml`).
  - Detects inline `<svg>...</svg>` markup in clipboard HTML.
  - Detects raw SVG markup pasted as plain text.
  - Detects SVG file objects (`image/svg+xml` or `.svg` files) pasted directly.

### ⚡ 2. Safe & Reliable Vector Fetching Engine (`image_fetch_svg`)
- **Backend Fetch Fallback**: Added a dedicated Tauri backend command `image_fetch_svg` that uses system `curl` to securely fetch remote SVG content without CORS or client-side webview restrictions.
- **Data URI Decoding**: Automatically parses and decodes both Base64 and percent-encoded SVG data URIs.

### 📐 3. High-Fidelity Canvas Rasterization with `viewBox` Support
- **Full Transparency Preservation**: Renders vector graphics onto an HTML5 Canvas preserving full alpha channel transparency.
- **Smart Dimension Extraction**: Many web SVGs omit explicit `width` and `height` attributes and rely strictly on `viewBox` (e.g., `viewBox="0 0 1200 620"`). BookMD parses the `viewBox` coordinate ratio to automatically assign proper rendering dimensions, preventing clipped or blank canvases.
- **Safe Dimension Clamping**: Restricts excessively huge SVGs to a maximum dimension of 2400px to maintain crisp readability while preventing memory bloat.

### 📁 4. Seamless Integration with BookMD Image Management
- Converted PNGs immediately enter BookMD's existing image pipeline:
  - Saved to the configured `imageDir` (e.g. `images/` adjacent to the document).
  - Automatically numbered and named according to the active `imageNamingBaseDir` setting (e.g. `my_note_1.png`).
  - Automatically inserted into the editor with proper `<img>` syntax and dimension attributes.
  - File tree is instantly refreshed so the new image is immediately visible.

---

# Release Notes — BookMD v0.1.15

**BookMD v0.1.15** brings critical hardening, atomic staging, and path normalization to the **Document Image Consolidation & Standardization Tool**. This release resolves permutation/cyclic renaming collisions, cascading text replacements, duplicate reference deduplication, and Windows OS Error 32 sharing violations.

---

## 🚀 Key Highlights & What's New

### 🛡️ 1. Two-Phase Staged Atomic Renaming (Zero Data Loss)
- **Eliminating Permutation & Cycle Overwrite Collisions**: When reordering images inside a document (e.g., `note_3.png` -> `1`, `note_1.png` -> `2`, `note_2.png` -> `3`), direct in-place operations previously overwrote target files before their original content could be processed.
- **Isolated Staging Area**: BookMD now stages all unique source images into an isolated temporary folder (`.bmd_staging_<uuid>`) before relocating them to their final standardized filenames. This mathematical guarantee completely eliminates in-place file collisions.
- **Move by Default**: Changed default operation mode from Copy to **Move (Di chuyển)** to prevent duplicate file clutter and prevent disk space exhaustion.

### 🔍 2. Reverse-Offset Markdown Text Replacement (Zero Cascading Clashes)
- **Exact Span Slicing**: Replaced naive sequential string `.replace()` with exact reverse-order byte offset replacement (`replace_range`).
- **No More Identical Index Bugs**: Previously, replacing `note_3.png` with `note_1.png` caused subsequent passes to inadvertently replace the newly placed `note_1.png` again, leading to catastrophic `3 3 3` or `1` cascades. With reverse-span slicing from document bottom to top, earlier character positions remain completely stable and untouched.

### 🔄 3. Smart Deduplication for Repeated Image References
- **Unified Naming for Shared Assets**: When an image is referenced multiple times in the same document (e.g., a diagram or logo appearing in multiple sections), BookMD assigns the exact same standardized target filename to every occurrence without incrementing the numeric sequence counter or generating redundant copies on disk.

### 🪟 4. Windows Path Normalization & OS Error 32 Fixes
- **UNC Extended Path (`\\?\`) Stripping**: Fixed path difference calculations where Windows canonical paths prepended with `\\?\` generated erroneous relative paths like `../../../../../../C:/...`. All relative links now resolve to clean paths like `images/note_1.png`.
- **Self-Copy Sharing Violation Prevention**: Added `paths_are_same_file` check to bypass redundant file I/O when an image is already in place with the target name, preventing Windows `ERROR_SHARING_VIOLATION (os error 32)`.
- **Retry Backoff Mechanism**: Added automatic retries for file locks and transient filesystem delays.

---

# Release Notes — BookMD v0.1.14

**BookMD v0.1.14** introduces the **Document Image Consolidation & Standardization Tool (`ConsolidateImagesModal`)**, resolving scattered and inconsistently named images in Markdown documents by gathering them into a standardized folder with uniform sequential naming (`<stem>_1.png`, `<stem>_2.png`, etc.) and automatically synchronizing the document's references in real-time.

---

## 🚀 Key Highlights & What's New

### 🖼️ 1. Document Image Consolidation & Standardization
- **The Problem**: When drafting technical notes over extended periods or importing notes from multiple tools, images often end up scattered across arbitrary folders (e.g. `assets/`, `../temp/`, downloads) with irregular names (e.g. `screenshot123.png`, `pasted_img.png`, `diagram.jpg`).
- **Automatic Document Scanning**: Scans the currently edited Markdown document and parses all image references across both Markdown `![alt](path)` and HTML `<img src="..." />` tags in exact document order.
- **Smart Path Verification**: Automatically verifies each image's existence on disk and skips missing paths or remote web URLs (`http://`, `https://`, `data:image/`).
- **2 Flexible Target Folder Options**:
  - **Option 1 (Default)**: Automatically places all images into your configured image directory (`images/` located right next to the current Markdown document).
  - **Option 2 (Custom Folder)**: Select any custom directory via a native OS directory picker.
- **Sequential Standardized Naming (`<stem>_N.<ext>`)**:
  - Automatically numbers and renames images sequentially (e.g. `note_1.png`, `note_2.jpg`) according to your document name and active Naming Base Directory setting.
  - Displays the active Naming Base rule in a read-only informational badge so you always know how file stems are derived.
- **Interactive Live Preview Table**:
  - Inspect all detected images before taking action: see source paths, target standardized names/locations, and status badges (Ready, Already in place, Missing - Skipped, Online - Skipped).
- **Safe Execution & Document Synchronization**:
  - Safely copies (default) or moves images to the target folder.
  - Automatically updates the Markdown text in the editor, replacing old paths with the new standardized relative paths so all images render seamlessly without broken links.

### 🛠️ 2. Expanded Tools Menu Integration
- Directly accessible from the **Tools (Công cụ)** dropdown in the titlebar alongside **Xuất PDF** and **Sao lưu Dữ liệu (Backup Tool)**.
- Integrated into the **Command Palette** (`Ctrl+Shift+P` -> *Đồng bộ & Tổ chức lại ảnh trong tài liệu*).

---

# Release Notes — BookMD v0.1.13

**BookMD v0.1.13** introduces an **Integrated Backup Tool (`BackupModal`)** for comprehensive data protection (supporting 3 flexible backup scopes, smart duplicate name handling, and recursive loop guards), alongside a newly redesigned **Tools Dropdown Menu** in the titlebar uniting PDF export, backup utilities, and future tools.

---

## 🚀 Key Highlights & What's New

### 💾 1. Integrated Backup Tool for Bulletproof Data Safety
- **3 Flexible Backup Scopes**:
  - **Entire Workspace**: Quickly copy and clone your entire open workspace to a separate backup folder.
  - **Selected Folder**: Choose any specific subfolder or directory on your system via a native folder picker dialog.
  - **Selected File**: Back up individual Markdown documents or configuration files (defaults to your actively open note).
- **Customizable Destination Folder**:
  - Save backups to any local directory, secondary drive, external USB, or cloud-synced storage folder.
  - The destination path is remembered in `localStorage` for effortless recurring backups.
- **Smart Duplicate Name Collision Handling**:
  - `auto_rename` (Default & Recommended): Automatically increments names (`name (1).md`, `name (2).md`, or `Folder (1)`) so previous backups are never overwritten or lost.
  - `timestamp`: Automatically tags copies with precision timestamps (`_YYYYMMDD_HHMMSS`).
  - `overwrite`: Optional in-place overwrite mode for users who desire fixed single-copy mirroring.
- **Recursive Infinite-Loop Protection**:
  - Prevents disaster scenarios where a backup directory is mistakenly chosen inside the source directory, automatically detecting and preventing infinite recursive copies.
- **Fast Build Exclusions**:
  - Automatically skips bulky build and cache directories (`node_modules`, `target`, `dist`, `.git`, `venv`, etc.) by default, ensuring backups finish in milliseconds.
- **Instant Result Verification**:
  - Directly open the backup destination in Windows Explorer / OS file manager with 1-click ("Mở thư mục sao lưu"), or copy the absolute destination path to clipboard.

### 🛠️ 2. Unified "Tools" Dropdown in Titlebar
- **Extensible Tools Hub**: Replaced the single "Xuất PDF" button with a modern, extensible **Tools (Công cụ)** dropdown menu.
- **Centralized Utilities**: Houses both **Xuất PDF** and the new **Sao lưu Dữ liệu (Backup Tool)** with clear icons, action titles, and descriptive subtitles.
- **Future-Ready**: Built as an extensible component, allowing new developer utilities to be added seamlessly in future updates.

---

# Release Notes — BookMD v0.1.12

**BookMD v0.1.12** delivers critical data-safety and stability upgrades: introducing a **Mandatory User Confirmation Modal for File & Folder Deletions** (preventing accidental document loss with default Cancel focus and OS Recycle Bin safety), and resolving the **Vanishing Subfolder / Children Bug** in On-Demand Lazy Directory Expansion during background filesystem watcher refreshes.

---

## 🚀 Key Highlights & Critical Fixes

### 🛡️ 1. Mandatory User Confirmation Modal for File & Folder Deletion
- **Zero Accidental Deletions**: In previous versions, deletion relied on browser-native confirmation prompts (`window.confirm`), which could be dismissed or triggered unintentionally. BookMD v0.1.12 introduces an explicit, high-visibility confirmation modal (`ConfirmDeleteModal`) that requires conscious user intent before any file or directory is deleted.
- **Fail-Safe Focus Architecture**: When the modal opens, focus is automatically pinned to the **"Hủy bỏ" (Cancel)** button. Pressing `Enter` or `Space` safely aborts the deletion rather than executing it.
- **Instant Escape / Outside Dismissal**: Pressing the `Escape` key or clicking outside the dialog immediately closes the modal without performing any action.
- **Clear Metadata & Warning**: The modal displays the item's target path and type icon. When deleting a directory, a clear warning indicates that all nested subfolders and files will be removed.
- **Safe Trash Mechanism**: BookMD utilizes OS-native trash management (`trash::delete`). Deleted items are moved to your operating system's **Recycle Bin (Thùng rác)** rather than permanently erased, allowing immediate restoration if an item is ever deleted by mistake.

### 🌲 2. Fixed Disappearing Children in On-Demand Lazy Directory Expansion
- **The Bug**: After v0.1.11 introduced On-Demand Lazy Directory Expansion (loading directory depth 1 on initial load to achieve sub-5ms opening times on massive codebases), users noticed that folders expanded in the sidebar explorer would suddenly lose their child files when interacting with files outside BookMD (e.g. in Windows Explorer, Git CLI) or during automatic saving. Users had to collapse and re-expand the folder to bring them back.
- **The Root Cause**: Background filesystem watcher events (`fs-change`) triggered a tree reload using a shallow 1-depth scan from the backend. Setting this shallow tree into component state inadvertently overwrote loaded children for all subfolders at depth $\ge 2$ with `null`.
- **Deep Tree Reconciliation (`mergeTreePreservingChildren`)**: BookMD now performs deep tree reconciliation during every tree refresh, preserving all loaded child arrays and node states across updates.
- **Automatic Multi-Level Re-hydration**: Every background watcher update queries and re-hydrates child files for all actively open folders (`expandedFolders`), keeping your working context completely intact.
- **Auto-Healing Lazy Loader**: If any expanded tree node is rendered without its children populated, it automatically invokes an asynchronous background load without toggling or collapsing the folder.
- **Workspace State Persistence**: Your expanded folder paths are remembered in `localStorage` across application reloads for each workspace.

---

# Release Notes — BookMD v0.1.11

**BookMD v0.1.11** resolves a critical performance bottleneck when opening large folders and complex codebases, introducing **Instant Workspace Opening & On-Demand Lazy Directory Expansion** (matching VS Code's architecture) to reduce opening times from 10+ minutes down to **1 to 5 milliseconds** with 0% idle CPU usage.

---

## 🚀 Key Highlights & Critical Fixes

### ⚡ 1. Instant Workspace Opening & On-Demand Lazy Directory Expansion
- **The Problem**: Previously, BookMD used an unbounded, recursive directory crawler that scanned every single subfolder down to infinite depth upon opening a workspace. For projects containing deep trees or massive file collections (e.g. Android APK decompilations, embedded JREs, Rust `target/`, Python `venv/`, Node `node_modules/`), BookMD would freeze into a "Not Responding" state for over 10 minutes while pinning an entire CPU core.
- **The Solution**: BookMD now adopts the proven architectural model of modern IDEs like VS Code:
  - **Lightning-Fast Initial Open**: Opening a workspace scans only the root directory and immediate top-level items in **1 to 5 milliseconds**.
  - **On-Demand Lazy Expansion**: Subdirectories are deferred and loaded asynchronously only when the user explicitly clicks on them in the file explorer sidebar.
  - **Infinite Scale**: Opening workspaces with hundreds of thousands or millions of files is now completely instantaneous and smooth.

### 🛡️ 2. Comprehensive Ignore Filters & Safety Limits
- **Built-In Ignore Rules**: Automatically skips traversing and indexing heavy non-source directories, including `node_modules`, `target`, `dist`, `build`, `bin`, `obj`, `venv`, `.venv`, `env`, `__pycache__`, `.gradle`, `.idea`, `.vscode`, `.cache`, and all hidden directories (`.*`).
- **Filesystem Watcher Debouncing & Filtering**: The background file change watcher now ignores events originating inside excluded folders, preventing watcher queue flooding when background compilers or decompilation tools are active.
- **Fail-Safe Entry Bounds**: Added hard safety caps (2,000 items per directory, 15,000 files per full workspace search) ensuring BookMD never hangs or exhausts memory on unusual filesystem structures.

---

# Release Notes — BookMD v0.1.10

**BookMD v0.1.10** introduces native **Mermaid.js Diagram Rendering** (supporting flowcharts, sequence diagrams, class diagrams, state machines, and ER models directly inside the live preview pane and PDF exports), and enhances **Table Clipboard Paste** by preserving bold, italic, inline code, links, and line breaks within table cells.

---

## 🚀 Key Highlights & What's New

### 📊 1. Native Mermaid.js Diagram Rendering (```mermaid)
- **Interactive Visual Diagrams**: Write code blocks with ```` ```mermaid ```` and BookMD will instantly render them as crisp SVG diagrams:
  ```markdown
  \`\`\`mermaid
  graph TD
      A[Client Request] --> B{Router / Gateway}
      B -->|Authenticated| C[BookMD Core Engine]
      B -->|Public| D[Static Asset Server]
      C --> E[Local Filesystem]
  \`\`\`
  ```
- **Broad Diagram Support**: Seamlessly renders flowcharts (`graph` / `flowchart`), sequence diagrams, state diagrams, entity-relationship diagrams, class diagrams, Gantt charts, git graphs, and mindmaps.
- **Flicker-Free DOM Reconciliation**: Built directly into BookMD's `morphdom` reconciliation pipeline. When typing elsewhere in your document, already rendered Mermaid diagrams are cached in memory and stay completely stable with zero flickering or re-renders.
- **Theme-Synchronized Rendering**: Automatically synchronizes diagram themes with BookMD's Dark and Light modes.
- **Quick Diagram Copy**: Added a 1-click "Sao chép" (Copy) button on hover and a right-click context menu option to instantly copy the raw Mermaid source code.
- **Offline & Zero-Latency**: All rendering runs 100% locally on your machine without external web connections.
- **PDF Vector Export**: Mermaid diagrams are automatically rendered and embedded as scalable vector SVGs when exporting documents to PDF.

### 📋 2. Preserved Formatting Inside Pasted Table Cells
- **Zero Data Loss in Table Cells**: Previously, copying tables from web pages, Word, or Google Docs stripped formatting within cells down to raw text. BookMD v0.1.10 faithfully preserves and converts inline styles inside each cell:
  - **Bold & Strong**: `<b>` and `<strong>` are preserved as `**text**`.
  - **Italic & Emphasis**: `<i>` and `<em>` are preserved as `*text*`.
  - **Inline Code**: `<code>`, `<kbd>`, and `<tt>` are preserved as `` `code` ``.
  - **Hyperlinks**: `<a href="...">` are converted to `[text](url)`.
  - **Strikethrough**: `<s>`, `<del>`, and `<strike>` are converted to `~~text~~`.
  - **Line Breaks & Paragraphs**: `<br>` and multi-paragraph cells are cleanly separated without breaking table row syntax.
  - **Smart Pipe Escaping**: Literal pipe characters `|` inside cell text or code are automatically escaped as `\|` to preserve Markdown column alignments.

---

# Release Notes — BookMD v0.1.9

**BookMD v0.1.9** introduces full **Rich-Text to Markdown Clipboard Conversion** (automatically formatting bold, italic, inline code, code blocks, blockquotes, headings, links, and nested lists from copied web pages, Word, or Google Docs), and redesigns **Settings Explanations** with clean, compact collapsible callout details.

---

## 🚀 Key Highlights & What's New

### 📝 1. Rich-Text to Markdown Clipboard Paste
- **Full Formatting Recognition**: Copying formatted text from web pages, Google Docs, Microsoft Word, Notion, or ChatGPT and pasting directly into BookMD instantly translates into clean Markdown:
  - **Bold & Italic**: `**bold**`, `*italic*`, and combined `***bold italic***` (with smart whitespace boundary preservation).
  - **Inline Code & Code Blocks**: `` `inline code` `` and fenced code blocks with detected language tags (```ts).
  - **Headings**: Automatically maps `<h1>` through `<h6>` to `#` through `######`.
  - **Blockquotes**: Converts `<blockquote>` into clean single-prefixed Markdown quotes (`> quote`).
  - **Links**: Converts `<a href="...">` to `[text](url)`.
  - **Lists**: Formats both unordered (`- `) and numbered lists (`1. `), preserving nested indentation levels.
  - **Strikethrough**: Converts `<s>`, `<del>`, and `<strike>` to `~~text~~`.
  - **Tables**: Seamlessly handles tables from HTML or TSV spreadsheets.
- **Developer-Friendly Filtering**: Detects internal VS Code editor copies to preserve raw code formatting without injecting unwanted styling tokens.

### 🎨 2. Collapsible Settings UI with Elegant Details
- **De-cluttered Settings Panel**: Replaced lengthy explanation paragraphs in Image Handling with a crisp 1-line summary and a modern collapsible disclosure (`▸ Xem chi tiết cách hoạt động`).
- **Interactive Callout Cards**: Clicking reveals an indented, softly-bordered callout box detailing the naming formulas, custom overrides, and session-scoped persistence rules.

---

# Release Notes — BookMD v0.1.8

**BookMD v0.1.8** brings a dedicated **Open Workspace Button** in the titlebar, introduces automatic **Smart Table Paste to Markdown** (converting Excel, Google Sheets, Word, and web tables into clean markdown tables), defaults **Image Naming** directly to the active document name without folder prefixes, and adds a persistent **Version Indicator** in the bottom status bar.

---

## 🚀 Key Highlights & What's New

### 📂 1. Dedicated Open Workspace Button in Titlebar
- **One-Click Workspace Access**: Previously, opening a new workspace required clicking the BookMD brand title in the top-left corner, which was not immediately obvious.
- **Visual Button Placement**: Added an explicit folder button (`FolderOpenIcon` — *Mở thư mục / Workspace... Ctrl+Shift+W*) directly next to the open Markdown file icon in the titlebar.

### 📊 2. Smart Table Paste to Markdown (Excel, Sheets, Web & TSV)
- **Automatic Table Recognition**: Copying tables from web browsers, Microsoft Excel, Google Sheets, Microsoft Word, or raw TSV automatically converts into formatted GitHub Markdown tables:
  ```markdown
  | Product Name | Price (USD) | Quantity |
  | --- | --- | --- |
  | Laptop Pro | 1200 | 5 |
  | Mechanical Keyboard | 150 | 12 |
  ```
- **Strictly Scoped to Tables**: Intentionally extracts cell text content without converting bold, italic, or font styles into markdown formatting tokens, keeping your tables crisp, clean, and bug-free.
- **Preserves Markdown Integrity**: Standard rich-text paragraphs without tables paste as normal text without unwanted side effects.

### 🖼️ 3. Document-First Image Naming (Naming Base Directory)
- **Document-First Default**: Pasting images now defaults to naming files directly after the Markdown document being written (e.g. `note_1.png` or `docker_1.png`), instead of prepending the entire workspace directory hierarchy.
- **Configurable When Needed**: Setting the Naming Base Directory to `/` (Workspace Root) in Settings still allows prepending full workspace folder paths when desired.

### 🏷️ 4. Status Bar Version Indicator
- **Always Visible**: Added a clean version badge (`v0.1.8`) at the bottom-right corner of the status bar so you always know which version of BookMD you are running.

---

# Release Notes — BookMD v0.1.7

**BookMD v0.1.7** introduces full native **Markdown Footnotes** support (`[^1]` & `[^1]: ...`), enables fluent **Tab Indentation** in the CodeMirror editor, switches the italic shortcut to **`Ctrl+Shift+I`**, and redesigns **Image Directory Management** to default directly to an `images/` folder next to the active document with clean session-scoped isolation across workspaces.

---

## 🚀 Key Highlights & What's New

### 📝 1. Fluent Tab Indentation in Editor (Cách dòng & Thụt lề)
- **Natural Tab Key Navigation**: Previously, pressing `Tab` inside CodeMirror trapped focus navigation and failed to indent text.
- **Context-Aware Indentation**:
  - **Start of Line / Empty Whitespace**: Indents the line cleanly by standard indent units (`indentMore`), making paragraph indentation and nested markdown lists effortless.
  - **Selected Text / Multi-Line**: Indents all selected lines with `Tab` and unindents with `Shift+Tab` (`indentLess`).
  - **Mid-Line Cursor**: Inserts clean spacing at the exact cursor position without shifting earlier content.

### 🔖 2. Markdown Footnotes Support ([^1] & [^1]: ...)
- **Standard Footnote Syntax**: Write numbered or named footnotes effortlessly in any document:
  ```markdown
  Here is a technical claim[^1] supported by source documentation[^rfc].

  [^1]: Official specification reference.
  [^rfc]: RFC 9110 HTTP Semantics.
  ```
- **Bidirectional Smooth Scrolling**: Click any footnote superscript `[1]` to jump directly to the footnote definition; click the back-reference arrow `↩︎` to return directly to the citation.
- **Dark & Light Mode Polish**: Clean typography with subtle separation lines, hover highlights, and styled superscripts.
- **A4 PDF Export**: Footnotes are styled cleanly at the bottom of exported print documents.

### 🖼️ 3. Document-Local Image Directory & Session Isolation
- **Document-Relative Image Folder**: When pasting or adding images, images are now saved into an `images/` folder located directly inside the directory of the Markdown file being edited (rather than being dumped at the workspace root `assets/images/`).
- **Session-Scoped Settings**: Image directory and naming base directory configurations are now strictly session-scoped. Switching to another workspace or restarting BookMD cleanly resets them to defaults, preventing accidental leaks between projects.
- **Clarified Settings Guidance**: Settings UI now features clear annotations, updated placeholders, and notes explaining session lifetime.

### ⌨️ 4. Reliable Italic Shortcut (`Ctrl+Shift+I`)
- **Resolved Key Conflict**: Replaced the previous `Ctrl+I` default shortcut with `Ctrl+Shift+I` to circumvent WebView/browser accelerator interference, with seamless fallback compatibility for legacy key maps.

---

# Release Notes — BookMD v0.1.6

**BookMD v0.1.6** brings flicker-free typing with **DOM Reconciliation (morphdom)** that eliminates image re-rendering while editing, full support for **KaTeX LaTeX Math Expressions** (both inline `$math$` and block `$$math$$`), and resolves **Vietnamese and Unicode diacritic heading anchor links** for seamless in-document navigation.

---

## 🚀 What's New & Improvements (Changelog)

### ⚡ Flicker-Free Image Stability via DOM Reconciliation (morphdom)
- **Eliminated Image Re-rendering & Flashing**: Fixed the frustrating issue where typing characters anywhere in the editor caused all images in the preview pane to flash, reload, and jitter.
- **Smart Element Morphing**: Powered by `morphdom`, BookMD now surgically patches only the changed text nodes and blocks in the preview DOM while preserving existing, decoded `<img>` elements intact.
- **Persistent Asset State**: Loaded images, IPC fallbacks, and scroll positions remain completely stable in memory while you write.

### 📐 KaTeX LaTeX Math Expressions ($math$ and $$math$$)
- **Inline Math**: Type `$E = mc^2$` or `$\\alpha + \\beta = \\gamma$` within any sentence to render crisp, typography-grade inline formulas.
- **Block Display Math**: Use `$$` delimiters on single lines or multi-line blocks:
  ```markdown
  $$
  \sum_{i=1}^{n} i = \frac{n(n+1)}{2}
  $$
  ```
- **Fast, Offline & Self-Contained**: KaTeX renders instantaneously without external network requests or latency.
- **PDF Export Support**: Math formulas are seamlessly included and styled when exporting documents to A4 PDF.

### 🇻🇳 Vietnamese & Unicode Diacritics Heading Anchor Links
- **Full Diacritic & Accent Support**: Resolved the issue where anchor links with Vietnamese text (e.g. `[Môi trường Phân tích & Quy trình Tái lập Độc lập](#1-môi-trường-phân-tích--quy-trình-tái-lập-độc-lập)`) failed to navigate to the target section.
- **Unicode-Aware Slug Generation**: Headings now receive clean slugs preserving Unicode letters (`\p{L}`) across all languages (Vietnamese diacritics like `ô`, `ơ`, `ư`, `á`, `đ`, etc.) while removing punctuation and formatting tokens.
- **Multi-Level Anchor Matching**: The anchor navigation engine handles URI-encoded links, accented slugs, unaccented variants, and multi-hyphen conventions, ensuring table-of-contents links always navigate smoothly.

---

# Release Notes — BookMD v0.1.5

**BookMD v0.1.5** introduces an interactive **Hierarchical Directory Tree Picker** for image folders, a comprehensive **Custom Keybinding System** with real-time shortcut recording, and fixes the Table of Contents navigation in Preview mode to preserve view mode while zooming to target sections.

---

## 🚀 What's New & Improvements (Changelog)

### 🌲 Interactive Hierarchical Directory Tree Picker
- **True Tree View Selection**: Replaced the previous flat list with an intuitive, expandable/collapsible directory tree structure.
- **Visual Depth & Controls**: Clearly displays nested folders with indentation, animated chevron toggles, subfolder count badges, and full path hints.
- **Smart Auto-Expansion & Search Filtering**: Searching folders in the tree automatically highlights matches and unfolds ancestor directories.
- **Bulk Navigation Controls**: Added "Mở rộng tất cả (Expand All)" and "Thu gọn (Collapse All)" actions to effortlessly browse deep workspace trees.
- **Dedicated Root Workspace Selector**: When selecting the image naming base directory, a dedicated Root node allows easily configuring naming to start from top-level workspace subfolders.
- **Subfolder Creator & Quick Presets**: Quickly create new subfolders directly in the tree view or jump using preset pills (`img`, `assets/images`, etc.).

### ⌨️ Comprehensive Keybinding Customization System
- **Dedicated Keybindings Tab**: Added a brand-new **"Phím tắt (Keybindings)"** tab in Settings with real-time search, category grouping, and reset buttons.
- **Markdown Formatting Shortcuts**:
  - **In đậm (Bold)**: `Ctrl+B` (wraps or unwraps `**...**`)
  - **Mã nội dòng (Inline Code)**: `Ctrl+\`` (wraps or unwraps `` `...` ``)
  - **In nghiêng (Italic)**: `Ctrl+I` (`*...*`)
  - **Khối mã nguồn (Code Block)**: `Ctrl+Shift+C` (```` ```...``` ````)
  - **Gạch ngang (Strikethrough)**: `Ctrl+Shift+X` (`~~...~~`)
  - **Chèn liên kết (Link)**: `Ctrl+K` (`[text](url)`)
  - **Tiêu đề (Headings H1-H3)**: `Ctrl+1`, `Ctrl+2`, `Ctrl+3`
  - **Khối trích dẫn (Blockquote)**: `Ctrl+Shift+Q` (`> `)
  - **Danh sách (Lists)**: Bullet (`Ctrl+Shift+U`), Numbered (`Ctrl+Shift+O`), Task List with checkboxes (`Ctrl+Shift+T`)
- **System & Navigation Shortcuts**:
  - **Lưu file**: `Ctrl+S`
  - **Mở file Markdown**: `Ctrl+O`
  - **Mở thư mục Workspace**: `Ctrl+Shift+W`
  - **Đóng/mở Sidebar**: `Ctrl+Shift+B` (moved from `Ctrl+B` to avoid conflict with Bold)
  - **Bật/tắt Mục lục (TOC)**: `Ctrl+Shift+M`
  - **Tìm kiếm Workspace**: `Ctrl+Shift+F`
  - **Bảng lệnh nhanh (Command Palette)**: `Ctrl+Shift+P`
  - **Chuyển chế độ xem (Editor/Split/Preview)**: `Ctrl+\`
  - **Xuất PDF A4**: `Ctrl+Shift+E`
- **Interactive Shortcut Recording**: Click on any shortcut badge, press your desired key combination, and BookMD instantly validates, maps, and persists it. Press `Escape` to cancel.
- **Dynamic Synchronization**: Customized keybindings immediately propagate across the CodeMirror editor, Command Palette badges, and global shortcuts.

### 🎯 Preview Mode Table of Contents (TOC) Navigation Fix
- **Preserved Preview View Mode**: Resolved the issue where clicking any heading in the TOC while in Preview mode forcefully switched the application into Split mode.
- **Smooth Section Scroll & Focus**: Navigating headings in Preview mode now remains strictly in Preview mode, smoothly scrolling to the header and illuminating it with active section zoom feedback.

---

# Release Notes — BookMD v0.1.4

**BookMD v0.1.4** delivers our signature, brand-defining **Advanced Image Handling System** with hierarchical hyphenated naming formulas, naming base directory selection, relative vs. absolute reference options, and a quick-access header button. It also brings full text selection & copy support in the Markdown Preview pane, balanced blockquote layout, and refined debounced auto-save controls.

---

## 🚀 What's New & Improvements (Changelog)

### 🖼️ Advanced Image Handling System (Signature Feature)
- **Hierarchical Hyphenated Naming Convention**:
  - Image assets are now systematically named using the clean, predictable formula:  
    `<subfolder>-<subfolder>-...-<document-name>_<index>.<extension>`
  - If a Markdown file is directly under the workspace or selected base folder, it cleanly names as:  
    `<document-name>_<index>.<extension>`
  - Image numbers strictly increment per document (`_1.png`, `_2.png`, etc.) avoiding collision across files.
- **Custom Naming Base Directory**:
  - Added a dedicated setting allowing users to select which folder hierarchy naming starts from downwards.
  - Ideal for monorepos or multi-topic workspaces (e.g., folders previously opened as standalone workspaces) where you want image names scoped under that sub-folder rather than the global workspace root.
- **Relative vs. Absolute Reference Syntax**:
  - Configurable in Settings: choose between **Relative Paths** (default, e.g. `../../assets/images/...`) for maximal portable markdown notes across GitHub/Obsidian/MarkText, or **Absolute Paths** (e.g. `C:/PROJECT/...`).
- **Dedicated Image Handling Titlebar Icon & Settings Tab**:
  - Added a dedicated **Image Handling** button (`ImageIcon`) right next to the Settings button in the top titlebar for instant 1-click access.
  - Reorganized the Settings Modal into clean tabs: **"Xử lý hình ảnh (Image Handling)"** and **"Cài đặt chung (General)"**, complete with interactive folder pickers, folder creation, and live naming formula demonstrations.

### 📝 Full Text Selection & Copy in Preview Pane
- **I-Beam Cursor & Native Text Selection**: Enabled `user-select: text` and `cursor: text` across all rendered markdown preview elements (headings, body paragraphs, tables, blockquotes, lists).
- **One-Click Code Block Copying**: Code fences now include a quick-copy icon button with visual confirmation.
- **Context Menu Integration**: Right-clicking selected text within the preview pane allows quick copying to the system clipboard.

### 💬 Refined Blockquote Callout Styling
- Fixed vertical alignment and text offset in Markdown blockquotes.
- Quote identifier bars and callout tags are cleanly proportioned and vertically centered, keeping focus directly on quoted text.

### ⚡ Debounced Auto-Save & Clean Notifications
- **Debounced Auto-Save Engine**: Auto-save now operates on a reliable debounce timer, eliminating rapid-fire saves during fast typing.
- **Configurable Auto-Save Interval**: Added customizable auto-save interval settings in milliseconds.
- **Single Save Notification**: Eliminated duplicate "Lưu file thành công" toast notifications when saving manually (`Ctrl+S`).

---

# Release Notes — BookMD v0.1.3

**BookMD v0.1.3** introduces seamless single-file opening via Windows Explorer and CLI, native multithreaded workspace search with 3-line context snippets, smart image dimensions on paste and auto-transformation, a dedicated New Folder button with custom Prompt modals, and isolated A4 PDF export with UI cleanups.

---

## 🚀 What's New & Bug Fixes (Changelog)

### 📄 Seamless Single-File Opening & Single-Instance Coordination
- **File Association & CLI Launch**: Resolved the issue where double-clicking a `.md` file in Windows Explorer or launching via command line (`bookmd path/to/file.md`) would ignore the target file and open the previously stored workspace. BookMD now detects launch arguments immediately and opens the requested document.
- **Smart Workspace Adoption**: Opening a document outside the active workspace automatically sets its parent directory as the workspace root. Sibling notes and relative image folders (`assets/`, `img/`) work right out of the box. If the file already belongs to the current workspace, it opens directly into a new tab without reloading the tree.
- **Single-Instance IPC Coordination**: Integrated `tauri-plugin-single-instance`. Launching a document while BookMD is already running automatically focuses the existing window and opens the file in a new tab without creating duplicate app processes.
- **Drag & Drop Support**: Drag and drop any `.md` file onto the BookMD window to open it instantly.
- **Dedicated Open File Actions**: Added `Ctrl+O` keyboard shortcut, top titlebar button, Command Palette command, and Welcome screen buttons for opening single Markdown files.

### 🔎 Native Ripgrep Workspace Search with 3-Line Context
- **Rust-Powered Fast Search**: High-performance multi-threaded text search across the entire workspace.
- **3-Line Context Snippets**: Search results display total matches and are organized per file, showing 1 line before, the matching line with highlighted search keywords, and 1 line after.
- **Smooth Modal Scrolling**: Fixed search result scrolling container height, mousewheel event forwarding, persistent custom scrollbars, and keyboard arrow navigation.

### 🖼️ Natural Image Dimensions & Markdown Syntax Auto-Transform
- **Auto-Measured Width on Paste**: Pasting images from clipboard saves the asset and generates standard `<img src="..." title="" alt="" width="N"/>` tags with the image's natural dimensions automatically computed.
- **Instant Syntax Transformation**: Typing markdown image syntax `![alt](url)` automatically converts into clean `<img .../>` tags as soon as the closing parenthesis `)` is completed.

### 📁 Sidebar Enhancements & Modern Prompt Modals
- **Dedicated New Folder Button**: Added a dedicated "New Folder" button alongside "New File" in the FileTree toolbar.
- **Custom `PromptModal` UI**: Replaced native browser `window.prompt()` popups with a modern, glassmorphic modal dialog with OS filename validation (preventing forbidden characters `< > : " / \ | ? *`), smart filename selection excluding `.md` extensions, and Enter/Esc keyboard shortcuts.
- **Full Sidebar Collapse (0px)**: Removed duplicate sidebar collapse buttons. Toggling sidebar (`Ctrl+B` or top-left titlebar button) now completely collapses the sidebar to 0px width, maximizing editor and preview space.

### 🖨️ Isolated A4 PDF Export & Cancel Fix
- **Isolated Iframe Printing**: Documents are rendered into a dedicated, print-optimized A4 layout inside an isolated iframe, ensuring zero BookMD IDE chrome appears in the printed PDF. Full support for Vietnamese UTF-8 typography, code blocks, tables, and images.
- **Cancel Dialog Fix**: Fixed an issue where canceling the print dialog required pressing Cancel twice due to uncancelled fallback timers. Printing is now strictly guarded to trigger once.

---

# Release Notes — BookMD v0.1.2

**BookMD v0.1.2** introduces synchronized split-mode zoom & focus, secure external link handling via the OS default browser, and eliminates initial workspace load errors on fresh installations.

---

## 🚀 What's New & Bug Fixes (Changelog)

### 🧭 Resilient Workspace Startup & Clean Onboarding
- **Zero-Error First Launch**: Removed hardcoded developer workspace paths that previously triggered `FILE NOT FOUND (os error 2)` alerts on machines without `c:\PROJECT\BookMD`.
- **Smart Workspace Persistence**: Persists the active workspace path in `localStorage` and smoothly restores it on startup. If a previously opened folder was moved or deleted, BookMD gracefully resets and shows the Welcome screen without popping up alarming error toasts.
- **Clean Fallback Prompts**: Cleaned up internal dialog fallbacks to prevent pre-filling local paths.

### 🌐 Secure External Link Delegation (No WebView Hijacking)
- **Default OS Browser Delegation**: Fixed a critical WebView behavior where clicking markdown or HTML links (`http://`, `https://`, `mailto:`, `tel:`) would navigate the app WebView itself away to that website. External links now open seamlessly in your system's default browser (Chrome, Edge, Firefox, etc.) via `@tauri-apps/plugin-opener`.
- **In-Document Heading Jump**: Clicking anchor links (`#section-anchor`) smoothly scrolls to the exact heading within the preview pane. Headings automatically receive normalized anchor slug IDs.
- **Relative Document Navigation**: Clicking relative links pointing to other markdown files (e.g., `[Overview](guide.md)`) automatically opens them into an active editor tab.

### 🔍 Split-Mode Synchronized Focus & Section Zoom
- **Source-Line Mapping**: Markdown block tokens (paragraphs, headings, lists, code fences) are mapped in real time to their corresponding line numbers in CodeMirror.
- **Active Section Auto-Focus & Smooth Scroll**: In Split View (`Editor + Preview`), as you type or navigate lines in the editor, the Preview pane automatically centers on the active section being written.
- **Visual Zoom Feedback**: The active section in the Preview is highlighted with a subtle magnification (`transform: scale(1.006)`), an accent indicator bar, and ambient illumination, making it immediately clear where you are editing.
- **Jitter Prevention**: Smart viewport detection avoids unnecessary scroll jumps while typing continuously within the same paragraph.

### 🧪 Automated Testing & Reliability
- Added automated unit tests for preview line-mapping, heading ID slug generation, and relative document path resolution (`test/previewFeatures.test.ts`).
- Passed all Frontend (`7/7` Vitest) and Backend (`4/4` Cargo) test suites.

---

# Release Notes — BookMD v0.1.1

Bản cập nhật **v0.1.1** tập trung sửa chữa triệt để hệ thống xử lý hình ảnh (Image Handling), tối ưu hóa trải nghiệm dán ảnh (clipboard paste), tự động đồng bộ cây thư mục theo thời gian thực và bổ sung tính năng Mục lục (Table of Contents).

---

## 🚀 Điểm mới & Sửa lỗi quan trọng (Changelog)

### 🖼️ Khắc phục toàn diện xử lý hình ảnh (Image Handling & Rendering)
- **Render ảnh mượt mà trên Preview**: Kích hoạt giao thức Tauri Asset Protocol (`protocol-asset`) và giải quyết chính xác đường dẫn tương đối của ảnh theo thư mục tài liệu hiện hành hoặc root workspace.
- **Áp dụng tức thì cài đặt thư mục ảnh (Zero-delay Settings)**: Khắc phục lỗi closure trong CodeMirror khiến ảnh paste bị gán nhầm vào thư mục mặc định cũ. Giờ đây thay đổi cài đặt thư mục ảnh (ví dụ: `img` thay vì `assets/images`) được áp dụng ngay lập tức mà không cần khởi động lại ứng dụng.
- **Tự động mở rộng & Cập nhật cây thư mục (Auto-expand & Tree Refresh)**: Khi dán ảnh vào tài liệu, thư mục chứa ảnh sẽ tự động được làm mới và bung mở ngay lập tức trong thanh sidebar, giúp người dùng nhìn thấy ảnh mới tạo mà không còn bỡ ngỡ.
- **Lắng nghe Filesystem Watcher thời gian thực**: Tích hợp sự kiện `fs-change` từ Rust backend giúp cây thư mục tự động cập nhật mọi thay đổi từ bên ngoài (File Explorer) với bộ đệm khử rung (debounce).

### 📑 Mục lục tiêu đề (Table of Contents — TOC)
- Hỗ trợ chuyển đổi nhanh giữa tab **Thư mục (Files)** và tab **Mục lục (TOC)** trong sidebar (`Ctrl + Shift + O`).
- Tự động bóc tách phân cấp tiêu đề H1–H6 từ tài liệu Markdown hiện hành, cho phép nhấp để cuộn và nhảy tức thì tới dòng nội dung tương ứng.

### 🎨 Tinh chỉnh giao diện & Cấu hình
- Sử dụng CodeMirror Compartments giúp thay đổi Theme, Font Size, Line Numbers, Word Wrap mượt mà mà không làm mất trạng thái soạn thảo.
- Cập nhật bộ icon ứng dụng độ phân giải cao (`.ico`, `.icns`, `.png`).
- Bổ sung bộ kiểm thử tự động (Unit Test suite) cho cả Frontend (Vitest) và Backend (Rust cargo test).

---

# Release Notes — BookMD v0.1.0

Chào mừng bạn đến với bản phát hành đầu tiên của **BookMD (v0.1.0)**!

BookMD là một không gian ghi chú kỹ thuật Markdown nhẹ, siêu nhanh, local-first và ưu tiên trực tiếp filesystem dành cho lập trình viên, kỹ sư hệ thống và người làm kỹ thuật.

---

## 🌟 Tính Năng Nổi Bật

### 1. Kiến trúc Local-First & Filesystem-First
- Không database bí mật hay format độc quyền — toàn bộ tài liệu là các file `.md` và thư mục thông thường trên ổ cứng của bạn.
- Tự do đồng bộ qua Git, Syncthing, Dropbox hoặc backup theo cách bạn muốn.
- Giám sát thay đổi file theo thời gian thực (realtime filesystem watcher).

### 2. Trình soạn thảo & Preview mượt mà
- Tích hợp **CodeMirror 6** hiện đại, phản hồi tức thì cả với các tài liệu dài.
- 3 chế độ xem linh hoạt: **Editor Only**, **Split View (Song song)**, và **Preview Only**.
- Hỗ trợ đầy đủ cú pháp GitHub Flavored Markdown (GFM), syntax highlighting code block đa ngôn ngữ, bảng, checklist, quote.

### 3. Tìm kiếm toàn văn siêu tốc (ripgrep IPC)
- Tìm kiếm từ khóa và regex xuyên suốt toàn bộ workspace trong vài mili-giây.
- Xem trước dòng khớp lệnh, số dòng và mở file đến đúng vị trí mong muốn.
- Hỗ trợ lọc theo tên file và đường dẫn thư mục.

### 4. Quản lý hình ảnh tự động & thông minh
- Dán ảnh chụp màn hình trực tiếp từ clipboard (`Ctrl + V`).
- Tự động lưu ảnh vào thư mục cấu hình (mặc định: `assets/images/`) với tên file theo quy chuẩn `{doc_slug}-{index}-{hash}.png`.
- Tự động băm SHA-256 để chống trùng lặp dữ liệu ảnh trong cùng thư mục.
- Tự động cập nhật đường dẫn hình ảnh khi đổi tên tài liệu Markdown.

### 5. Xuất PDF chuyên nghiệp
- Xuất tài liệu Markdown ra PDF nguyên bản với font chữ kỹ thuật sắc nét, code block có viền tinh gọn và ngắt trang hợp lý.

### 6. Trải nghiệm người dùng cao cấp (UX Polish)
- **Command Palette** (`Ctrl + P` / `Ctrl + Shift + P`) truy cập nhanh tất cả thao tác trong ứng dụng.
- **Search Modal** (`Ctrl + K`) tra cứu nhanh chóng.
- Hệ thống **Tabs** đa tài liệu với chỉ báo file chưa lưu (`dirty dot`).
- **Context Menus** trực quan trên cây thư mục (New Note, New Folder, Rename, Delete, Copy Path).
- Hỗ trợ cả **Dark Theme** và **Light Theme**, tùy chỉnh kích thước chữ, tự động lưu (auto-save).

---

## 📦 Các gói cài đặt (Packaging)

Bản phát hành cung cấp các gói cài đặt cho các hệ điều hành:
- **Windows**: Bộ cài đặt `BookMD-Setup-x64.exe` (NSIS) và `.msi`.
- **Linux**: Gói cài đặt `.deb` (Debian/Ubuntu) và `.AppImage` (Universal Linux).
- **macOS**: Gói `.dmg` tương thích Intel & Apple Silicon.

---

## 🛠️ Yêu cầu hệ thống

- **Hệ điều hành**: Windows 10/11 64-bit, Ubuntu 22.04+ (hoặc tương đương), macOS 11+
- **Dung lượng**: ~20MB RAM khi chạy, kích thước bộ cài < 15MB.
