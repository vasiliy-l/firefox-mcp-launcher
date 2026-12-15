import { parseArgs } from 'node:util';

import type { FirefoxOptions } from './firefox';

/** Validated browser settings and the original arguments to forward to Firefox MCP. */
type LauncherOptions = FirefoxOptions & { mcpArgs: string[] };

/** Options the launcher consumes or reads before forwarding the remaining arguments. */
const launcherOptions = {
  'firefox-app': { type: 'string' },
  'firefox-profile-dir': { type: 'string' },
  'marionette-port': { type: 'string' },
  'connect-existing': { type: 'boolean' },
} as const;

/**
 * Converts the supplied Marionette port to a TCP port number.
 *
 * @throws If the port is missing or outside the valid TCP port range.
 */
const parseMarionettePort = (value: string | undefined): number => {
  const port = Number(value);
  if (!/^\d+$/.test(value ?? '') || port < 1 || port > 65535) {
    throw new Error('Pass --marionette-port with a TCP port between 1 and 65535.');
  }
  return port;
};

/**
 * Reads launcher options and preserves the spelling and order of forwarded MCP arguments.
 *
 * @param args - CLI arguments after the executable and script paths.
 * @throws If a launcher option is missing its value or the Marionette port is invalid.
 */
export const parseArguments = (args: string[]): LauncherOptions => {
  const { tokens } = parseArgs({
    // Keep bare separators in the original argv and continue reading launcher options after them.
    args: args.map((argument) => (argument === '--' ? '' : argument)),
    options: launcherOptions,
    strict: false,
    tokens: true,
  });
  const launcherOptionValues = new Map<string, string>();
  const excludedArgumentIndexes = new Set<number>();

  for (const token of tokens) {
    // Leave upstream arguments untouched, including flags without values.
    if (token.kind !== 'option' || !Object.hasOwn(launcherOptions, token.name)) {
      continue;
    }

    // The launcher always adds this flag when starting Firefox MCP.
    if (token.name === 'connect-existing') {
      excludedArgumentIndexes.add(token.index);
      continue;
    }

    if (!token.value || token.value.startsWith('--')) {
      throw new Error('Missing value for ' + token.rawName + '.');
    }

    launcherOptionValues.set(token.name, token.value);

    // Firefox MCP needs the same port that the launcher checks.
    if (token.name !== 'marionette-port') {
      excludedArgumentIndexes.add(token.index);
      if (!token.inlineValue) {
        excludedArgumentIndexes.add(token.index + 1);
      }
    }
  }

  return {
    app: launcherOptionValues.get('firefox-app'),
    profile: launcherOptionValues.get('firefox-profile-dir'),
    port: parseMarionettePort(launcherOptionValues.get('marionette-port')),
    mcpArgs: args.filter((_, index) => !excludedArgumentIndexes.has(index)),
  };
};
