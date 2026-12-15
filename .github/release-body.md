## Install on macOS

Download **firefox-mcp-launcher-macos.tar.gz** from the release assets. With Node.js 20.19.0 or later and Firefox 153 or later installed, run these commands in the download directory.

```sh
tar -xzf firefox-mcp-launcher-macos.tar.gz
mkdir -p "$HOME/.local/bin"
install -m 755 firefox-mcp-launcher "$HOME/.local/bin/firefox-mcp-launcher"
```

[Set up Firefox MCP in Codex](https://github.com/vasiliy-l/firefox-mcp-launcher#codex-configuration)

## Report an issue

If you run into a problem, please include your macOS, Node.js and Firefox versions and the error message. [Open a GitHub issue](https://github.com/vasiliy-l/firefox-mcp-launcher/issues/new)
