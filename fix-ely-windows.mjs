#!/usr/bin/env node
/**
 * ElyApiClient - Windows build fix.
 *
 * `npm run compile` dies with `spawnSync npx.cmd EINVAL` on Windows because
 * scripts/package.mjs (and test/setup/buildWorker.ts) launch TypeScript through
 * the `npx.cmd` shim. Since Node 20.12 / 21.7 (CVE-2024-27980 hardening),
 * child_process refuses to spawn a .cmd/.bat file without a shell.
 *
 * This rewrites both call sites to run the compiler with the current Node
 * binary, which works identically on Windows, macOS and Linux.
 *
 * Usage, from the repo root (the folder containing package.json):
 *     node fix-ely-windows.mjs
 *     npm run compile && npm test && npm run vsix
 *
 * Safe to run twice - already-patched files are skipped.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const MARKER = 'createRequire(import.meta.url)';
const OLD_CALL =
  /execFileSync\(process\.platform === 'win32' \? 'npx\.cmd' : 'npx', \['tsc', '-p', '\.'\]/;
const NEW_CALL =
  "execFileSync(process.execPath, [createRequire(import.meta.url).resolve('typescript/bin/tsc'), '-p', '.']";
const IMPORT = "import { createRequire } from 'node:module';\n";

if (!existsSync('package.json') || !existsSync('scripts/package.mjs')) {
  console.error(
    'Wrong folder. Run this from the Ely-Api-Client root (the one containing package.json and scripts/).'
  );
  process.exit(1);
}

let changed = 0;

for (const file of ['scripts/package.mjs', 'test/setup/buildWorker.ts']) {
  if (!existsSync(file)) {
    console.log(`${file}: missing, skipped`);
    continue;
  }

  let src = readFileSync(file, 'utf8');

  if (src.includes(MARKER)) {
    console.log(`${file}: already patched`);
    continue;
  }

  if (!OLD_CALL.test(src)) {
    console.log(`${file}: expected npx.cmd line not found - left untouched`);
    continue;
  }

  src = src.replace(OLD_CALL, NEW_CALL);
  src = src.replace(
    /(import \{ mkdirSync, existsSync \} from 'node:fs';\n|import \{ existsSync \} from 'node:fs';\n)/,
    `$1${IMPORT}`
  );

  writeFileSync(file, src);
  console.log(`${file}: patched`);
  changed += 1;
}

console.log('');
console.log(
  changed > 0
    ? 'Done. Now run:  npm run compile && npm test && npm run vsix'
    : 'Nothing to do.'
);
