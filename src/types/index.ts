export interface WorkspaceInfo {
  path: string;
  name: string;
}

export type FileKind = 'file' | 'directory';

export interface FileEntry {
  name: string;
  relativePath: string;
  kind: FileKind;
  children?: FileEntry[];
}

export interface SearchResult {
  file: string;
  line: number;
  column?: number;
  matchLength?: number;
  matchedText: string;
  lineContent?: string;
  lineBefore?: string | null;
  lineAfter?: string | null;
  context: string;
}

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  isRegex?: boolean;
  regex?: boolean;
  filePattern?: string;
}

export interface ImageResult {
  path: string;
  relativePath: string;
  docRelativePath?: string;
  filename: string;
  markdownReference: string;
}

export type ImageReferenceType = 'relative' | 'absolute';

export interface ImageSaveOptions {
  imageDir?: string;
  preferredExtension?: string;
  namingBaseDir?: string;
  referenceType?: ImageReferenceType;
}

export type ViewMode = 'editor' | 'preview' | 'split';

export type Theme = 'dark' | 'light';

export interface OpenTab {
  relativePath: string;
  workspacePath?: string;
  name: string;
  content: string;
  savedContent: string;
  isDirty: boolean;
  cursorLine?: number;
}

export type KeybindingCategory = 'formatting' | 'application';

export type KeybindingAction =
  | 'formatBold'
  | 'formatItalic'
  | 'formatInlineCode'
  | 'formatCodeBlock'
  | 'formatStrikethrough'
  | 'formatLink'
  | 'formatHeading1'
  | 'formatHeading2'
  | 'formatHeading3'
  | 'formatQuote'
  | 'formatBulletList'
  | 'formatNumberedList'
  | 'formatTaskList'
  | 'saveFile'
  | 'openFile'
  | 'openWorkspace'
  | 'toggleSidebar'
  | 'toggleToc'
  | 'searchWorkspace'
  | 'findInFile'
  | 'replaceInFile'
  | 'commandPalette'
  | 'toggleViewMode'
  | 'exportPdf';

export interface InFileSearchState {
  isOpen: boolean;
  showReplace: boolean;
  query: string;
  replaceText: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  isRegex: boolean;
  anchorLine?: number;
  anchorColumn?: number;
  requestKey: number;
  fromWorkspaceHandoff?: boolean;
}

export interface InFileSearchMatchInfo {
  total: number;
  currentIndex: number;
  invalidRegex?: boolean;
}

export interface KeybindingDef {
  id: KeybindingAction;
  name: string;
  category: KeybindingCategory;
  defaultKey: string;
  description: string;
}

export type KeybindingsMap = Record<string, string>;

export type SvgPasteMode = 'png' | 'svg' | 'text';

export interface PdfExportConfig {
  enableHeader: boolean;
  headerLeft: string;
  headerCenter: string;
  headerRight: string;
  enableFooter: boolean;
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  showDivider: boolean;
  hideOnFirstPage: boolean;
  fontSizePt: number;
  textColor: string;
}

export interface Settings {
  imageDir: string;
  imageNamingBaseDir?: string; // Thư mục bắt đầu đặt tên ảnh (mặc định: workspace root)
  imageReferenceType?: ImageReferenceType; // 'relative' (mặc định) | 'absolute'
  svgPasteMode?: SvgPasteMode; // 'png' (mặc định) | 'svg' (lưu .svg & chèn link) | 'text' (giữ nguyên text)
  theme: Theme;
  fontSize: number;
  autoSave: boolean;
  autoSaveDelay?: number; // in seconds, default: 2
  lineNumbers: boolean;
  wordWrap: boolean;
  keybindings?: KeybindingsMap; // Custom keyboard shortcuts mapping
  language?: 'vi' | 'en';
  pdfConfig?: PdfExportConfig;
}

export interface ToastMessage {
  id: string;
  text: string;
  type?: 'info' | 'success' | 'error';
}

export interface ContextMenuState {
  x: number;
  y: number;
  entry?: FileEntry;
  targetFolder?: string;
}

export type SidebarTab = 'files' | 'toc';

export interface TocItem {
  id: string;
  level: number;
  text: string;
  line: number;
}

export interface OpenTargetResult {
  workspacePath: string;
  relativeFilePath?: string | null;
  fileName?: string | null;
  isFile: boolean;
}

export type BackupConflictStrategy = 'auto_rename' | 'timestamp' | 'overwrite';
export type BackupScope = 'workspace' | 'folder' | 'file';

export interface BackupOptions {
  sourcePath: string;
  destinationFolder: string;
  conflictStrategy?: BackupConflictStrategy;
  skipIgnored?: boolean;
}

export interface BackupResult {
  success: boolean;
  sourcePath: string;
  destinationPath: string;
  destinationName: string;
  filesCopied: number;
  isDirectory: boolean;
}

export interface ConsolidateScanItem {
  rawSrc: string;
  decodedSrc: string;
  resolvedPath?: string | null;
  exists: boolean;
  isRemote: boolean;
  isAlreadyInPlace: boolean;
  newFilename: string;
  newRelativePath: string;
}

export interface ConsolidateScanResult {
  markdownFile: string;
  namePrefix: string;
  namingBaseDirDisplay: string;
  targetDirPath: string;
  targetDirDisplay: string;
  items: ConsolidateScanItem[];
  validCount: number;
}

export interface ConsolidateScanOptions {
  markdownFile: string;
  content: string;
  imageDir?: string;
  namingBaseDir?: string;
  customTargetDir?: string;
}

export interface ConsolidateExecuteOptions {
  markdownFile: string;
  content: string;
  imageDir?: string;
  namingBaseDir?: string;
  customTargetDir?: string;
  operation?: 'copy' | 'move';
}

export interface ConsolidateExecuteResult {
  updatedContent: string;
  processedCount: number;
  targetDirPath: string;
  items: ConsolidateScanItem[];
}



