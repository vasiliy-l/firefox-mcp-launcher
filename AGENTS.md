# Agent instructions

This project is a macOS CLI wrapper for Mozilla Firefox MCP. `src/main.ts` is the entry point. The build produces one executable at `dist/firefox-mcp-launcher`.

## Code style and scope

- Use strict TypeScript and arrow functions. Choose names that explain each value's role, especially for parsed arguments and queue state.
- Keep CLI parsing, filesystem checks, Firefox startup, request forwarding and process lifecycle separate. Use small functions for stateless work and keep request state in `McpRequestForwarder`.
- Prefer Node.js built-ins such as `node:util.parseArgs`. Keep refactors focused and preserve existing behaviour.
- Write concise TSDoc for exported functions and types. Explain protocol and lifecycle decisions, and give non-obvious constants enough context to understand their values.

## Launcher behaviour

- Read launcher settings from explicit CLI arguments. Use documented kebab-case flags and the inherited `PATH`. Preserve the spelling and order of arguments forwarded to Firefox MCP.
- The launcher supplies `--connect-existing`. Use the configured Marionette port both to start Firefox and to connect MCP. Reuse a listening session based on that port.
- Relay discovery and other requests during Firefox startup. Waiting tool calls share one startup and are forwarded in arrival order. Preserve cancellation, error responses and retries.
- Send MCP responses on stdout and diagnostics on stderr. Keep the executable path and Node.js 20.19.0 runtime compatibility.

## Tests and checks

- Put unit tests in `test/*.test.ts` and use `node:test`. Keep tests flat while each file covers one module.
- Use temporary directories, in-memory streams and controlled promises so tests can run without Firefox, a real browser profile or Codex configuration.
- For code changes, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Treat `dist/` as generated output.

## Documentation and releases

- Keep the README focused on installing, configuring and using the launcher. Keep release installation notes in `.github/release-body.md`.
