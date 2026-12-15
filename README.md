# Firefox MCP Launcher

A macOS wrapper for Mozilla Firefox MCP that lets Codex use your Firefox profile and opens Firefox on demand.

## Requirements

- Firefox 153 or later on macOS and an existing Firefox profile
- Node.js 20.19.0 or later, with `node` and `npx` available in the Codex process's `PATH`

[Firefox MCP requirements](https://github.com/mozilla/firefox-mcp#requirements)

## Install

```sh
npm ci
npm run build
mkdir -p "$HOME/.local/bin"
install -m 755 dist/firefox-mcp-launcher "$HOME/.local/bin/firefox-mcp-launcher"
```

The build produces a single executable at `dist/firefox-mcp-launcher`. Run `npm run lint` and `npm run typecheck` to check the source. Run `npm test` for unit tests. The tests use temporary directories and simulated browser operations, so they can run without Firefox.

## Arguments

| Argument | Purpose |
| --- | --- |
| `--firefox-app PATH` | Path to the Firefox `.app` bundle. Required when the launcher starts Firefox. |
| `--firefox-profile-dir PATH` | Path to an existing Firefox profile directory. Required when the launcher starts Firefox. |
| `--marionette-port PORT` | Required local TCP port. The launcher uses it when starting Firefox and passes it to Firefox MCP. |

The launcher passes the other arguments through to Firefox MCP in their original order. The launcher adds `--connect-existing` automatically, so the `args` list can omit it. See the upstream options for flags such as `--tool-preset` and `--idle-timeout`. [Firefox MCP CLI options](https://github.com/mozilla/firefox-mcp#cli-options)

## Find your Firefox paths

- **Profile directory (`--firefox-profile-dir`).** Open `about:profiles` in Firefox. To make a dedicated profile, select **Create a New Profile**. Find the profile you want to use and copy its **Root Directory** path. **Show in Finder** opens that folder. [Mozilla's guide to managing Firefox profiles](https://support.mozilla.org/en-US/kb/profile-manager-create-remove-switch-firefox-profiles)
- **Application bundle (`--firefox-app`).** The usual path is `/Applications/Firefox.app`. If you installed Firefox elsewhere, select the app in Finder and press **Option–Command–C** to copy its full path.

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

When opening Firefox manually, enable Marionette and remote debugging, and use the same Marionette port as the launcher. [Connect to existing Firefox](https://github.com/mozilla/firefox-mcp#connect-to-existing-firefox)

## Draft a release

In GitHub Actions, run **Draft release** from `main` and enter a version such as `0.1.0`. The workflow runs the checks, builds the macOS archive, commits the package version and pushes the matching tag. Review the draft under **Releases**, then select **Publish release** when it is ready.

The workflow needs permission to push the version commit to `main` and create a tag. If repository rules require changes to `main` to go through a pull request, the push step will be blocked.
