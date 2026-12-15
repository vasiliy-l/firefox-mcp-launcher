import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import type { Writable } from 'node:stream';

import type { FirefoxOptions } from './firefox';
import { McpRequestForwarder } from './mcp-request-forwarder';

/** Propagates shutdown signals and stops reading once the MCP subprocess exits. */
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

/** Starts Firefox MCP with a writable stdin and inherited output streams. */
const startMcpServer = (mcpArgs: string[]): ChildProcessByStdio<Writable, null, null> => {
  const serverArgs = ['-y', '@mozilla/firefox-mcp@latest', ...mcpArgs, '--connect-existing'];

  // Pipe stdin so the launcher can inspect requests before forwarding them.
  // Inherit stdout so Firefox MCP sends replies straight to Codex.
  return spawn('npx', serverArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
};

/**
 * Runs Firefox MCP over stdio and defers browser startup until a tool call.
 *
 * @param firefoxOptions - Browser settings used when handling Firefox tool calls.
 * @param mcpArgs - CLI arguments to forward to Firefox MCP.
 */
export const runMcp = async (firefoxOptions: FirefoxOptions, mcpArgs: string[]): Promise<void> => {
  const server = startMcpServer(mcpArgs);
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });

  manageServerLifecycle(server, input);
  const forwarder = new McpRequestForwarder(input, server.stdin, firefoxOptions);
  await forwarder.forwardRequests();
};
