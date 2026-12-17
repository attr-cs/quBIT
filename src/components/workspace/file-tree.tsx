"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ChevronRight,
  FileCode2,
  FileJson2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { WorkspaceFileSummary } from "./types";

type TreeNode = WorkspaceFileSummary & { children: TreeNode[] };

export function FileTree({
  files,
  activeId,
  canEdit,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  files: WorkspaceFileSummary[];
  activeId: string | null;
  canEdit: boolean;
  onSelect: (file: WorkspaceFileSummary) => void;
  onCreate: (type: "file" | "folder", parentId: string | null) => void;
  onRename: (file: WorkspaceFileSummary) => void;
  onDelete: (file: WorkspaceFileSummary) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    for (const file of files) if (file.type === "folder") ids.add(file.id);
    return ids;
  });
  const tree = useMemo(() => buildTree(files), [files]);
  const normalizedQuery = query.trim().toLowerCase();

  function toggleFolder(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-line px-3">
        <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-muted">Files</span>
        {canEdit ? (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="inline-flex size-6 items-center justify-center rounded-[4px] text-muted transition-colors hover:bg-paper-deep hover:text-ink"
                aria-label="Create file or folder"
              >
                <Plus className="size-3.5" aria-hidden />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={5}
                className="z-[60] w-44 border border-line-strong bg-[#141915] p-1 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)]"
              >
                <MenuItem icon={<FilePlus2 className="size-3.5" />} onSelect={() => onCreate("file", null)}>
                  New file
                </MenuItem>
                <MenuItem icon={<FolderPlus className="size-3.5" />} onSelect={() => onCreate("folder", null)}>
                  New folder
                </MenuItem>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : null}
      </div>

      <div className="border-b border-line p-2">
        <label className="relative block">
          <span className="sr-only">Filter files</span>
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-muted" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter files"
            className="h-7 w-full rounded-[4px] border border-transparent bg-paper-deep/55 pl-7 pr-2 font-mono text-[12px] text-ink outline-none transition-colors placeholder:text-muted/80 focus:border-line-strong focus:bg-paper"
          />
        </label>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto py-1.5">
        {tree.length === 0 ? (
          <p className="px-3 py-6 text-center text-[11px] leading-5 text-muted">
            No files yet.
            {canEdit ? " Use + to add the first one." : ""}
          </p>
        ) : (
          tree.map((node) => (
            <TreeRow
              key={node.id}
              node={node}
              depth={0}
              activeId={activeId}
              canEdit={canEdit}
              expanded={expanded}
              query={normalizedQuery}
              onToggle={toggleFolder}
              onSelect={onSelect}
              onCreate={onCreate}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))
        )}
      </div>
    </div>
  );
}

function TreeRow({
  node,
  depth,
  activeId,
  canEdit,
  expanded,
  query,
  onToggle,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  node: TreeNode;
  depth: number;
  activeId: string | null;
  canEdit: boolean;
  expanded: Set<string>;
  query: string;
  onToggle: (id: string) => void;
  onSelect: (file: WorkspaceFileSummary) => void;
  onCreate: (type: "file" | "folder", parentId: string | null) => void;
  onRename: (file: WorkspaceFileSummary) => void;
  onDelete: (file: WorkspaceFileSummary) => void;
}) {
  const isFolder = node.type === "folder";
  const isOpen = query ? true : expanded.has(node.id);

  if (query) {
    const matches = node.name.toLowerCase().includes(query);
    const childMatches = node.children.some((child) => subtreeMatches(child, query));
    if (!matches && !childMatches) return null;
  }

  return (
    <div>
      <div
        className={cn(
          "group relative flex h-7 items-center gap-1 pr-1.5",
          !isFolder && activeId === node.id && "bg-acid/[0.09] before:absolute before:inset-y-1 before:left-0 before:w-[2px] before:bg-acid",
        )}
        style={{ paddingLeft: 8 + depth * 12 }}
      >
        {isFolder ? (
          <button
            type="button"
            onClick={() => onToggle(node.id)}
            className="inline-flex size-4 shrink-0 items-center justify-center text-muted"
            aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`}
            aria-expanded={isOpen}
          >
            <ChevronRight
              className={cn("size-3 transition-transform", isOpen && "rotate-90")}
              aria-hidden
            />
          </button>
        ) : (
          <span className="w-4 shrink-0" aria-hidden />
        )}

        <button
          type="button"
          onClick={() => (isFolder ? onToggle(node.id) : onSelect(node))}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-1.5 text-left font-mono text-[12px]",
            isFolder ? "text-ink-soft" : "text-ink-soft hover:text-ink",
            !isFolder && activeId === node.id && "font-medium text-bone",
          )}
        >
          <FileGlyph name={node.name} isFolder={isFolder} open={isOpen} />
          <span className="truncate">{node.name}</span>
        </button>

        {canEdit ? (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-[3px] text-muted opacity-0 transition-opacity hover:bg-line/60 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
                aria-label={`Actions for ${node.name}`}
              >
                <MoreHorizontal className="size-3.5" aria-hidden />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={4}
                className="z-[60] w-48 border border-line-strong bg-[#141915] p-1 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)]"
              >
                {isFolder ? (
                  <>
                    <MenuItem icon={<FilePlus2 className="size-3.5" />} onSelect={() => onCreate("file", node.id)}>
                      New file inside
                    </MenuItem>
                    <MenuItem icon={<FolderPlus className="size-3.5" />} onSelect={() => onCreate("folder", node.id)}>
                      New folder inside
                    </MenuItem>
                    <DropdownMenu.Separator className="my-1 h-px bg-line" />
                  </>
                ) : null}
                <MenuItem icon={<Pencil className="size-3.5" />} onSelect={() => onRename(node)}>
                  Rename
                </MenuItem>
                <MenuItem
                  icon={<Trash2 className="size-3.5" />}
                  onSelect={() => onDelete(node)}
                  danger
                >
                  Delete {isFolder ? "folder" : "file"}
                </MenuItem>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : null}
      </div>

      {isFolder && isOpen
        ? node.children.map((child) => (
            <TreeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              activeId={activeId}
              canEdit={canEdit}
              expanded={expanded}
              query={query}
              onToggle={onToggle}
              onSelect={onSelect}
              onCreate={onCreate}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))
        : null}
    </div>
  );
}

function FileGlyph({ name, isFolder, open }: { name: string; isFolder: boolean; open: boolean }) {
  if (isFolder) {
    return open ? (
      <FolderOpen className="size-3.5 shrink-0 text-[#c2a765]" aria-hidden />
    ) : (
      <Folder className="size-3.5 shrink-0 text-[#c2a765]" aria-hidden />
    );
  }
  const lower = name.toLowerCase();
  if (lower.endsWith(".json")) return <FileJson2 className="size-3.5 shrink-0 text-[#c2a765]" aria-hidden />;
  if (/\.(md|mdx|txt)$/.test(lower)) return <FileText className="size-3.5 shrink-0 text-muted" aria-hidden />;
  if (/\.(ts|tsx|js|jsx|py|go|rs|css|html)$/.test(lower)) {
    return <FileCode2 className="size-3.5 shrink-0 text-cobalt" aria-hidden />;
  }
  return <FileText className="size-3.5 shrink-0 text-muted" aria-hidden />;
}

function MenuItem({
  icon,
  onSelect,
  children,
  danger = false,
}: {
  icon: React.ReactNode;
  onSelect: () => void;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-[3px] px-2 py-1.5 text-[11px] outline-none",
        danger
          ? "text-coral data-[highlighted]:bg-coral/10"
          : "text-ink-soft data-[highlighted]:bg-paper-deep data-[highlighted]:text-ink",
      )}
    >
      {icon}
      {children}
    </DropdownMenu.Item>
  );
}

function buildTree(files: WorkspaceFileSummary[]) {
  const map = new Map<string, TreeNode>();
  for (const file of files) map.set(file.id, { ...file, children: [] });
  const roots: TreeNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
    for (const node of nodes) sort(node.children);
  };
  sort(roots);
  return roots;
}

function subtreeMatches(node: TreeNode, query: string): boolean {
  return node.name.toLowerCase().includes(query) || node.children.some((child) => subtreeMatches(child, query));
}
