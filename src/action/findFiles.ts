/**
 * Resolve the Action's `paths` input to data files with Node's built-in
 * `fs.glob` (the Action always runs on the node24 runtime).
 *
 * This replaces `@actions/glob`, whose latest release still calls
 * `Minimatch#matchOne()` — removed in minimatch 11, the first line that fixes
 * GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. Keeping it would have meant
 * shipping a known-vulnerable minimatch inside the Action bundle.
 *
 * `paths` format (same conventions as other GitHub Actions):
 * - one pattern per line; blank lines and lines starting with `#` are ignored;
 * - a line starting with `!` excludes whatever that pattern matches;
 * - relative patterns resolve against `cwd` (the workspace in a real run);
 * - on Windows `\` is a path separator, elsewhere it escapes the next character.
 *
 * Results are absolute paths of regular files only (symlinks are followed,
 * directories and broken links are skipped), de-duplicated and sorted so a run
 * is reproducible. Like most glob tools, `*` and `**` do not match names that
 * start with `.`; name such a segment explicitly (for example `.data/*.csv`).
 */
import { glob, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

export interface PathPatterns {
  include: string[];
  exclude: string[];
}

export function parsePathsInput(input: string, platform: NodeJS.Platform = process.platform): PathPatterns {
  const include: string[] = [];
  const exclude: string[] = [];
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    const negated = line.startsWith('!');
    let pattern = (negated ? line.slice(1) : line).trim();
    if (pattern === '') continue;
    if (platform === 'win32') pattern = pattern.replace(/\\/g, '/');
    (negated ? exclude : include).push(pattern);
  }
  return { include, exclude };
}

async function collect(patterns: string[], cwd: string): Promise<string[]> {
  const found: string[] = [];
  for await (const entry of glob(patterns, { cwd })) {
    found.push(resolve(cwd, entry));
  }
  return found;
}

async function isRegularFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    // Broken symlink or a file removed mid-scan: not a usable data file.
    return false;
  }
}

export async function findDataFiles(input: string, cwd: string = process.cwd()): Promise<string[]> {
  const { include, exclude } = parsePathsInput(input);
  if (include.length === 0) return [];

  const excluded = new Set(exclude.length > 0 ? await collect(exclude, cwd) : []);
  const files = new Set<string>();
  for (const candidate of await collect(include, cwd)) {
    if (files.has(candidate) || excluded.has(candidate)) continue;
    if (await isRegularFile(candidate)) files.add(candidate);
  }
  return [...files].sort();
}
