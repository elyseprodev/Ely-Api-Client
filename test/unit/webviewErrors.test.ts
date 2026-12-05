import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Webview error-rendering guard.
 *
 * `types.ts` declares the finite set of `HttpErrorDetails['kind']` values, but the webview is
 * plain JS and cannot reference that union. A kind the UI has never heard of silently degrades
 * to "Request failed" / the raw machine string (`ERR invalid-url`), which is what happened when
 * a misconfigured OAuth tab was reported as an invalid URL. These assertions keep the two maps
 * in media/scripts/app.js in step with the union.
 */

const root = process.cwd();
const appJs = readFileSync(join(root, 'media/scripts/app.js'), 'utf8');
const typesTs = readFileSync(join(root, 'src/models/types.ts'), 'utf8');

function unionKinds(): string[] {
  const block = /export interface HttpErrorDetails \{[\s\S]*?kind:([\s\S]*?);/.exec(typesTs);
  if (!block) {
    throw new Error('Could not locate HttpErrorDetails.kind in src/models/types.ts');
  }
  return [...block[1].matchAll(/'([a-z-]+)'/g)].map((match) => match[1]);
}

function keysOf(objectLiteral: string): string[] {
  return [...objectLiteral.matchAll(/^\s*'?([a-z-]+)'?:/gm)].map((match) => match[1]);
}

function mapBody(functionName: string): string {
  const functionStart = appJs.indexOf(`function ${functionName}(kind)`);
  if (functionStart < 0) {
    throw new Error(`Could not locate ${functionName}() in media/scripts/app.js`);
  }
  const start = appJs.indexOf('{', functionStart);
  let depth = 0;
  for (let index = start; index < appJs.length; index += 1) {
    if (appJs[index] === '{') depth += 1;
    if (appJs[index] === '}') {
      depth -= 1;
      if (depth === 0) return appJs.slice(start, index + 1);
    }
  }
  throw new Error(`Unbalanced braces while reading ${functionName}()`);
}

describe('webview error rendering', () => {
  it('has an error title for every error kind', () => {
    const titles = keysOf(mapBody('errorTitle'));
    for (const kind of unionKinds()) {
      expect(titles, `errorTitle() is missing "${kind}"`).toContain(kind);
    }
  });

  it('has a short status label for every error kind', () => {
    const labels = keysOf(mapBody('errorLabel'));
    for (const kind of unionKinds()) {
      expect(labels, `errorLabel() is missing "${kind}"`).toContain(kind);
    }
  });

  it('shows the short label in the status pill instead of the raw machine kind', () => {
    expect(appJs).toContain('text.textContent = doc.error && doc.error.kind ? errorLabel(doc.error.kind)');
  });
});
