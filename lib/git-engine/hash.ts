/**
 * Deterministic pseudo-hashes.
 *
 * Git uses SHA-1/SHA-256 over canonical object contents. We only need stable,
 * collision-resistant-enough identifiers that look and behave like Git hashes
 * inside the browser, computed synchronously. Five FNV-1a passes with distinct
 * seeds produce a 40-character hexadecimal id.
 */

function fnv1a(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
    hash = (hash << 13) | (hash >>> 19);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  return hash >>> 0;
}

export function hashString(input: string): string {
  const seeds = [
    0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f,
  ];
  return seeds
    .map((seed) => fnv1a(input, seed).toString(16).padStart(8, "0"))
    .join("");
}

export function blobHash(content: string): string {
  return hashString(`blob\u0000${content}`);
}

export function treeHash(files: Record<string, string>): string {
  const canonical = Object.keys(files)
    .sort()
    .map((path) => `${path}\u0000${blobHash(files[path] ?? "")}`)
    .join("\n");
  return hashString(`tree\u0000${canonical}`);
}

export function commitHash(input: {
  tree: string;
  parents: string[];
  message: string;
  author: { name: string; email: string };
  timestamp: number;
}): string {
  return hashString(
    [
      "commit",
      input.tree,
      input.parents.join(","),
      input.message,
      `${input.author.name} <${input.author.email}>`,
      String(input.timestamp),
    ].join("\u0000"),
  );
}

export function shortHash(hash: string | null | undefined, length = 7): string {
  if (!hash) return "0000000";
  return hash.slice(0, length);
}
