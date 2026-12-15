import { parseArguments } from './cli';
import { runMcp } from './mcp';

/** Parses the launcher arguments and starts the MCP bridge. */
const main = async (): Promise<void> => {
  const { mcpArgs, ...firefoxOptions } = parseArguments(process.argv.slice(2));
  await runMcp(firefoxOptions, mcpArgs);
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('Firefox MCP: ' + message);
  process.exitCode = 1;
});
