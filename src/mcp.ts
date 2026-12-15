import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import type { Writable } from 'node:stream';

import { ensureFirefox, type FirefoxOptions } from './firefox';

/** The request fields inspected by the launcher before forwarding a message. */
type McpRequest = {
  method: unknown;
  id: unknown;
  params: unknown;
};

/** Reads request metadata while leaving the original line available for forwarding. */
const parseRequest = (line: string): McpRequest | undefined => {
  try {
    const request: unknown = JSON.parse(line);
    if (typeof request === 'object' && request !== null) {
      return {
        method: 'method' in request ? request.method : undefined,
        id: 'id' in request ? request.id : undefined,
        params: 'params' in request ? request.params : undefined,
      };
    }
  } catch {
    // Forward malformed input so Firefox MCP handles it as it normally would.
    return undefined;
  }
};

/** Reports a Firefox startup failure as an MCP tool result for the original request. */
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

/** A tool call held by the launcher while Firefox becomes ready. */
type PendingToolCall = {
  id: unknown;
  line: string;
};

/** Forwards MCP requests and shares a Firefox readiness check across concurrent tool calls. */
const forwardRequests = async (input: Interface, serverInput: Writable, firefoxOptions: FirefoxOptions) => {
  let pendingToolCalls: PendingToolCall[] = [];
  let firefoxReadiness: Promise<void> | undefined;

  const forwardLine = (line: string): void => {
    if (!serverInput.destroyed) {
      serverInput.write(line + '\n');
    }
  };

  const drainToolCalls = (handleCall: (call: PendingToolCall) => void): void => {
    const readyCalls = pendingToolCalls;
    pendingToolCalls = [];
    firefoxReadiness = undefined;

    for (const call of readyCalls) {
      handleCall(call);
    }
  };

  const cancelPendingToolCall = (params: unknown): boolean => {
    if (typeof params !== 'object' || params === null || !('requestId' in params)) {
      return false;
    }

    const { requestId } = params;
    if (typeof requestId !== 'string' && typeof requestId !== 'number') {
      return false;
    }

    const index = pendingToolCalls.findIndex(({ id }) => id === requestId);
    if (index === -1) {
      return false;
    }

    pendingToolCalls.splice(index, 1);
    return true;
  };

  try {
    for await (const line of input) {
      const request = parseRequest(line);

      if (request?.method === 'tools/call') {
        pendingToolCalls.push({ id: request.id, line });

        // Leave the input loop free to relay discovery requests during Firefox startup.
        firefoxReadiness ??= ensureFirefox(firefoxOptions).then(
          () => drainToolCalls((call) => forwardLine(call.line)),
          (error: unknown) => drainToolCalls((call) => writeToolError(call.id, error)),
        );
        continue;
      }

      // Apply cancellation locally while the request is still in the launcher's queue.
      if (request?.method === 'notifications/cancelled' && cancelPendingToolCall(request.params)) {
        continue;
      }

      forwardLine(line);
    }
  } finally {
    try {
      await firefoxReadiness;
    } finally {
      serverInput.end();
    }
  }
};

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

/**
 * Runs Firefox MCP over stdio and defers browser startup until a tool call.
 *
 * @param firefoxOptions - Browser settings used when handling Firefox tool calls.
 * @param mcpArgs - CLI arguments to forward to Firefox MCP.
 */
export const runMcp = async (firefoxOptions: FirefoxOptions, mcpArgs: string[]): Promise<void> => {
  const serverArgs = ['-y', '@mozilla/firefox-mcp@latest', ...mcpArgs, '--connect-existing'];

  // Pipe stdin so the launcher can inspect requests before forwarding them.
  // Inherit stdout so Firefox MCP sends replies straight to Codex.
  const server = spawn('npx', serverArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });

  manageServerLifecycle(server, input);
  await forwardRequests(input, server.stdin, firefoxOptions);
};
