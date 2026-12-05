/**
 * Vitest global setup.
 *
 * Script assertions do not run in-process: `ScriptRunner` spawns a `node:worker_threads` Worker
 * from the *compiled* `out/scripting/scriptRuntime.js`. Tests that execute `pm.test(...)` therefore
 * depend on a build artefact, which a fresh clone does not have — the assertions silently came back
 * empty and four tests failed for the wrong reason.
 *
 * Rather than forcing everyone to remember `npm run compile`, build the worker on demand. It is a
 * one-shot ~4s compile, skipped entirely once `out/` exists.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Compiles with the local TypeScript install by running its bin through the current Node binary.
 * Spawning `npx.cmd` directly fails on Windows with `spawnSync npx.cmd EINVAL` (Node refuses to
 * execute .cmd files without a shell, CVE-2024-27980), so avoid the shim entirely.
 */
function compileTypeScript(): void {
  const require = createRequire(import.meta.url);
  const compiler = require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '-p', '.'], { cwd: root, stdio: 'inherit' });
}

export async function setup(): Promise<void> {
  const worker = join(root, 'out', 'scripting', 'scriptRuntime.js');
  if (existsSync(worker)) {
    return;
  }
  process.stdout.write('\n[setup] out/scripting/scriptRuntime.js missing - compiling the script worker\n');
  try {
    compileTypeScript();
  } catch {
    process.stdout.write('[setup] compile failed; tests that run scripts will report missing assertions\n');
  }
}
