import { execFile } from 'node:child_process';
import { createConnection } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

import { isDirectory } from './file-system';

/** Settings for attaching to Firefox or starting it with Marionette enabled. */
export type FirefoxOptions = {
  /** Firefox application bundle used when opening a new session. */
  app?: string;
  /** Existing Firefox profile directory used when opening a new session. */
  profile?: string;
  /** Port of the local Marionette listener. */
  port: number;
};

const run = promisify(execFile);

/** Maximum time to wait for macOS to dispatch the launch request. */
const OPEN_TIMEOUT_MS = 10_000;
/** Timeout for a single TCP connection attempt. */
const PORT_PROBE_TIMEOUT_MS = 1_000;
/** Delay between readiness checks after launching Firefox. */
const RETRY_INTERVAL_MS = 1_000;
/** Maximum number of readiness checks after launching Firefox. */
const MAX_PORT_ATTEMPTS = 20;

/** Checks whether the configured loopback port accepts a TCP connection. */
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

/** System operations used to launch Firefox and wait for Marionette. */
type FirefoxRuntime = {
  portIsListening: (port: number) => Promise<boolean>;
  launch: (args: string[]) => Promise<unknown>;
  wait: (milliseconds: number) => Promise<unknown>;
};

const firefoxRuntime: FirefoxRuntime = {
  portIsListening,
  launch: (args) => run('open', args, { timeout: OPEN_TIMEOUT_MS }),
  wait: delay,
};

/**
 * Reuses a listening session or opens the configured profile and waits for Marionette.
 *
 * @param options - Local port and the paths used if Firefox must be opened.
 * @param runtime - System operations for the readiness probe, launch and retry delay.
 * @throws If Firefox cannot be launched or Marionette does not become available.
 */
export const ensureFirefox = async (
  { app, profile, port }: FirefoxOptions,
  runtime: FirefoxRuntime = firefoxRuntime,
): Promise<void> => {
  // An open port is enough to reuse the session. The paths are for cold starts.
  if (await runtime.portIsListening(port)) {
    return;
  }

  if (!app || !isDirectory(app)) {
    throw new Error('Pass --firefox-app with an existing directory.');
  }
  if (!profile || !isDirectory(profile)) {
    throw new Error('Pass --firefox-profile-dir with an existing directory.');
  }

  // Firefox reads Marionette preferences from this JSON when it starts.
  const marionettePreferences = JSON.stringify({ 'marionette.port': port });
  const firefoxArgs = [
    '-n',
    '-a', app,
    '--env', 'MOZ_MARIONETTE_PREF_STATE_ACROSS_RESTARTS=' + marionettePreferences,
    '--args',
    '--profile', profile,
    '--marionette',
    '--remote-debugging-port',
  ];
  await runtime.launch(firefoxArgs);

  for (let attempt = 1; attempt <= MAX_PORT_ATTEMPTS; attempt += 1) {
    if (await runtime.portIsListening(port)) {
      return;
    }
    if (attempt < MAX_PORT_ATTEMPTS) {
      await runtime.wait(RETRY_INTERVAL_MS);
    }
  }

  throw new Error('Marionette did not open local port ' + port + ' after launching Firefox.');
};
