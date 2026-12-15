import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { isDirectory } from '../src/file-system';

test('Distinguishes directories, files and missing paths', (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'firefox-directory-'));
  context.after(() => rmSync(directory, { recursive: true }));
  const file = join(directory, 'file');
  writeFileSync(file, '');

  assert.equal(isDirectory(directory), true);
  assert.equal(isDirectory(file), false);
  assert.equal(isDirectory(join(directory, 'missing')), false);
});
