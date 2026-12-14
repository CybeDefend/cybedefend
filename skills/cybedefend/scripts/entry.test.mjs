import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { isEntryPoint } from './entry.mjs';

const entryUrl = new URL('./entry.mjs', import.meta.url).href;

// A script that says whether it is the entry point, in a folder reached both
// directly and through a link, as a skill installed by a link is.
function installed(t) {
  const home = mkdtempSync(join(tmpdir(), 'cybedefend-entry-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const real = join(home, 'agents');
  execFileSync(process.execPath, ['-e', `require('node:fs').mkdirSync(${JSON.stringify(real)})`]);
  writeFileSync(join(real, 'run.mjs'), `import { isEntryPoint } from ${JSON.stringify(entryUrl)};\nprocess.stdout.write(String(isEntryPoint(import.meta.url)));\n`);
  const link = join(home, 'claude');
  symlinkSync(real, link, 'dir');
  return { real, link };
}

const run = (script) => execFileSync(process.execPath, [script], { encoding: 'utf8' });

test('a script run by its real path is the entry point', (t) => {
  const { real } = installed(t);
  assert.equal(run(join(real, 'run.mjs')), 'true');
});

test('a script run through a linked folder is still the entry point', (t) => {
  const { link } = installed(t);
  assert.equal(run(join(link, 'run.mjs')), 'true');
});

test('a module imported by another script is not the entry point', () => {
  assert.equal(isEntryPoint(pathToFileURL(join(tmpdir(), 'not-this-one.mjs')).href, process.argv[1]), false);
  assert.equal(isEntryPoint(entryUrl, undefined), false);
});
