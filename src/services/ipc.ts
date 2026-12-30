import { invoke, convertFileSrc as tauriConvertFileSrc } from '@tauri-apps/api/core';
import { open as openDialog, save as saveDialog } from '@tauri-apps/plugin-dialog';
import { getStoredLanguage, translate } from '../i18n';
import {
  WorkspaceInfo,
  FileEntry,
  SearchResult,
  SearchOptions,
  ImageResult,
  ImageSaveOptions,
  OpenTargetResult,
  BackupOptions,
  BackupResult,
  ConsolidateScanOptions,
  ConsolidateScanResult,
  ConsolidateExecuteOptions,
  ConsolidateExecuteResult,
} from '../types';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function convertFileSrc(filePath: string): string {
  if (isTauri) {
    try {
      return tauriConvertFileSrc(filePath);
    } catch (e) {
      console.warn('convertFileSrc warning:', e);
      return filePath;
    }
  }
  return filePath;
}

// Fallback in-memory state for pure web development/preview
let mockWorkspace: WorkspaceInfo | null = null;
let mockFiles: Record<string, string> = {
  'README.md': `# BookMD Demo Workspace\n\nChào mừng bạn đến với **BookMD**!\n\nMột Markdown workspace chuẩn technical notes, nhẹ, mượt và bảo vệ dữ liệu trên filesystem.\n\n## Tính năng nổi bật\n- CodeMirror 6 markdown editor mượt mà\n- Phân chia Editor / Split / Preview\n- Quản lý hình ảnh tự động khi paste ảnh\n- Workspace search nhanh như chớp với \`ripgrep\`\n- Xuất tài liệu ra PDF chuẩn chỉnh`,
  'TryHackMe/Docker/image.md': `# Docker Images\n\nDocker images are read-only templates used to create containers.\n\n\`\`\`bash\ndocker pull alpine:latest\ndocker images\n\`\`\`\n\n> Note: Layers are cached locally.`,
  'TryHackMe/Docker/container.md': `# Docker Containers\n\nContainers are runnable instances of an image.\n\n\`\`\`bash\ndocker run -d -p 80:80 nginx\n\`\`\``,
  'TryHackMe/Kubernetes/Pod.md': `# Kubernetes Pods\n\nPods are the smallest deployable units in Kubernetes.\n\n\`\`\`yaml\napiVersion: v1\nkind: Pod\nmetadata:\n  name: nginx\nspec:\n  containers:\n  - name: nginx\n    image: nginx:1.14.2\n\`\`\``,
};

function getMockTree(): FileEntry[] {
  const tree: FileEntry[] = [
    {
      name: 'README.md',
      relativePath: 'README.md',
      kind: 'file',
    },
    {
      name: 'assets',
      relativePath: 'assets',
      kind: 'directory',
      children: [
        {
          name: 'images',
          relativePath: 'assets/images',
          kind: 'directory',
          children: [],
        },
      ],
    },
    {
      name: 'TryHackMe',
      relativePath: 'TryHackMe',
      kind: 'directory',
      children: [
        {
          name: 'Docker',
          relativePath: 'TryHackMe/Docker',
          kind: 'directory',
          children: [
            {
              name: 'img',
              relativePath: 'TryHackMe/Docker/img',
              kind: 'directory',
              children: [],
            },
            {
              name: 'image.md',
              relativePath: 'TryHackMe/Docker/image.md',
              kind: 'file',
            },
            {
              name: 'container.md',
              relativePath: 'TryHackMe/Docker/container.md',
              kind: 'file',
            },
          ],
        },
        {
          name: 'Kubernetes',
          relativePath: 'TryHackMe/Kubernetes',
          kind: 'directory',
          children: [
            {
              name: 'Pod.md',
              relativePath: 'TryHackMe/Kubernetes/Pod.md',
              kind: 'file',
            },
          ],
        },
      ],
    },
  ];
  return tree;
}

export async function selectWorkspaceFolder(): Promise<string | null> {
  const lang = getStoredLanguage();
  if (isTauri) {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: translate(lang, 'ipc.selectWorkspaceTitle'),
      });
      if (typeof selected === 'string') return selected;
      if (Array.isArray(selected) && (selected as string[]).length > 0) return (selected as string[])[0];
      return null;
    } catch (err) {
      console.warn('Dialog open failed, falling back to prompt:', err);
    }
  }
  return prompt(translate(lang, 'ipc.enterWorkspacePrompt'), '');
}

export async function selectSingleFile(): Promise<string | null> {
  const lang = getStoredLanguage();
  if (isTauri) {
    try {
      const selected = await openDialog({
        directory: false,
        multiple: false,
        title: translate(lang, 'ipc.openMarkdownTitle'),
        filters: [{ name: 'Markdown Document', extensions: ['md', 'markdown', 'txt'] }],
      });
      if (typeof selected === 'string') return selected;
      if (Array.isArray(selected) && (selected as string[]).length > 0) return (selected as string[])[0];
      return null;
    } catch (err) {
      console.warn('Dialog open file failed:', err);
    }
  }
  return null;
}

export async function getCliLaunchPath(): Promise<string | null> {
  if (isTauri) {
    try {
      return await invoke<string | null>('get_cli_launch_path');
    } catch (err) {
      console.warn('Failed to get CLI launch path:', err);
    }
  }
  return null;
}

export async function resolvePathTarget(path: string): Promise<OpenTargetResult> {
  if (isTauri) {
    return await invoke<OpenTargetResult>('resolve_path_target', { path });
  }
  const isFile = path.endsWith('.md') || path.endsWith('.markdown') || path.endsWith('.txt');
  if (isFile) {
    const parts = path.replace(/\\/g, '/').split('/');
    const fileName = parts.pop() || null;
    const workspacePath = parts.join('/') || '.';
    return {
      workspacePath,
      relativeFilePath: fileName,
      fileName,
      isFile: true,
    };
  }
  return {
    workspacePath: path,
    relativeFilePath: null,
    fileName: null,
    isFile: false,
  };
}

export async function openWorkspace(path: string): Promise<WorkspaceInfo> {
  if (isTauri) {
    return await invoke<WorkspaceInfo>('workspace_open', { path });
  }
  mockWorkspace = {
    path,
    name: path.split(/[\/\\]/).filter(Boolean).pop() || 'Workspace',
  };
  return mockWorkspace;
}

export async function getWorkspaceTree(): Promise<FileEntry[]> {
  if (isTauri) {
    return await invoke<FileEntry[]>('workspace_tree');
  }
  return getMockTree();
}

export async function readDirectory(relativePath: string): Promise<FileEntry[]> {
  if (isTauri) {
    return await invoke<FileEntry[]>('directory_read', {
      relativePath,
      relative_path: relativePath,
    });
  }
  return [];
}

export async function readFile(relativePath: string): Promise<string> {
  if (isTauri) {
    return await invoke<string>('file_read', { relativePath, relative_path: relativePath });
  }
  if (relativePath in mockFiles) {
    return mockFiles[relativePath];
  }
  return '';
}

export async function writeFile(relativePath: string, content: string): Promise<void> {
  if (isTauri) {
    await invoke('file_write', { relativePath, relative_path: relativePath, content });
    return;
  }
  mockFiles[relativePath] = content;
}

export async function createFile(relativePath: string, kind: 'file' | 'directory'): Promise<FileEntry> {
  if (isTauri) {
    return await invoke<FileEntry>('file_create', {
      relativePath,
      relative_path: relativePath,
      kind,
    });
  }
  const name = relativePath.split(/[\/\\]/).pop() || relativePath;
  if (kind === 'file') {
    mockFiles[relativePath] = `# ${name}\n\n`;
  }
  return { name, relativePath, kind };
}

export async function renameFile(source: string, destination: string): Promise<void> {
  if (isTauri) {
    await invoke('file_rename', { source, destination });
    return;
  }
  if (source in mockFiles) {
    mockFiles[destination] = mockFiles[source];
    delete mockFiles[source];
  }
}

export async function deleteFile(relativePath: string): Promise<void> {
  if (isTauri) {
    await invoke('file_delete', { relativePath, relative_path: relativePath });
    return;
  }
  delete mockFiles[relativePath];
}

export async function searchWorkspace(
  pattern: string,
  options?: SearchOptions
): Promise<SearchResult[]> {
  if (isTauri) {
    const opts = options
      ? {
          caseSensitive: options.caseSensitive,
          wholeWord: options.wholeWord,
          regex: options.isRegex ?? options.regex,
          filePattern: options.filePattern,
        }
      : undefined;
    return await invoke<SearchResult[]>('search_query', { pattern, options: opts });
  }
  const results: SearchResult[] = [];
  const query = options?.caseSensitive ? pattern : pattern.toLowerCase();
  for (const [file, content] of Object.entries(mockFiles)) {
    const lines = content.split('\n');
    lines.forEach((line, index) => {
      const matchIndex = (options?.caseSensitive ? line : line.toLowerCase()).indexOf(query);
      if (matchIndex !== -1) {
        results.push({
          file,
          line: index + 1,
          column: matchIndex + 1,
          matchLength: pattern.length,
          matchedText: line.substring(matchIndex, matchIndex + pattern.length),
          lineContent: line,
          lineBefore: index > 0 ? lines[index - 1] : null,
          lineAfter: index + 1 < lines.length ? lines[index + 1] : null,
          context: line.trim(),
        });
      }
    });
  }
  return results;
}

export async function saveImage(
  markdownFile: string,
  imageData: string,
  options?: ImageSaveOptions
): Promise<ImageResult> {
  if (isTauri) {
    return await invoke<ImageResult>('image_save', {
      markdownFile,
      markdown_file: markdownFile,
      imageData,
      image_data: imageData,
      options,
    });
  }
  // Mock image save following <namingBase>-<mdStem>_<index>.<ext>
  const parts = markdownFile.replace(/\.md$/i, '').split('/');
  const docName = parts.pop() || 'Doc';
  const namingBase = (options?.namingBaseDir || '').replace(/\\/g, '/').trim();
  let folder = '';
  if (namingBase === '/' || namingBase === '.') {
    folder = parts.join('-');
  } else if (namingBase) {
    const cleanBase = namingBase.replace(/^\/+|^\/+$/g, '');
    const docPath = parts.join('/');
    if (docPath.startsWith(cleanBase + '/')) {
      folder = docPath.slice(cleanBase.length + 1).replace(/\//g, '-');
    } else {
      folder = parts.join('-');
    }
  } else {
    // Default: name according to markdown file directly
    folder = '';
  }
  const filename = folder ? `${folder}-${docName}_1.png` : `${docName}_1.png`;
  const rawImgDir = (options?.imageDir || 'images').replace(/\\/g, '/');
  const cleanDir = rawImgDir.replace(/^\.?\/+|\/+$/g, '');

  let relativePath: string;
  let docRelativePath: string;
  if (!cleanDir || cleanDir === 'images') {
    const docFolder = parts.join('/');
    relativePath = docFolder ? `${docFolder}/images/${filename}` : `images/${filename}`;
    docRelativePath = `images/${filename}`;
  } else {
    relativePath = `${cleanDir}/${filename}`;
    docRelativePath = relativePath;
  }
  const isAbs = options?.referenceType === 'absolute';
  const path = `C:/MockWorkspace/${relativePath}`;
  return {
    path,
    relativePath,
    docRelativePath,
    filename,
    markdownReference: `![](${isAbs ? path : docRelativePath})`,
  };
}

export async function renameImagesForDocument(
  oldPath: string,
  newPath: string,
  imageDir?: string,
  namingBaseDir?: string
): Promise<[string, string][]> {
  if (isTauri) {
    return await invoke<[string, string][]>('image_rename_for_document', {
      oldPath,
      old_path: oldPath,
      newPath,
      new_path: newPath,
      imageDir,
      image_dir: imageDir,
      namingBaseDir,
      naming_base_dir: namingBaseDir,
    });
  }
  return [];
}

export async function fetchSvgText(url: string): Promise<string> {
  if (isTauri) {
    return await invoke<string>('image_fetch_svg', { url });
  }
  try {
    const res = await fetch(url);
    return await res.text();
  } catch {
    return '';
  }
}

export async function readImageData(
  imageSrc: string,
  markdownFile: string
): Promise<string> {
  if (isTauri) {
    return await invoke<string>('image_read_data', {
      imageSrc,
      image_src: imageSrc,
      markdownFile,
      markdown_file: markdownFile,
    });
  }
  return '';
}

export async function exportPdf(
  markdownFile: string,
  htmlContent: string,
  destination: string
): Promise<string> {
  if (isTauri) {
    return await invoke<string>('export_pdf', {
      markdownFile,
      markdown_file: markdownFile,
      htmlContent,
      html_content: htmlContent,
      destination,
    });
  }
  return destination;
}

export async function promptSavePdfPath(defaultName: string, defaultDir?: string): Promise<string | null> {
  const cleanName = defaultName.trim().replace(/\.pdf$/i, '') || 'Document';
  const fileNameWithExt = `${cleanName}.pdf`;
  const cleanDir = defaultDir ? defaultDir.replace(/[\\/]+$/, '') : '';
  const sep = cleanDir.includes('\\') ? '\\' : '/';
  const initialPath = cleanDir ? `${cleanDir}${sep}${fileNameWithExt}` : fileNameWithExt;

  const lang = getStoredLanguage();
  if (isTauri) {
    try {
      const selected = await saveDialog({
        defaultPath: initialPath,
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
      });
      return selected;
    } catch (e) {
      console.warn('Save dialog error:', e);
    }
  }
  return prompt(translate(lang, 'ipc.exportPdfPrompt'), fileNameWithExt);
}

export async function printHtmlToPdf(
  htmlContent: string,
  destination: string,
  title: string,
  marginTopIn?: number,
  marginBottomIn?: number
): Promise<string> {
  if (isTauri) {
    return await invoke<string>('print_html_to_pdf', {
      htmlContent,
      html_content: htmlContent,
      destination,
      title,
      marginTopIn: marginTopIn ?? null,
      margin_top_in: marginTopIn ?? null,
      marginBottomIn: marginBottomIn ?? null,
      margin_bottom_in: marginBottomIn ?? null,
    });
  }
  return destination;
}

export async function selectFolderDialog(title?: string): Promise<string | null> {
  const effectiveTitle = title || translate(getStoredLanguage(), 'ipc.selectFolderDefault');
  if (isTauri) {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: effectiveTitle,
      });
      if (typeof selected === 'string') return selected;
      if (Array.isArray(selected) && (selected as string[]).length > 0) return (selected as string[])[0];
      return null;
    } catch (err) {
      console.warn('Folder dialog open failed:', err);
    }
  }
  return prompt(effectiveTitle, '');
}

export async function selectFileDialog(
  title?: string,
  extensions?: string[]
): Promise<string | null> {
  const effectiveTitle = title || translate(getStoredLanguage(), 'ipc.selectFileDefault');
  if (isTauri) {
    try {
      const selected = await openDialog({
        directory: false,
        multiple: false,
        title: effectiveTitle,
        filters: extensions ? [{ name: 'Allowed Files', extensions }] : undefined,
      });
      if (typeof selected === 'string') return selected;
      if (Array.isArray(selected) && (selected as string[]).length > 0) return (selected as string[])[0];
      return null;
    } catch (err) {
      console.warn('File dialog open failed:', err);
    }
  }
  return prompt(effectiveTitle, '');
}

export async function executeBackupCopy(options: BackupOptions): Promise<BackupResult> {
  if (isTauri) {
    return await invoke<BackupResult>('backup_copy', {
      options: {
        sourcePath: options.sourcePath,
        source_path: options.sourcePath,
        destinationFolder: options.destinationFolder,
        destination_folder: options.destinationFolder,
        conflictStrategy: options.conflictStrategy || 'auto_rename',
        conflict_strategy: options.conflictStrategy || 'auto_rename',
        skipIgnored: options.skipIgnored ?? true,
        skip_ignored: options.skipIgnored ?? true,
      },
    });
  }
  // Mock fallback for browser environment
  const itemName = options.sourcePath.split(/[\/\\]/).pop() || 'backup';
  return {
    success: true,
    sourcePath: options.sourcePath,
    destinationPath: `${options.destinationFolder}/${itemName}`,
    destinationName: itemName,
    filesCopied: 1,
    isDirectory: false,
  };
}

export async function scanConsolidateImages(
  options: ConsolidateScanOptions
): Promise<ConsolidateScanResult> {
  if (isTauri) {
    return await invoke<ConsolidateScanResult>('image_consolidate_scan', {
      options: {
        markdownFile: options.markdownFile,
        markdown_file: options.markdownFile,
        content: options.content,
        imageDir: options.imageDir,
        image_dir: options.imageDir,
        namingBaseDir: options.namingBaseDir,
        naming_base_dir: options.namingBaseDir,
        customTargetDir: options.customTargetDir,
        custom_target_dir: options.customTargetDir,
      },
    });
  }

  // Mock fallback
  const stem = options.markdownFile.replace(/\.md$/i, '').split(/[\/\\]/).pop() || 'note';
  return {
    markdownFile: options.markdownFile,
    namePrefix: stem,
    namingBaseDirDisplay: 'Mặc định (theo tên file Markdown đang viết)',
    targetDirPath: 'images',
    targetDirDisplay: 'images',
    items: [],
    validCount: 0,
  };
}

export async function executeConsolidateImages(
  options: ConsolidateExecuteOptions
): Promise<ConsolidateExecuteResult> {
  if (isTauri) {
    return await invoke<ConsolidateExecuteResult>('image_consolidate_execute', {
      options: {
        markdownFile: options.markdownFile,
        markdown_file: options.markdownFile,
        content: options.content,
        imageDir: options.imageDir,
        image_dir: options.imageDir,
        namingBaseDir: options.namingBaseDir,
        naming_base_dir: options.namingBaseDir,
        customTargetDir: options.customTargetDir,
        custom_target_dir: options.customTargetDir,
        operation: options.operation || 'copy',
      },
    });
  }

  // Mock fallback
  return {
    updatedContent: options.content,
    processedCount: 0,
    targetDirPath: 'images',
    items: [],
  };
}
