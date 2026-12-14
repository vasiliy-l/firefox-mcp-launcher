# Firefox MCP Launcher

A macOS launcher for sharing a Firefox session with Codex through Mozilla Firefox MCP. Codex can discover the MCP tools while Firefox is closed. On the first call to a Firefox tool, the launcher reuses the session if the configured local Marionette port accepts connections. Otherwise, it opens Firefox with the configured profile and waits for the port.

## Requirements

- Firefox and an existing profile on macOS
- Node.js and `npx` available in the Codex process's `PATH`
- A `geckodriver` available to Firefox MCP. See the upstream documentation for current browser and driver requirements. [Firefox MCP documentation](https://github.com/mozilla/firefox-mcp)

## Install

```sh
npm ci
npm run build
mkdir -p "$HOME/.local/bin"
install -m 755 dist/firefox-mcp-launcher "$HOME/.local/bin/firefox-mcp-launcher"
```

The build produces a single executable at `dist/firefox-mcp-launcher`. Run `npm run lint` and `npm run typecheck` to check the source.

## Arguments

| Argument | Purpose |
| --- | --- |
| `--firefox-app PATH` | Path to the Firefox `.app` bundle. Required when the launcher starts Firefox. |
| `--firefox-profile-dir PATH` | Path to an existing Firefox profile directory. Required when the launcher starts Firefox. |
| `--marionette-port PORT` | Required local TCP port to check. The same argument is passed to Firefox MCP. It must match the port configured in Firefox. |

The launcher passes the other arguments through to Firefox MCP in their original order. The launcher adds `--connect-existing` automatically, so the `args` list can omit it. See the upstream options for flags such as `--tool-preset` and `--idle-timeout`. [Firefox MCP CLI options](https://github.com/mozilla/firefox-mcp#cli-options)

## Codex configuration

Add this block to `~/.codex/config.toml` and substitute your absolute paths.

```toml
[mcp_servers.firefox]
command = "/Users/your-name/.local/bin/firefox-mcp-launcher"
startup_timeout_sec = 45
args = [
  "--firefox-app", "/Applications/Firefox.app",
  "--firefox-profile-dir", "/Users/your-name/Library/Application Support/Firefox/Profiles/your-profile",
  "--tool-preset", "developer",
  "--marionette-port", "2828",
]
```

To open the profile yourself before using MCP, start Firefox with both Marionette and remote debugging enabled. [Connect to existing Firefox](https://github.com/mozilla/firefox-mcp#connect-to-existing-firefox)
