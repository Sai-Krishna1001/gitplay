/** Split a command line into tokens, respecting single/double quotes and escapes. */
export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let escaping = false;
  let hasContent = false;

  for (const char of input) {
    if (escaping) {
      current += char;
      escaping = false;
      hasContent = true;
      continue;
    }
    if (char === "\\" && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      hasContent = true;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      hasContent = true;
      continue;
    }
    if (char === " " || char === "\t") {
      if (hasContent) {
        tokens.push(current);
        current = "";
        hasContent = false;
      }
      continue;
    }
    current += char;
    hasContent = true;
  }
  if (hasContent) tokens.push(current);
  return tokens;
}

export class ParsedArgs {
  readonly positionals: string[] = [];
  readonly flags = new Set<string>();
  readonly values = new Map<string, string[]>();
  readonly raw: string[];

  constructor(tokens: string[], valueFlags: string[] = []) {
    this.raw = [...tokens];
    const valueSet = new Set(valueFlags);
    let afterSeparator = false;

    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index] ?? "";
      if (afterSeparator) {
        this.positionals.push(token);
        continue;
      }
      if (token === "--") {
        afterSeparator = true;
        continue;
      }
      if (token.startsWith("--")) {
        const equals = token.indexOf("=");
        if (equals >= 0) {
          const name = token.slice(0, equals);
          this.flags.add(name);
          this.values.set(name, [...(this.values.get(name) ?? []), token.slice(equals + 1)]);
        } else if (valueSet.has(token)) {
          const value = tokens[index + 1];
          if (value !== undefined) index += 1;
          this.flags.add(token);
          if (value !== undefined) this.values.set(token, [...(this.values.get(token) ?? []), value]);
        } else {
          this.flags.add(token);
        }
        continue;
      }
      if (token.startsWith("-") && token.length > 1) {
        // Expand combined short options, e.g. -am -> -a -m
        const chars = token.slice(1).split("");
        for (let charIndex = 0; charIndex < chars.length; charIndex += 1) {
          const flag = `-${chars[charIndex]}`;
          if (valueSet.has(flag)) {
            this.flags.add(flag);
            const inline = chars.slice(charIndex + 1).join("");
            if (inline) {
              this.values.set(flag, [...(this.values.get(flag) ?? []), inline]);
              charIndex = chars.length;
            } else {
              const value = tokens[index + 1];
              if (value !== undefined) {
                index += 1;
                this.values.set(flag, [...(this.values.get(flag) ?? []), value]);
              }
            }
            break;
          }
          this.flags.add(flag);
        }
        continue;
      }
      this.positionals.push(token);
    }
  }

  has(...names: string[]): boolean {
    return names.some((name) => this.flags.has(name));
  }

  value(...names: string[]): string | undefined {
    for (const name of names) {
      const values = this.values.get(name);
      if (values && values.length > 0) return values[values.length - 1];
    }
    return undefined;
  }

  allValues(...names: string[]): string[] {
    for (const name of names) {
      const values = this.values.get(name);
      if (values && values.length > 0) return values;
    }
    return [];
  }

  positional(index: number): string | undefined {
    return this.positionals[index];
  }

  get rest(): string {
    return this.raw.join(" ");
  }
}

export interface ParsedCommandLine {
  raw: string;
  tokens: string[];
  program: string;
  subcommand: string;
  args: string[];
}

const SHELL_COMMANDS = new Set([
  "clear",
  "help",
  "ls",
  "cat",
  "pwd",
  "touch",
  "echo",
  "whoami",
  "date",
  "open",
  "history",
]);

export function parseCommandLine(input: string): ParsedCommandLine {
  const tokens = tokenize(input.trim());
  const program = tokens[0] ?? "";
  if (program === "git") {
    return {
      raw: input.trim(),
      tokens,
      program: "git",
      subcommand: tokens[1] ?? "",
      args: tokens.slice(2),
    };
  }
  if (SHELL_COMMANDS.has(program)) {
    return {
      raw: input.trim(),
      tokens,
      program,
      subcommand: program,
      args: tokens.slice(1),
    };
  }
  // Allow omitting "git" for a friendlier terminal (e.g. `status`, `commit -m`).
  return {
    raw: input.trim(),
    tokens,
    program: "git",
    subcommand: program,
    args: tokens.slice(1),
  };
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) dp[i][0] = i;
  for (let j = 0; j < cols; j += 1) dp[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      dp[i][j] = Math.min(
        (dp[i - 1][j] ?? 0) + 1,
        (dp[i][j - 1] ?? 0) + 1,
        (dp[i - 1][j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length] ?? 0;
}

export function suggestCommand(input: string, commands: string[]): string | null {
  let best: { command: string; distance: number } | null = null;
  for (const command of commands) {
    const distance = levenshtein(input, command);
    if (!best || distance < best.distance) best = { command, distance };
  }
  if (!best) return null;
  return best.distance <= Math.max(2, Math.floor(input.length / 3)) ? best.command : null;
}
