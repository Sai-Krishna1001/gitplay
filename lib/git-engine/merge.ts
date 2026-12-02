import { buildConflictMarker } from "./repository";
import type { Conflict, FileMap } from "./types";

export interface TreeMergeResult {
  files: FileMap;
  conflicts: Conflict[];
  /** Working-tree representation including conflict markers. */
  working: FileMap;
}

function read(map: FileMap, path: string): string | null {
  return Object.prototype.hasOwnProperty.call(map, path) ? map[path] ?? null : null;
}

/**
 * Three-way merge of complete file snapshots.
 *
 * A path resolves cleanly when one side matches the merge base, or when both
 * sides agree. Everything else becomes a conflict with an explicit base/ours/
 * theirs payload so the UI can offer side-by-side resolution.
 */
export function mergeTrees(
  base: FileMap,
  ours: FileMap,
  theirs: FileMap,
  labels: { ours: string; theirs: string } = { ours: "HEAD", theirs: "incoming" },
): TreeMergeResult {
  const paths = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]);
  const files: FileMap = {};
  const working: FileMap = {};
  const conflicts: Conflict[] = [];

  for (const path of [...paths].sort()) {
    const baseContent = read(base, path);
    const oursContent = read(ours, path);
    const theirsContent = read(theirs, path);

    if (oursContent === theirsContent) {
      if (oursContent !== null) files[path] = oursContent;
      continue;
    }
    if (oursContent === baseContent) {
      if (theirsContent !== null) files[path] = theirsContent;
      continue;
    }
    if (theirsContent === baseContent) {
      if (oursContent !== null) files[path] = oursContent;
      continue;
    }

    const markerContent = buildConflictMarker(
      { ours: oursContent, theirs: theirsContent },
      labels.ours,
      labels.theirs,
    );
    conflicts.push({
      path,
      base: baseContent,
      ours: oursContent,
      theirs: theirsContent,
      resolved: false,
      markerContent,
    });
    if (oursContent !== null) files[path] = oursContent;
    working[path] = markerContent;
  }

  return {
    files,
    conflicts,
    working: { ...files, ...working },
  };
}

export function unresolvedConflicts(conflicts: Conflict[]): Conflict[] {
  return conflicts.filter((conflict) => !conflict.resolved);
}

export function hasConflictMarkers(content: string): boolean {
  return /^<{7} /m.test(content) && /^={7}$/m.test(content) && /^>{7} /m.test(content);
}

/** Parse conflict markers into their three sections for the resolution UI. */
export function parseConflictMarkers(content: string): {
  before: string;
  ours: string;
  theirs: string;
  after: string;
} | null {
  const start = content.indexOf("<<<<<<< ");
  if (start < 0) return null;
  const middle = content.indexOf("\n=======\n", start);
  if (middle < 0) return null;
  const endMarker = content.indexOf("\n>>>>>>> ", middle);
  if (endMarker < 0) return null;
  const endLine = content.indexOf("\n", endMarker + 1);
  return {
    before: content.slice(0, start),
    ours: content.slice(content.indexOf("\n", start) + 1, middle + 1),
    theirs: content.slice(middle + "\n=======\n".length, endMarker + 1),
    after: endLine >= 0 ? content.slice(endLine + 1) : "",
  };
}
