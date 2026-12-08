/**
 * Verify the npm package a user would actually install — not the source tree.
 *
 * 1. `npm pack` the already-built project (run `npm run build` first).
 * 2. Check the tarball's file list (bin target and schemas in; src/tests/dist out).
 * 3. Install the .tgz into a throwaway consumer project.
 * 4. Run the installed `yolab-data-contract` bin through `npm exec` and assert
 *    exit codes 0 / 1 / 2 plus the privacy promise (a synthetic marker placed in
 *    the data never appears in any output, nor does the absolute temp path).
 *
 * Usage: node scripts/smoke-packed-cli.mjs [--keep]
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const binName = Object.keys(pkg.bin)[0];
const binTarget = pkg.bin[binName];
const isWindows = process.platform === 'win32';
const keep = process.argv.includes('--keep');
const MARKER = 'SYNTHETIC-SECRET-MARKER';

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && detail ? `\n      ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function quoteForCmd(arg) {
  if (/["%^&|<>!]/.test(arg)) throw new Error(`refusing to pass a shell-special argument to cmd.exe: ${arg}`);
  return /\s/.test(arg) ? `"${arg}"` : arg;
}

function npm(args, cwd) {
  const options = { cwd, encoding: 'utf8' };
  // npm is a .cmd shim on Windows, which Node only spawns through a shell, so
  // build the command line ourselves (quoting paths that contain spaces).
  if (isWindows) return spawnSync(['npm.cmd', ...args.map(quoteForCmd)].join(' '), { ...options, shell: true });
  return spawnSync('npm', args, options);
}

if (!existsSync(join(root, binTarget))) {
  console.error(`${binTarget} is missing — run "npm run build" before this script.`);
  process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), 'dcg-pack-'));
try {
  // 1–2. Pack and inspect the tarball.
  const pack = npm(['pack', '--json', '--pack-destination', work], root);
  if (pack.status !== 0) throw new Error(`npm pack failed:\n${pack.stderr}`);
  const [packed] = JSON.parse(pack.stdout);
  const files = packed.files.map((f) => f.path.replace(/\\/g, '/'));
  check(`tarball ${packed.filename} contains ${binTarget}`, files.includes(binTarget.replace(/^\.\//, '')));
  check('tarball contains the contract JSON Schema', files.some((f) => f.startsWith('schemas/')));
  const leaked = files.filter((f) => /^(src|tests|dist|examples|fixtures|scripts)\//.test(f));
  check('tarball excludes src/tests/dist/examples/fixtures/scripts', leaked.length === 0, leaked.join(', '));

  // 3. Install into an isolated consumer project.
  const consumer = join(work, 'consumer');
  mkdirSync(join(consumer, 'data'), { recursive: true });
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: 'dcg-consumer', private: true }));
  const install = npm(
    ['install', join(work, packed.filename), '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock'],
    consumer,
  );
  if (install.status !== 0) throw new Error(`npm install of the tarball failed:\n${install.stderr}`);
  const shim = join(consumer, 'node_modules', '.bin', isWindows ? `${binName}.cmd` : binName);
  check(`installed bin shim node_modules/.bin/${binName} exists`, existsSync(shim));

  for (const file of ['orders.csv', 'orders-breaking.csv', 'orders.contract.yml']) {
    copyFileSync(join(root, 'examples', 'basic', file), join(consumer, 'data', file));
  }
  writeFileSync(
    join(consumer, 'data', 'orders-sensitive.csv'),
    [
      'order_id,sku,quantity,unit_price,ordered_at,status,is_gift',
      `${MARKER}-ID,SKU-${MARKER},2,19.99,2026-01-05,${MARKER}-STATUS,false`,
      `ORD-000002,SKU-1002,1,5.50,2026-01-05,${MARKER}-STATUS,true`,
      '',
    ].join('\n'),
  );

  // 4. Exercise the installed CLI.
  const cli = (...args) => npm(['exec', '--no', '--', binName, ...args], consumer);
  const contract = ['--contract', 'data/orders.contract.yml'];

  const version = cli('--version');
  check(`--version prints ${pkg.version}`, version.status === 0 && version.stdout.includes(pkg.version), version.stderr);

  const pass = cli('check', 'data/orders.csv', ...contract);
  check('check on conforming data exits 0', pass.status === 0, `exit ${pass.status}: ${pass.stderr}`);

  const breaking = cli('check', 'data/orders-breaking.csv', ...contract);
  check('check on breaking data exits 1', breaking.status === 1, `exit ${breaking.status}: ${breaking.stderr}`);

  const missing = cli('check', 'data/does-not-exist.csv', ...contract);
  check('check on a missing input exits 2', missing.status === 2, `exit ${missing.status}`);

  const json = cli('check', 'data/orders-breaking.csv', ...contract, '--format', 'json');
  let parsed = null;
  try {
    parsed = JSON.parse(json.stdout);
  } catch {
    // reported below
  }
  check('--format json writes valid JSON to stdout', parsed !== null && json.status === 1, json.stdout.slice(0, 200));

  for (const format of ['text', 'markdown', 'json']) {
    const run = cli('check', 'data/orders-sensitive.csv', ...contract, '--format', format);
    const output = run.stdout + run.stderr;
    check(`sensitive data (${format}) fails with exit 1`, run.status === 1, `exit ${run.status}`);
    check(`sensitive data (${format}) output omits the synthetic marker`, !output.includes(MARKER));
    check(`sensitive data (${format}) output omits the absolute work path`, !output.includes(work));
  }

  const init = cli('init', 'data/orders-sensitive.csv');
  check('init exits 0 and prints a contract', init.status === 0 && init.stdout.includes('datasets'), init.stderr);
  check('init output omits the synthetic marker', !(init.stdout + init.stderr).includes(MARKER));
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  failures += 1;
} finally {
  if (keep) console.log(`Kept work directory: ${work}`);
  else rmSync(work, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`\n${failures} packed-CLI check(s) failed.`);
  process.exit(1);
}
console.log('\nPacked CLI verified: installed bin, exit codes 0/1/2, no raw values or absolute paths in output.');
