"use client";

import { useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { GitCommitHorizontal, GitMerge, Tag } from "lucide-react";
import type { GitRepository } from "@/lib/git-engine/types";
import { commitList } from "@/lib/git-engine/engine";
import { refDecorations } from "@/lib/git-engine/repository";
import { shortHash } from "@/lib/git-engine/hash";
import { cn, relativeTime } from "@/lib/utils";

type CommitNodeData = {
  hash: string;
  message: string;
  author: string;
  timestamp: number;
  decorations: string[];
  parents: number;
  isHead: boolean;
  selected: boolean;
  lane: number;
};

type CommitFlowNode = Node<CommitNodeData, "commit">;

function CommitNode({ data }: NodeProps<CommitFlowNode>) {
  const branchDecorations = data.decorations.filter((decoration) => !decoration.startsWith("tag:"));
  const tags = data.decorations.filter((decoration) => decoration.startsWith("tag:"));
  return (
    <div
      className={cn(
        "w-[172px] rounded-xl border bg-surface-2/95 px-2.5 py-2 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.9)] backdrop-blur transition-colors",
        data.selected
          ? "border-accent/70 shadow-[0_0_0_1px_rgba(62,224,161,0.25),0_14px_40px_-18px_var(--accent)]"
          : data.isHead
            ? "border-accent/35"
            : "border-line hover:border-line-strong",
      )}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent" />
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded-full",
            data.isHead ? "bg-accent/15 text-accent" : "bg-elevated text-ink-3",
          )}
        >
          {data.parents > 1 ? <GitMerge className="size-2.5" /> : <GitCommitHorizontal className="size-2.5" />}
        </span>
        <span className="truncate font-mono text-[9.5px] text-ink-3">{shortHash(data.hash)}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-[10.5px] font-medium leading-snug text-ink">{data.message}</p>
      <p className="mt-1 truncate text-[9px] text-ink-3">
        {data.author} · {relativeTime(data.timestamp)}
      </p>
      {(branchDecorations.length > 0 || tags.length > 0) && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {branchDecorations.slice(0, 2).map((decoration) => (
            <span
              key={decoration}
              className={cn(
                "max-w-full truncate rounded px-1 py-px font-mono text-[8px]",
                decoration.startsWith("HEAD")
                  ? "bg-accent/15 text-accent"
                  : "bg-blue/10 text-blue",
              )}
            >
              {decoration}
            </span>
          ))}
          {tags.slice(0, 1).map((tag) => (
            <span key={tag} className="flex items-center gap-0.5 rounded bg-amber/10 px-1 py-px font-mono text-[8px] text-amber">
              <Tag className="size-2" /> {tag.replace("tag: ", "")}
            </span>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className="!bg-transparent" />
    </div>
  );
}

const nodeTypes = { commit: CommitNode };

export function CommitGraph({
  repo,
  selectedCommit,
  onSelectCommit,
  limit = 80,
}: {
  repo: GitRepository;
  selectedCommit: string | null;
  onSelectCommit: (hash: string | null) => void;
  limit?: number;
}) {
  const { nodes, edges } = useMemo(() => {
    const commits = commitList(repo, limit);
    const byHash = new Map(commits.map((commit) => [commit.hash, commit]));

    // Vertical lanes: main/current branch first, then other branches.
    const laneByHash = new Map<string, number>();
    const orderedBranches = Object.values(repo.branches).sort((a, b) => {
      const aCurrent = repo.head.type === "branch" && repo.head.branch === a.name;
      const bCurrent = repo.head.type === "branch" && repo.head.branch === b.name;
      if (aCurrent !== bCurrent) return Number(bCurrent) - Number(aCurrent);
      if (a.name === "main") return -1;
      if (b.name === "main") return 1;
      return a.name.localeCompare(b.name);
    });

    orderedBranches.forEach((branch, lane) => {
      let cursor: string | null = branch.commit;
      while (cursor && byHash.has(cursor) && !laneByHash.has(cursor)) {
        laneByHash.set(cursor, lane);
        cursor = byHash.get(cursor)?.parents[0] ?? null;
      }
    });

    let nextLane = orderedBranches.length;
    for (const commit of commits) {
      if (laneByHash.has(commit.hash)) continue;
      laneByHash.set(commit.hash, nextLane);
      nextLane += 1;
    }

    // Generation depth from root commits.
    const depth = new Map<string, number>();
    const computeDepth = (hash: string, seen = new Set<string>()): number => {
      if (depth.has(hash)) return depth.get(hash) ?? 0;
      if (seen.has(hash)) return 0;
      seen.add(hash);
      const commit = byHash.get(hash);
      if (!commit || commit.parents.length === 0) {
        depth.set(hash, 0);
        return 0;
      }
      const value =
        Math.max(...commit.parents.map((parent) => (byHash.has(parent) ? computeDepth(parent, seen) : 0))) + 1;
      depth.set(hash, value);
      return value;
    };
    for (const commit of commits) computeDepth(commit.hash);
    const maxDepth = Math.max(0, ...depth.values());

    const headHash =
      repo.head.type === "detached" ? repo.head.commit : repo.branches[repo.head.branch]?.commit ?? null;

    const nodes: CommitFlowNode[] = commits.map((commit) => {
      const lane = laneByHash.get(commit.hash) ?? 0;
      const generation = depth.get(commit.hash) ?? 0;
      return {
        id: commit.hash,
        type: "commit",
        position: { x: lane * 212, y: (maxDepth - generation) * 106 },
        data: {
          hash: commit.hash,
          message: commit.message,
          author: commit.author.name,
          timestamp: commit.timestamp,
          decorations: refDecorations(repo, commit.hash),
          parents: commit.parents.length,
          isHead: headHash === commit.hash,
          selected: selectedCommit === commit.hash,
          lane,
          hashForDisplay: commit.hash,
        },
        draggable: false,
        selectable: false,
      };
    });

    const edges: Edge[] = [];
    for (const commit of commits) {
      commit.parents.forEach((parent, index) => {
        if (!byHash.has(parent)) return;
        const isMerge = commit.parents.length > 1;
        edges.push({
          id: `${commit.hash}-${parent}`,
          source: commit.hash,
          target: parent,
          type: "smoothstep",
          animated: index === 0 && headHash === commit.hash,
          style: {
            stroke: isMerge ? "var(--violet)" : "var(--line-strong)",
            strokeWidth: isMerge ? 2 : 1.6,
            opacity: isMerge ? 0.8 : 0.65,
          },
          markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color: "var(--line-strong)" },
        });
      });
    }

    return { nodes, edges };
  }, [repo, selectedCommit, limit]);

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.22, maxZoom: 1 }}
        minZoom={0.25}
        maxZoom={1.4}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => onSelectCommit(node.id)}
        onPaneClick={() => onSelectCommit(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        className="bg-transparent"
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--line)" />
        <Controls
          showInteractive={false}
          className="!bottom-2 !left-2 !overflow-hidden !rounded-lg !border !border-line !bg-surface-2 !shadow-none [&>button]:!border-line [&>button]:!bg-surface-2 [&>button]:!text-ink-2 [&>button:hover]:!bg-elevated"
        />
      </ReactFlow>
    </div>
  );
}
