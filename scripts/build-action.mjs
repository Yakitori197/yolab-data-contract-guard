/**
 * Bundle the GitHub Action into a single self-contained CommonJS file at
 * dist/index.cjs so it can run on the Action's node24 runtime without a
 * node_modules install. The `.cjs` extension forces CommonJS regardless of the
 * package's "type": "module". Run via `npm run build:action`.
 */
import { build } from 'esbuild';

await build({
  entryPoints: ['src/action/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  outfile: 'dist/index.cjs',
  legalComments: 'none',
  logLevel: 'info',
});

console.log('Bundled GitHub Action -> dist/index.cjs');
