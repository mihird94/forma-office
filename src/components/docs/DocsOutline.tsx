import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  Link2,
  Search,
} from 'lucide-react';
import { DocumentPageSettings, OutlineHeading } from '../../types/document';
import { LabFolderWorkspace, WorkspaceTreeNode } from '../../types/notebook';

const DOC_FOLDER_EXTS = new Set(['md', 'markdown', 'txt', 'docx', 'html', 'htm']);

function filterDocTree(nodes: WorkspaceTreeNode[], query: string): WorkspaceTreeNode[] {
  const q = query.trim().toLowerCase();
  const out: WorkspaceTreeNode[] = [];
  for (const node of nodes) {
    if (node.kind === 'dir') {
      const children = filterDocTree(node.children ?? [], q);
      if (children.length > 0) {
        out.push({ ...node, children });
      }
    } else {
      const ext = (node.ext ?? node.name.split('.').pop() ?? '').toLowerCase();
      if (!DOC_FOLDER_EXTS.has(ext)) continue;
      if (!q || node.name.toLowerCase().includes(q)) {
        out.push(node);
      }
    }
  }
  return out;
}

interface DocsOutlineProps {
  headings: OutlineHeading[];
  pageSettings: DocumentPageSettings;
  activeHeadingId?: string;
  onJumpToPos: (pos: number) => void;
  onUpdatePageSettings: (patch: Partial<DocumentPageSettings>) => void;
  docsFolder?: LabFolderWorkspace | null;
  activeNativePath?: string;
  sidebarTab?: 'outline' | 'folder';
  onChangeSidebarTab?: (tab: 'outline' | 'folder') => void;
  onPickDocsFolder?: () => void;
  onOpenFolderDoc?: (path: string) => void;
  wikilinks?: string[];
  onOpenWikilink?: (title: string) => void;
}

export const DocsOutline: React.FC<DocsOutlineProps> = ({
  headings,
  pageSettings,
  activeHeadingId,
  onJumpToPos,
  onUpdatePageSettings,
  docsFolder,
  activeNativePath,
  sidebarTab = 'outline',
  onChangeSidebarTab,
  onPickDocsFolder,
  onOpenFolderDoc,
  wikilinks = [],
  onOpenWikilink,
}) => {
  const [folderQuery, setFolderQuery] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(() => new Set());

  const showFolderTabToggle = Boolean(docsFolder || onPickDocsFolder || sidebarTab === 'folder');
  const activeTab: 'outline' | 'folder' = showFolderTabToggle ? sidebarTab : 'outline';

  const filteredTree = useMemo(
    () => (docsFolder ? filterDocTree(docsFolder.entries, folderQuery) : []),
    [docsFolder, folderQuery]
  );

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const renderTreeNodes = (nodes: WorkspaceTreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'dir') {
        const isOpen = folderQuery.trim().length > 0 || expandedDirs.has(node.path);
        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${depth * 12 + 6}px` }}
              aria-expanded={isOpen}
              className="forma-sidebar-row"
            >
              {isOpen ? (
                <ChevronDown className="w-3 h-3 forma-chrome-muted shrink-0" />
              ) : (
                <ChevronRight className="w-3 h-3 forma-chrome-muted shrink-0" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 forma-chrome-muted shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 forma-chrome-muted shrink-0" />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </button>
            {isOpen && node.children && node.children.length > 0 && (
              <div>{renderTreeNodes(node.children, depth + 1)}</div>
            )}
          </div>
        );
      }

      const ext = (node.ext ?? node.name.split('.').pop() ?? '').toLowerCase();
      const isMd = ext === 'md' || ext === 'markdown';
      const isActive = Boolean(activeNativePath && activeNativePath === node.path);
      return (
        <button
          key={node.path}
          type="button"
          onClick={() => onOpenFolderDoc?.(node.path)}
          style={{ paddingLeft: `${depth * 12 + 20}px` }}
          title={node.path}
          aria-current={isActive ? 'page' : undefined}
          className="forma-sidebar-row"
        >
          {isMd ? (
            <FileCode2 className="w-3.5 h-3.5 forma-chrome-accent shrink-0" />
          ) : (
            <FileText className="w-3.5 h-3.5 forma-chrome-accent shrink-0" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
      );
    });

  return (
    <aside aria-label="Document navigation" data-accent="document" className="forma-sidebar no-print w-64 flex flex-col shrink-0">
      {/* Sidebar Header / Mode Switcher */}
      <div className="forma-sidebar-bar">
        {showFolderTabToggle ? (
          <div className="flex-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeSidebarTab?.('outline')}
              aria-pressed={activeTab === 'outline'}
              className="forma-sidebar-tab"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Outline</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSidebarTab?.('folder')}
              aria-pressed={activeTab === 'folder'}
              className="forma-sidebar-tab"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Folder</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-1">
            <BookOpen className="w-4 h-4 forma-chrome-accent" />
            <span className="font-semibold">Document Outline</span>
          </div>
        )}
      </div>

      {/* Main Scroll Area: Outline or Folder Tree */}
      {activeTab === 'folder' ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {!docsFolder ? (
            <div className="p-4 text-center space-y-3 my-auto">
              <div className="w-9 h-9 mx-auto rounded-xl forma-sidebar-highlight flex items-center justify-center">
                <FolderOpen className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="font-semibold">Markdown Notes Folder</div>
                <div className="text-xs forma-chrome-muted leading-relaxed">
                  Open a local folder to browse and open{' '}
                  <code className="font-mono forma-chrome-accent">.md</code>,{' '}
                  <code className="font-mono">.txt</code>,{' '}
                  <code className="font-mono">.docx</code> &amp;{' '}
                  <code className="font-mono">.html</code> docs in one click.
                </div>
              </div>
              {onPickDocsFolder && (
                <button
                  type="button"
                  onClick={onPickDocsFolder}
                  className="w-full py-1.5 px-3 rounded-lg forma-sidebar-primary text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Open Folder…</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="px-3 py-2 border-b forma-sidebar-separator space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="font-semibold truncate flex items-center gap-1"
                    title={docsFolder.rootPath}
                  >
                    <FolderOpen className="w-3.5 h-3.5 forma-chrome-muted shrink-0" />
                    <span className="truncate">{docsFolder.rootName}</span>
                  </span>
                  {onPickDocsFolder && (
                    <button
                      type="button"
                      onClick={onPickDocsFolder}
                      className="text-xs font-medium forma-chrome-accent hover:underline shrink-0"
                    >
                      Switch
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 forma-chrome-muted absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Filter folder documents"
                    value={folderQuery}
                    onChange={(e) => setFolderQuery(e.target.value)}
                    placeholder="Filter notes…"
                    className="forma-chrome-input w-full h-7 pl-7 pr-2 text-xs rounded-md"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {filteredTree.length === 0 ? (
                  <div className="text-xs forma-chrome-muted px-2 py-4 text-center">
                    No matching Markdown or document files found.
                  </div>
                ) : (
                  renderTreeNodes(filteredTree)
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-3">
          <div className="space-y-0.5">
            {headings.length === 0 ? (
              <div className="text-xs forma-chrome-muted px-2 py-3">
                Add Heading 1–3 styles to build an interactive outline.
              </div>
            ) : (
              headings.map((h) => (
                <button
                  key={h.id}
                  onClick={() => onJumpToPos(h.pos)}
                  style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
                  aria-current={activeHeadingId === h.id ? 'location' : undefined}
                  className={`forma-sidebar-row ${
                    h.level === 1 ? 'font-semibold' : h.level === 3 ? 'forma-chrome-muted' : ''
                  }`}
                  title={h.text}
                >
                  <span className="truncate">{h.text}</span>
                </button>
              ))
            )}
          </div>

          {wikilinks.length > 0 && (
            <div className="pt-2.5 border-t forma-sidebar-separator space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold forma-chrome-muted px-1">
                <Link2 className="w-3.5 h-3.5 forma-chrome-accent" />
                <span>Wikilinks ({wikilinks.length})</span>
              </div>
              <div className="flex flex-wrap gap-1 px-0.5">
                {wikilinks.map((title) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => onOpenWikilink?.(title)}
                    title={`Open [[${title}]]`}
                    className="px-2 py-0.5 rounded-full forma-sidebar-highlight forma-sidebar-action text-xs font-medium max-w-full truncate transition"
                  >
                    [[{title}]]
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Page Setup Controls */}
      <details className="border-t forma-sidebar-separator overflow-y-auto max-h-[65%]">
        <summary className="forma-sidebar-action flex items-center gap-2 px-3 py-2.5 cursor-pointer text-xs font-semibold">
          <ChevronRight className="forma-layout-chevron w-3.5 h-3.5 forma-chrome-muted" />
          <span>Page Layout</span>
        </summary>
        <div className="px-3 pb-3 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['letter', 'a4'] as const).map((sz) => (
              <button
                key={sz}
                onClick={() => onUpdatePageSettings({ pageSize: sz })}
                aria-pressed={pageSettings.pageSize === sz}
                className="forma-sidebar-option forma-sidebar-action py-1 rounded-md text-xs font-medium capitalize"
              >
                {sz === 'letter' ? 'US Letter' : 'ISO A4'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(['narrow', 'normal', 'wide'] as const).map((m) => (
              <button
                key={m}
                onClick={() => onUpdatePageSettings({ margins: m })}
                aria-pressed={pageSettings.margins === m}
                className="forma-sidebar-option forma-sidebar-action py-1 rounded-md text-xs font-medium capitalize"
              >
                {m}
              </button>
            ))}
          </div>

          {/* Header, Footer & Page Numbers */}
          <div className="pt-2 border-t forma-sidebar-separator space-y-1.5">
            <label className="block space-y-0.5">
              <span className="text-xs font-medium forma-chrome-muted">Header Text</span>
              <input
                type="text"
                aria-label="Header Text"
                value={pageSettings.headerText ?? ''}
                onChange={(e) => onUpdatePageSettings({ headerText: e.target.value })}
                placeholder="e.g. Confidential · Q4 Brief"
                className="forma-chrome-input w-full h-7 px-2 text-xs rounded-md"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-xs font-medium forma-chrome-muted">Footer Text</span>
              <input
                type="text"
                aria-label="Footer Text"
                value={pageSettings.footerText ?? ''}
                onChange={(e) => onUpdatePageSettings({ footerText: e.target.value })}
                placeholder="e.g. Forma Office"
                className="forma-chrome-input w-full h-7 px-2 text-xs rounded-md"
              />
            </label>
            <label className="flex items-center justify-between pt-0.5 cursor-pointer select-none">
              <span className="text-xs forma-chrome-muted font-medium">Show Page Numbers</span>
              <input
                type="checkbox"
                aria-label="Show Page Numbers"
                checked={Boolean(pageSettings.showPageNumbers)}
                onChange={(e) => onUpdatePageSettings({ showPageNumbers: e.target.checked })}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>

        </div>
      </details>
    </aside>
  );
};
