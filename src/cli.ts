import type { FirefoxOptions } from './firefox';

type LauncherOptions = FirefoxOptions & { mcpArgs: string[] };

const launcherOptions = new Map<string, keyof FirefoxOptions>([
  ['--firefox-app', 'app'],
  ['--firefox-profile-dir', 'profile'],
  ['--marionette-port', 'port'],
]);

export const parseArguments = (args: string[]): LauncherOptions => {
  const options: Partial<Record<keyof FirefoxOptions, string>> = {};
  const mcpArgs: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const equals = argument.indexOf('=');
    const flag = equals === -1 ? argument : argument.slice(0, equals);

    // The launcher supplies this option even when an older config includes it.
    if (flag === '--connect-existing') {
      continue;
    }

    const option = launcherOptions.get(flag);
    if (!option) {
      mcpArgs.push(argument);
      continue;
    }

    const value = equals === -1 ? args[index + 1] : argument.slice(equals + 1);
    if (!value || value.startsWith('--')) {
      throw new Error('Missing value for ' + flag + '.');
    }
    options[option] = value;

    // The port is shared by the readiness check and Firefox MCP.
    if (option === 'port') {
      mcpArgs.push(argument);
      if (equals === -1) {
        mcpArgs.push(value);
      }
    }
    if (equals === -1) {
      index += 1;
    }
  }

  const port = Number(options.port);
  if (!/^\d+$/.test(options.port ?? '') || port < 1 || port > 65535) {
    throw new Error('Pass --marionette-port with a TCP port between 1 and 65535.');
  }

  return { ...options, port, mcpArgs };
};
