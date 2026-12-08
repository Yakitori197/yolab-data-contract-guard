/**
 * Resolve the Action's `paths` input to data files.
 *
 * This replaces `@actions/glob`, whose latest release still calls
 * `Minimatch#matchOne()` — removed in minimatch 11, the first line that fixes
 * GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. Matching uses minimatch 11
 * directly; the directory walk is ours so that it can follow symbolic links
 * the way `@actions/glob` did (Node's `fs.glob` does not descend into
 * symlinked directories, which would silently drop files — a false green).
 *
 * `paths` format (same conventions as other GitHub Actions):
 * - one pattern per line; blank lines and lines starting with `#` are ignored
 *   (a `#` later in a line is part of the pattern, not a comment);
 * - a line starting with `!` excludes files that pattern matches;
 * - relative patterns resolve against `cwd` (the workspace in a real run);
 * - on Windows `\` is a path separator and matching is case-insensitive;
 *   elsewhere `\` escapes the next character.
 *
 * Results are absolute paths of regular files only. Symbolic links to files
 * and directories are followed; a directory reached twice through links is
 * walked once (cycle-safe); broken links are skipped. Results are
 * de-duplicated and sorted so a run is reproducible. Like most glob tools,
 * `*` and `**` do not match names that start with `.`; name such a segment
 * explicitly (for example `.data/*.csv`).
 */
import { readdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, posix, resolve } from 'node:path';

import { escape, Minimatch } from 'minimatch';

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

const isWindows = process.platform === 'win32';
const GLOB_MAGIC = /[*?[\]{}()!+@]/;

const toPosix = (path: string): string => (isWindows ? path.replace(/\\/g, '/') : path);

interface CompiledPattern {
  matcher: Minimatch;
  /** Absolute, native-separator directory where the walk starts. */
  root: string;
}

function compile(pattern: string, cwd: string): CompiledPattern {
  const absolute = isAbsolute(pattern);
  const segments = pattern.split('/');
  const literal: string[] = [];
  for (const segment of segments.slice(0, -1)) {
    if (GLOB_MAGIC.test(segment) || segment.includes('\\')) break;
    literal.push(segment);
  }
  const literalPrefix = literal.join('/');
  const root = absolute ? resolve(literalPrefix === '' ? '/' : literalPrefix) : resolve(cwd, literalPrefix);
  // Escape the working directory so folder names such as "data (2024)" or
  // "[raw]" are matched literally rather than read as glob syntax.
  const full = posix.normalize(absolute ? pattern : `${escape(toPosix(resolve(cwd)))}/${pattern}`);
  const matcher = new Minimatch(full, { dot: false, nocase: isWindows, platform: 'linux' });
  return { matcher, root };
}

async function safeStat(path: string) {
  try {
    return await stat(path); // follows symbolic links
  } catch {
    return null; // broken link, permission problem, or removed mid-scan
  }
}

async function walk(pattern: CompiledPattern, found: Set<string>): Promise<void> {
  const rootStat = await safeStat(pattern.root);
  if (!rootStat) return;
  if (rootStat.isFile()) {
    if (pattern.matcher.match(toPosix(pattern.root))) found.add(pattern.root);
    return;
  }
  if (!rootStat.isDirectory()) return;

  const visited = new Set<string>();
  const stack = [pattern.root];
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    let real: string;
    try {
      real = await realpath(dir);
    } catch {
      continue;
    }
    if (visited.has(real)) continue; // symlink cycle or a second route to the same directory
    visited.add(real);

    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      const path = join(dir, name);
      const info = await safeStat(path);
      if (!info) continue;
      const posix = toPosix(path);
      if (info.isDirectory()) {
        if (pattern.matcher.match(posix, true)) stack.push(path);
      } else if (info.isFile() && pattern.matcher.match(posix)) {
        found.add(path);
      }
    }
  }
}

export async function findDataFiles(input: string, cwd: string = process.cwd()): Promise<string[]> {
  const { include, exclude } = parsePathsInput(input);
  if (include.length === 0) return [];

  const found = new Set<string>();
  for (const pattern of include) await walk(compile(pattern, cwd), found);

  const exclusions = exclude.map((pattern) => compile(pattern, cwd).matcher);
  return [...found].filter((file) => !exclusions.some((m) => m.match(toPosix(file)))).sort();
}
