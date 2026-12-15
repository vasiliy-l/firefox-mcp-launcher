import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { ensureFirefox } from '../src/firefox';

const createPaths = (context: TestContext) => {
  const directory = mkdtempSync(join(tmpdir(), 'firefox-launch-test-'));
  context.after(() => rmSync(directory, { recursive: true }));
  const app = join(directory, 'Firefox Test.app');
  const profile = join(directory, 'Test Profile');
  mkdirSync(app);
  mkdirSync(profile);
  return { app, profile };
};

test('Reuses a listening port without launching Firefox or checking profile paths', async (context) => {
  const launch = context.mock.fn(async () => {});
  await ensureFirefox({ port: 2828 }, {
    portIsListening: async () => true,
    launch,
    wait: async () => {},
  });
  assert.equal(launch.mock.callCount(), 0);
});

test('Launches the selected profile on the configured port and waits for readiness', async (context) => {
  const { app, profile } = createPaths(context);
  const readiness = [false, false, true];
  const launch = context.mock.fn<(args: string[]) => Promise<void>>(async () => {});
  const wait = context.mock.fn(async () => {});

  await ensureFirefox({ app, profile, port: 3828 }, {
    portIsListening: async (port) => {
      assert.equal(port, 3828);
      assert.ok(readiness.length > 0);
      return readiness.shift() === true;
    },
    launch,
    wait,
  });

  assert.equal(launch.mock.callCount(), 1);
  assert.deepEqual(launch.mock.calls[0].arguments[0], [
    '-n', '-a', app,
    '--env', 'MOZ_MARIONETTE_PREF_STATE_ACROSS_RESTARTS={"marionette.port":3828}',
    '--args', '--profile', profile, '--marionette', '--remote-debugging-port',
  ]);
  assert.equal(wait.mock.callCount(), 1);
  assert.deepEqual(readiness, []);
});

test('Reports failure when Firefox cannot be launched', async (context) => {
  const paths = createPaths(context);
  const error = new Error('open failed');
  await assert.rejects(ensureFirefox({ ...paths, port: 2828 }, {
    portIsListening: async () => false,
    launch: async () => { throw error; },
    wait: async () => { assert.fail('Retries should not run after a launch error'); },
  }), error);
});

test('Reports the port when Firefox never becomes ready', async (context) => {
  const paths = createPaths(context);
  await assert.rejects(ensureFirefox({ ...paths, port: 3828 }, {
    portIsListening: async () => false,
    launch: async () => {},
    wait: async () => {},
  }), /Marionette did not open local port 3828/);
});
