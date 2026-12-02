"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileJson2,
  FilePlus2,
  FileText,
  File as FileIcon,
  Folder,
  FolderOpen,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface WorkingFile {
  path: string;
  status: string;
  tracked: boolean;
}

interface TreeFolder {
  type: "folder";
  name: string;
  path: string;
  children: TreeNode[];
}

interface TreeFile {
  type: "file";
  name: string;
  path: string;
  status: string;
  tracked: boolean;
}

type TreeNode = TreeFolder | TreeFile;

function buildTree(files: WorkingFile[]): TreeNode[] {
  const root: TreeFolder = { type: "folder", name: "", path: "", children: [] };
  for (const file of files) {
    const parts = file.path.split("/");
    let cursor = root;
    parts.forEach((part, index) => {
      const isLeaf = index === parts.length - 1;
      const path = parts.slice(0, index + 1).join("/");
      if (isLeaf) {
        cursor.children.push({
          type: "file",
          name: part,
          path: file.path,
          status: file.status,
          tracked: file.tracked,
        });
      } else {
        let folder = cursor.children.find(
          (child): child is TreeFolder => child.type === "folder" && child.name === part,
        );
        if (!folder) {
          folder = { type: "folder", name: part, path, children: [] };
          cursor.children.push(folder);
        }
        cursor = folder;
      }
    });
  }
  const sortNodes = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .map((node) => (node.type === "folder" ? { ...node, children: sortNodes(node.children) } : node))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  return sortNodes(root.children);
}

const STATUS_COLORS: Record<string, string> = {
  A: "text-accent",
  M: "text-amber",
  D: "text-red",
  "?": "text-blue",
  U: "text-red",
};

function FileGlyph({ path }: { path: string }) {
  const extension = path.split(".").pop()?.toLowerCase();
  if (extension === "json") return <FileJson2 className="size-3.5 text-amber/80" />;
  if (["ts", "tsx", "js", "jsx"].includes(extension ?? "")) return <FileCode2 className="size-3.5 text-blue/80" />;
  if (["md", "txt"].includes(extension ?? "")) return <FileText className="size-3.5 text-ink-3" />;
  return <FileIcon className="size-3.5 text-ink-3" />;
}

function TreeRow({
  node,
  depth,
  selectedPath,
  onSelectFile,
  onDeleteFile,
}: {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
  onDeleteFile?: (path: string) => void;
}) {
  const [open, setOpen] = useState(true);

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="group flex w-full items-center gap-1.5 rounded-md py-[3px] pr-2 text-left text-[11.5px] text-ink-2 hover:bg-surface-2"
          style={{ paddingLeft: 6 + depth * 12 }}
        >
          {open ? (
            <ChevronDown className="size-3 shrink-0 text-ink-3" />
          ) : (
            <ChevronRight className="size-3 shrink-0 text-ink-3" />
          )}
          {open ? (
            <FolderOpen className="size-3.5 shrink-0 text-accent/70" />
          ) : (
            <Folder className="size-3.5 shrink-0 text-accent/70" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {open &&
          node.children.map((child) => (
            <TreeRow
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelectFile={onSelectFile}
              onDeleteFile={onDeleteFile}
            />
          ))}
      </div>
    );
  }

  const selected = selectedPath === node.path;
  return (
    <div
      className={cn(
        "group flex items-center gap-1.5 rounded-md py-[3px] pr-1 transition-colors",
        selected ? "bg-accent/[0.09] text-ink shadow-[inset_0_0_0_1px_rgba(62,224,161,0.14)]" : "text-ink-2 hover:bg-surface-2",
      )}
      style={{ paddingLeft: 21 + depth * 12 }}
    >
      <button
        type="button"
        onClick={() => onSelectFile(node.path)}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11.5px]"
        title={node.path}
      >
        <FileGlyph path={node.path} />
        <span className={cn("truncate", !node.tracked && "italic text-ink-2")}>{node.name}</span>
      </button>
      {node.status !== " " && (
        <span className={cn("font-mono text-[9px] font-semibold", STATUS_COLORS[node.status] ?? "text-ink-3")}>
          {node.status}
        </span>
      )}
      {onDeleteFile && (
        <button
          type="button"
          onClick={() => onDeleteFile(node.path)}
          className="ml-0.5 hidden rounded p-0.5 text-ink-3 hover:bg-red/10 hover:text-red group-hover:block"
          title="Delete file"
          aria-label={`Delete ${node.path}`}
        >
          <Trash2 className="size-3" />
        </button>
      )}
    </div>
  );
}

export function FileExplorer({
  files,
  selectedPath,
  onSelectFile,
  onCreate,
  onDeleteFile,
}: {
  files: WorkingFile[];
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
  onCreate?: () => void;
  onDeleteFile?: (path: string) => void;
}) {
  const tree = useMemo(() => buildTree(files), [files]);
  const changed = files.filter((file) => file.status !== " ").length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-line px-2.5">
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-3">Explorer</span>
        <div className="flex items-center gap-1">
          <span className="font-mono text-[9px] text-ink-3">
            {files.length} files{changed ? ` · ${changed} changed` : ""}
          </span>
          {onCreate && (
            <Button variant="ghost" size="icon" className="size-6" onClick={onCreate} title="New file" aria-label="New file">
              <FilePlus2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {tree.length === 0 ? (
          <div className="px-3 py-8 text-center text-[11px] leading-relaxed text-ink-3">
            The working tree is empty. Create a file or run <span className="font-mono text-ink-2">git clone</span>.
          </div>
        ) : (
          tree.map((node) => (
            <TreeRow
              key={node.path}
              node={node}
              depth={0}
              selectedPath={selectedPath}
              onSelectFile={onSelectFile}
              onDeleteFile={onDeleteFile}
            />
          ))
        )}
      </div>
    </div>
  );
}
