#!/usr/bin/env node
/**
 * Build script for ElyApiClient.
 *
 * 1. Compiles TypeScript (strict) to `out/`.
 * 2. Verifies that the webview assets required by the panel provider are present.
 *
 * Usage: node scripts/package.mjs [--skip-tsc]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skipTsc = process.argv.includes('--skip-tsc');

/**
 * Runs the locally installed TypeScript compiler.
 *
 * The compiler is invoked as a plain .js entry point through the current Node binary rather than
 * through `npx`. Spawning `npx.cmd` directly fails on Windows with `spawnSync npx.cmd EINVAL`,
 * because Node refuses to execute .bat/.cmd files without `shell: true` (CVE-2024-27980), and
 * enabling a shell there would mean passing args through command-line parsing. Going straight to
 * node + tsc's bin avoids both the failure and the shell- quoting risk, and works on every platform.
 */
function compileTypeScript() {
  const require = createRequire(import.meta.url);
  let compiler;
  try {
    compiler = require.resolve('typescript/bin/tsc');
  } catch {
    throw new Error('TypeScript is not installed. Run `npm ci` first.');
  }
  execFileSync(process.execPath, [compiler, '-p', '.'], { cwd: root, stdio: 'inherit' });
}

function step(label, fn) {
  process.stdout.write(`› ${label}\n`);
  fn();
}

step('TypeScript compile', () => {
  if (skipTsc) {
    process.stdout.write('  (skipped)\n');
    return;
  }
  compileTypeScript();
});

step('Verify webview assets', () => {
  const required = [
    'media/webview/index.html',
    'media/styles/main.css',
    'media/scripts/core.js',
    'media/scripts/json.js',
    'media/scripts/components.js',
    'media/scripts/app.js',
    'media/icons/activity-bar.svg',
    'media/icons/marketplace-icon.png'
  ];
  for (const file of required) {
    if (!existsSync(join(root, file))) {
      throw new Error(`missing webview asset: ${file}`);
    }
  }
});

step('Create output directories', () => {
  mkdirSync(join(root, 'out'), { recursive: true });
});

process.stdout.write('✔ ElyApiClient build complete\n');
