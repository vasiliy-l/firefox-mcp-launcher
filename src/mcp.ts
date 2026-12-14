import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import type { Writable } from 'node:stream';

import { ensureFirefox, type FirefoxOptions } from './firefox';

type McpRequest = {
  method: unknown;
  id: unknown;
};

const parseRequest = (line: string): McpRequest | undefined => {
  try {
    const request: unknown = JSON.parse(line);
    if (typeof request === 'object' && request !== null) {
      return {
        method: 'method' in request ? request.method : undefined,
        id: 'id' in request ? request.id : undefined,
      };
    }
  } catch {
    // Forward malformed input so Firefox MCP handles it as it normally would.
    return undefined;
  }
};

const writeToolError = (id: unknown, error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const response = {
    jsonrpc: '2.0',
    id,
    result: {
      isError: true,
      content: [{ type: 'text', text: 'Firefox MCP: ' + message }],
    },
  };
  process.stdout.write(JSON.stringify(response) + '\n');
};

const forwardRequests = async (input: Interface, serverInput: Writable, options: FirefoxOptions) => {
  try {
    for await (const line of input) {
      const request = parseRequest(line);

      // Initialisation and tool discovery go straight to Firefox MCP.
      // Only a tool call can trigger browser startup.
      if (request?.method === 'tools/call') {
        try {
          await ensureFirefox(options);
        } catch (error) {
          writeToolError(request.id, error);
          continue;
        }
      }

      if (!serverInput.destroyed) {
        serverInput.write(line + '\n');
      }
    }
  } finally {
    serverInput.end();
  }
};

// Process startup and shutdown

const manageServerLifecycle = (server: ChildProcessByStdio<Writable, null, null>, input: Interface) => {
  const stopReading = (code: number) => {
    process.exitCode = code;
    input.close();
    process.stdin.pause();
  };

  server.once('error', (error) => {
    console.error('Firefox MCP: ' + error.message);
    stopReading(1);
  });
  server.once('exit', (code, signal) => {
    stopReading(code ?? (signal ? 1 : 0));
  });
  server.stdin.on('error', (error) => {
    // The child can close stdin while Codex is still sending data.
    if (!('code' in error) || error.code !== 'EPIPE') {
      console.error('Firefox MCP: ' + error.message);
    }
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => server.kill(signal));
  }
};

export const runMcp = async (options: FirefoxOptions, mcpArgs: string[]): Promise<void> => {
  const serverArgs = [
    '-y',
    '@mozilla/firefox-mcp@latest',
    ...mcpArgs,
    '--connect-existing',
  ];

  // Inspect only requests. MCP responses and diagnostics already use separate streams.
  const server = spawn('npx', serverArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });

  manageServerLifecycle(server, input);
  await forwardRequests(input, server.stdin, options);
};
