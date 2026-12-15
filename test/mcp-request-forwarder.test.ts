import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';

import { McpRequestForwarder } from '../src/mcp-request-forwarder';

test('Forwards discovery while a single Firefox launch holds concurrent tool calls', { timeout: 2_000 }, async (context) => {
  const client = new PassThrough();
  const server = new PassThrough();
  const input = createInterface({ input: client });
  const lines: string[] = [];
  server.setEncoding('utf8');
  server.on('data', (line: string) => lines.push(line));

  let markReady!: () => void;
  const readiness = new Promise<void>((resolve) => { markReady = resolve; });
  const prepareFirefox = context.mock.fn(() => readiness);
  const forwarder = new McpRequestForwarder(input, server, { port: 2828 }, prepareFirefox);
  const forwarding = forwarder.forwardRequests();

  const first = '{"jsonrpc":"2.0","id":1,"method":"tools/call"}\n';
  const second = '{"jsonrpc":"2.0","id":2,"method":"tools/call"}\n';
  const cancelled = '{"jsonrpc":"2.0","id":3,"method":"tools/call"}\n';
  const cancel = '{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":3}}\n';
  const discovery = '{"jsonrpc":"2.0","id":4,"method":"tools/list"}\n';

  try {
    const firstForwarded = once(server, 'data', { signal: context.signal });
    client.write(first + second + cancelled + cancel + discovery);
    await firstForwarded;
    assert.deepEqual(lines, [discovery]);
    assert.equal(prepareFirefox.mock.callCount(), 1);

    client.end();
    markReady();
    await forwarding;
    assert.deepEqual(lines, [discovery, first, second]);
    assert.equal(prepareFirefox.mock.callCount(), 1);
  } finally {
    client.end();
    markReady();
    await forwarding;
  }
});
