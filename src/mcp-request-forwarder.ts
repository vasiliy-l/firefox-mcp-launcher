import type { Interface } from 'node:readline';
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
export class McpRequestForwarder {
  private pendingToolCalls: PendingToolCall[] = [];
  private firefoxReadiness: Promise<void> | undefined;

  constructor(
    private readonly input: Interface,
    private readonly serverInput: Writable,
    private readonly firefoxOptions: FirefoxOptions,
    private readonly prepareFirefox: (options: FirefoxOptions) => Promise<void> = ensureFirefox,
  ) {}

  private readonly forwardLine = (line: string): void => {
    if (!this.serverInput.destroyed) {
      this.serverInput.write(line + '\n');
    }
  };

  private readonly drainToolCalls = (handleCall: (call: PendingToolCall) => void): void => {
    const readyCalls = this.pendingToolCalls;
    this.pendingToolCalls = [];
    this.firefoxReadiness = undefined;

    for (const call of readyCalls) {
      handleCall(call);
    }
  };

  private readonly cancelPendingToolCall = (params: unknown): boolean => {
    if (typeof params !== 'object' || params === null || !('requestId' in params)) {
      return false;
    }

    const { requestId } = params;
    if (typeof requestId !== 'string' && typeof requestId !== 'number') {
      return false;
    }

    const index = this.pendingToolCalls.findIndex(({ id }) => id === requestId);
    if (index === -1) {
      return false;
    }

    this.pendingToolCalls.splice(index, 1);
    return true;
  };

  /** Reads and forwards requests until the client input closes. */
  readonly forwardRequests = async (): Promise<void> => {
    try {
      for await (const line of this.input) {
        const request = parseRequest(line);

        if (request?.method === 'tools/call') {
          this.pendingToolCalls.push({ id: request.id, line });

          // Leave the input loop free to relay discovery requests during Firefox startup.
          this.firefoxReadiness ??= this.prepareFirefox(this.firefoxOptions).then(
            () => this.drainToolCalls((call) => this.forwardLine(call.line)),
            (error: unknown) => this.drainToolCalls((call) => writeToolError(call.id, error)),
          );
          continue;
        }

        // Apply cancellation locally while the request is still in the launcher's queue.
        if (request?.method === 'notifications/cancelled' && this.cancelPendingToolCall(request.params)) {
          continue;
        }

        this.forwardLine(line);
      }
    } finally {
      try {
        await this.firefoxReadiness;
      } finally {
        this.serverInput.end();
      }
    }
  };
}
