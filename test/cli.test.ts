import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseArguments } from '../src/cli';

test('Extracts launcher paths and forwards the original MCP arguments in order', () => {
  const result = parseArguments([
    '--firefox-app', '/Applications/Firefox Test.app',
    '--tool-preset', 'developer',
    '--firefox-profile-dir=/tmp/Test Profile',
    '--marionette-port=3828',
    '--headless',
    '--connect-existing',
  ]);

  assert.deepEqual(result, {
    app: '/Applications/Firefox Test.app',
    profile: '/tmp/Test Profile',
    port: 3828,
    mcpArgs: ['--tool-preset', 'developer', '--marionette-port=3828', '--headless'],
  });
});

test('Keeps the separate port value and forwards other flags without values', () => {
  const mcpArgs = ['--headless', '--marionette-port', '2828', '--accept-insecure-certs'];
  assert.deepEqual(parseArguments(mcpArgs).mcpArgs, mcpArgs);
});

test('Rejects absent and invalid TCP ports', () => {
  for (const args of [[], ['--marionette-port', '0'], ['--marionette-port', '65536'], ['--marionette-port=abc']]) {
    assert.throws(() => parseArguments(args), /TCP port between 1 and 65535/);
  }
});

test('Reports a missing launcher value even when another flag follows it', () => {
  assert.throws(
    () => parseArguments(['--marionette-port=2828', '--firefox-app', '--headless']),
    /Missing value for --firefox-app/,
  );
});
