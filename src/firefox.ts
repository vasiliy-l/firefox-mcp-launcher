import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { createConnection } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

export type FirefoxOptions = {
  app?: string;
  profile?: string;
  port: number;
};

const run = promisify(execFile);

const OPEN_TIMEOUT_MS = 10_000;
const PORT_PROBE_TIMEOUT_MS = 1_000;
const RETRY_INTERVAL_MS = 1_000;
const MAX_PORT_ATTEMPTS = 20;

const portIsListening = (port: number): Promise<boolean> => {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });

    const finish = (listening: boolean) => {
      socket.destroy();
      resolve(listening);
    };

    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(PORT_PROBE_TIMEOUT_MS, () => finish(false));
  });
};

const requireDirectory: (
  path: string | undefined,
  flag: string,
) => asserts path is string = (path, flag) => {
  if (!path || !statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Pass ' + flag + ' with an existing directory.');
  }
};

export const ensureFirefox = async ({ app, profile, port }: FirefoxOptions): Promise<void> => {
  // An open port is enough to reuse the session. The paths are for cold starts.
  if (await portIsListening(port)) {
    return;
  }

  requireDirectory(app, '--firefox-app');
  requireDirectory(profile, '--firefox-profile-dir');

  const firefoxArgs = [
    '-n',
    '-a', app,
    '--args',
    '--profile', profile,
    '--marionette',
    '--remote-debugging-port',
  ];
  await run('open', firefoxArgs, { timeout: OPEN_TIMEOUT_MS });

  for (let attempt = 1; attempt <= MAX_PORT_ATTEMPTS; attempt += 1) {
    if (await portIsListening(port)) {
      return;
    }
    if (attempt < MAX_PORT_ATTEMPTS) {
      await delay(RETRY_INTERVAL_MS);
    }
  }

  throw new Error('Marionette did not open local port ' + port + ' after launching Firefox.');
};
