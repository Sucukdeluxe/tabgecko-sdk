# Claude & AI Agent MCP Automation Example

Connect Claude Desktop, Claude Code, Cursor, Windsurf, or Codex CLI to TabGecko's 364 built-in MCP tools (profile control, cross-engine tab automation, 59+ Chrome DevTools diagnostics, and RPA workflows).

## Option 1: Claude Code (Streamable HTTP)

```bash
claude mcp add --transport http tabgecko http://127.0.0.1:47300/mcp?toolset=browser \
  --header "Authorization: Bearer YOUR_TABGECKO_TOKEN"
```

## Option 2: Claude Desktop (Local Stdio Bridge)

Copy `claude_desktop_config.json` from this folder into your Claude Desktop configuration, replace `/path/to/tabgecko.mjs` (from [tabgecko-mcp](https://github.com/Sucukdeluxe/tabgecko-mcp)) and `YOUR_TABGECKO_TOKEN`, then restart Claude Desktop.

## Option 3: Remote MCP over HTTPS

In TabGecko open **Settings -> API & MCP -> Remote MCP**, create a time-limited pairing URL, and connect any remote-capable MCP client to `https://tabgecko.com/mcp` or your pairing URL with your `tgrm_` Bearer token.

## Example Prompts

- "List my TabGecko profiles in the E-Commerce group, start Shop-DE-01, navigate to https://example.com, and capture a full-page screenshot."
- "Attach DevTools to the running QA profile, check console errors and failed network requests, then stop the profile."
