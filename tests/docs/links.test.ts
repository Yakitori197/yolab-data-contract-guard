import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards the documentation hub: every RELATIVE link in every Markdown file must
 * point at a file/directory that exists, and the key docs must be present. This
 * catches broken cross-links when docs are moved or renamed.
 */

const REPO_ROOT = process.cwd();
const SKIP_DIRS = new Set(['node_modules', 'lib', 'dist', 'coverage', '.git']);

function listMarkdown(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      out.push(...listMarkdown(full));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

/** Inline `[text](target)` links, ignoring HTML comments and code (fenced/inline). */
function extractRelativeLinks(markdown: string): string[] {
  const cleaned = markdown
    .replace(/<!--[\s\S]*?-->/g, '') // drop HTML comments (e.g. badge placeholders)
    .replace(/```[\s\S]*?```/g, '') // drop fenced code blocks
    .replace(/`[^`]*`/g, ''); // drop inline code
  const targets: string[] = [];
  const linkRe = /\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = linkRe.exec(cleaned)) !== null) {
    const raw = (match[1] ?? '').trim();
    if (/^(https?:|mailto:|tel:|#)/i.test(raw)) continue; // external / anchor-only
    const target = raw.split('#')[0]?.split('?')[0] ?? '';
    if (target.length > 0) targets.push(target);
  }
  return targets;
}

describe('documentation links', () => {
  it('every relative Markdown link resolves to an existing file or directory', () => {
    const broken: string[] = [];
    for (const file of listMarkdown(REPO_ROOT)) {
      for (const target of extractRelativeLinks(readFileSync(file, 'utf8'))) {
        const resolved = resolve(dirname(file), target);
        if (!existsSync(resolved)) {
          broken.push(`${relative(REPO_ROOT, file)} -> ${target}`);
        }
      }
    }
    expect(broken, `Broken relative links:\n${broken.join('\n')}`).toEqual([]);
  });

  it('the documentation hub and its key documents exist', () => {
    const required = [
      'docs/README.md',
      'docs/architecture.md',
      'docs/dependencies.md',
      'docs/development.md',
      'docs/testing.md',
      'docs/findings-and-reports.md',
      'docs/limits-and-performance.md',
      'docs/troubleshooting.md',
      'docs/cli.md',
      'docs/contract-format.md',
      'docs/github-action.md',
      'docs/release-process.md',
      'docs/security-model.md',
      'README.md',
      'SECURITY.md',
      'PRIVACY.md',
      'CONTRIBUTING.md',
      'CHANGELOG.md',
      'LICENSE',
    ];
    const missing = required.filter((rel) => !existsSync(join(REPO_ROOT, rel)));
    expect(missing, `Missing required docs:\n${missing.join('\n')}`).toEqual([]);
  });
});
