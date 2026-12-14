import { parseArguments } from './cli';
import { runMcp } from './mcp';

const main = async (): Promise<void> => {
  const { mcpArgs, ...firefox } = parseArguments(process.argv.slice(2));
  await runMcp(firefox, mcpArgs);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('Firefox MCP: ' + message);
  process.exitCode = 1;
});
