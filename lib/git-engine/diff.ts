import { blobHash, shortHash } from "./hash";
import type { FileMap, OutputLine } from "./types";

type DiffOp = {
  type: " " | "-" | "+";
  text: string;
  oldLine: number | null;
  newLine: number | null;
};

export interface FileDiff {
  path: string;
  before: string | null;
  after: string | null;
  additions: number;
  deletions: number;
  ops: DiffOp[];
}

function splitLines(content: string | null): string[] {
  if (content === null) return [];
  if (content === "") return [""];
  const lines = content.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function lineDiff(before: string[], after: string[]): DiffOp[] {
  const rows = before.length;
  const cols = after.length;

  // Guard against pathological diffs in the browser.
  if (rows * cols > 1_200_000) {
    const ops: DiffOp[] = [];
    before.forEach((text, index) => ops.push({ type: "-", text, oldLine: index + 1, newLine: null }));
    after.forEach((text, index) => ops.push({ type: "+", text, oldLine: null, newLine: index + 1 }));
    return ops;
  }

  const table: number[][] = Array.from({ length: rows + 1 }, () => Array<number>(cols + 1).fill(0));
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      table[i][j] =
        before[i] === after[j]
          ? (table[i + 1][j + 1] ?? 0) + 1
          : Math.max(table[i + 1][j] ?? 0, table[i][j + 1] ?? 0);
    }
  }

  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (before[i] === after[j]) {
      ops.push({ type: " ", text: before[i] ?? "", oldLine: i + 1, newLine: j + 1 });
      i += 1;
      j += 1;
    } else if ((table[i + 1][j] ?? 0) >= (table[i][j + 1] ?? 0)) {
      ops.push({ type: "-", text: before[i] ?? "", oldLine: i + 1, newLine: null });
      i += 1;
    } else {
      ops.push({ type: "+", text: after[j] ?? "", oldLine: null, newLine: j + 1 });
      j += 1;
    }
  }
  while (i < rows) {
    ops.push({ type: "-", text: before[i] ?? "", oldLine: i + 1, newLine: null });
    i += 1;
  }
  while (j < cols) {
    ops.push({ type: "+", text: after[j] ?? "", oldLine: null, newLine: j + 1 });
    j += 1;
  }
  return ops;
}

export function diffFileMaps(
  before: FileMap,
  after: FileMap,
  options: { includeUnchanged?: boolean } = {},
): FileDiff[] {
  const paths = new Set([...Object.keys(before), ...Object.keys(after)]);
  const diffs: FileDiff[] = [];
  for (const path of [...paths].sort()) {
    const beforeContent = before[path] ?? null;
    const afterContent = after[path] ?? null;
    if (beforeContent === afterContent && !options.includeUnchanged) continue;
    const ops = lineDiff(splitLines(beforeContent), splitLines(afterContent));
    diffs.push({
      path,
      before: beforeContent,
      after: afterContent,
      additions: ops.filter((op) => op.type === "+").length,
      deletions: ops.filter((op) => op.type === "-").length,
      ops,
    });
  }
  return diffs;
}

function hunkRanges(ops: DiffOp[], context = 3): Array<{ start: number; end: number }> {
  const changeIndexes: number[] = [];
  ops.forEach((op, index) => {
    if (op.type !== " ") changeIndexes.push(index);
  });
  if (changeIndexes.length === 0) return [];

  const ranges: Array<{ start: number; end: number }> = [];
  for (const index of changeIndexes) {
    const start = Math.max(0, index - context);
    const end = Math.min(ops.length, index + context + 1);
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else ranges.push({ start, end });
  }
  return ranges;
}

export function renderUnifiedDiff(diff: FileDiff): string[] {
  const lines: string[] = [];
  const beforeHash = diff.before === null ? "0000000" : shortHash(blobHash(diff.before));
  const afterHash = diff.after === null ? "0000000" : shortHash(blobHash(diff.after));
  lines.push(`diff --git a/${diff.path} b/${diff.path}`);
  if (diff.before === null) lines.push("new file mode 100644");
  if (diff.after === null) lines.push("deleted file mode 100644");
  if (diff.before !== null && diff.after !== null) lines.push(`index ${beforeHash}..${afterHash} 100644`);
  lines.push(diff.before === null ? "--- /dev/null" : `--- a/${diff.path}`);
  lines.push(diff.after === null ? "+++ /dev/null" : `+++ b/${diff.path}`);

  for (const range of hunkRanges(diff.ops)) {
    const slice = diff.ops.slice(range.start, range.end);
    const oldStart = slice.find((op) => op.oldLine !== null)?.oldLine ?? 0;
    const newStart = slice.find((op) => op.newLine !== null)?.newLine ?? 0;
    const oldCount = slice.filter((op) => op.type !== "+").length;
    const newCount = slice.filter((op) => op.type !== "-").length;
    lines.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    for (const op of slice) lines.push(`${op.type}${op.text}`);
  }
  return lines;
}

export function renderDiffLines(diffs: FileDiff[]): OutputLine[] {
  const lines: OutputLine[] = [];
  for (const diff of diffs) {
    for (const line of renderUnifiedDiff(diff)) {
      if (line.startsWith("diff --git") || line.startsWith("index ") || line.startsWith("new file") || line.startsWith("deleted file")) {
        lines.push({ text: line, tone: "muted", bold: true });
      } else if (line.startsWith("@@")) {
        lines.push({ text: line, tone: "info" });
      } else if (line.startsWith("+++") || line.startsWith("---")) {
        lines.push({ text: line, tone: "muted", bold: true });
      } else if (line.startsWith("+")) {
        lines.push({ text: line, tone: "success" });
      } else if (line.startsWith("-")) {
        lines.push({ text: line, tone: "error" });
      } else {
        lines.push({ text: line, tone: "muted" });
      }
    }
  }
  return lines;
}

export function diffStat(diffs: FileDiff[]): string {
  const additions = diffs.reduce((total, diff) => total + diff.additions, 0);
  const deletions = diffs.reduce((total, diff) => total + diff.deletions, 0);
  return `${diffs.length} file${diffs.length === 1 ? "" : "s"} changed, ${additions} insertion${additions === 1 ? "" : "s"}(+), ${deletions} deletion${deletions === 1 ? "" : "s"}(-)`;
}

export function diffStatLines(diffs: FileDiff[]): OutputLine[] {
  const lines: OutputLine[] = [];
  const max = Math.max(1, ...diffs.map((diff) => diff.additions + diff.deletions));
  for (const diff of diffs) {
    const total = diff.additions + diff.deletions;
    const barLength = Math.max(1, Math.round((total / max) * 24));
    const addLength = total === 0 ? 0 : Math.round((diff.additions / total) * barLength);
    lines.push({
      text: ` ${diff.path.padEnd(34).slice(0, 34)} | ${String(total).padStart(3)} ${"+".repeat(addLength)}${"-".repeat(Math.max(0, barLength - addLength))}`,
      tone: "muted",
    });
  }
  const additions = diffs.reduce((total, diff) => total + diff.additions, 0);
  const deletions = diffs.reduce((total, diff) => total + diff.deletions, 0);
  lines.push({ text: ` ${diffs.length} file${diffs.length === 1 ? "" : "s"} changed, ${additions} insertion${additions === 1 ? "" : "s"}(+), ${deletions} deletion${deletions === 1 ? "" : "s"}(-)` });
  return lines;
}
