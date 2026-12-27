export const DEFAULT_MCP_URL = "https://dialfar.com/api/mcp";
export type McpClient = "claude" | "cursor" | "vscode" | "generic";

/** A client's configuration for the Dialfar MCP server with this key. */
export function mcpConfig(kind: McpClient, url: string, apiKey: string) {
  const auth = `Bearer ${apiKey}`;
  switch (kind) {
    case "claude":
      return `claude mcp add --transport http dialfar ${url} --header "Authorization: ${auth}"`;
    case "vscode":
      return JSON.stringify({ servers: { dialfar: { type: "http", url, headers: { Authorization: auth } } } }, null, 2);
    case "cursor":
      return JSON.stringify({ mcpServers: { dialfar: { url, headers: { Authorization: auth } } } }, null, 2);
    case "generic":
      return JSON.stringify({ mcpServers: { dialfar: { type: "http", url, headers: { Authorization: auth } } } }, null, 2);
  }
}
