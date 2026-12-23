# MCP Configuration Guide (Google Calendar & WhatsApp)

Allo AI connects to external MCP servers server-side via `@modelcontextprotocol/sdk` (`StdioClientTransport` or `SSEClientTransport`) in `server/mcp/mcpClientManager.js`.

## 1. Google Calendar MCP

To connect an external Google Calendar MCP server:
```env
GOOGLE_CALENDAR_MCP_ENABLED=true
GOOGLE_CALENDAR_MCP_COMMAND=npx
GOOGLE_CALENDAR_MCP_ARGS=-y @cocal/google-calendar-mcp
GOOGLE_CALENDAR_ID=primary
```
Alternatively, if you configure `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` and share the calendar with the service account, `calendarService.js` automatically falls back to the Google Calendar v3 API.

If neither is configured, the Integrations page reports `not_configured` honestly and never fakes event creation.

## 2. WhatsApp MCP

To connect a WhatsApp MCP server (stdio or SSE):
```env
WHATSAPP_MCP_ENABLED=true
# For stdio transport:
WHATSAPP_MCP_COMMAND=node
WHATSAPP_MCP_ARGS=/path/to/whatsapp-mcp-server/index.js
# Or for SSE transport:
WHATSAPP_MCP_URL=http://localhost:8080/sse

WHATSAPP_OPERATIONS_GROUP_ID=<your-authorized-group-jid>
```
Configure authorized employee phone numbers, manager phone, and leadership phones in **Settings** or `IntegrationConfig`. Allo AI blocks any WhatsApp send to unapproved recipients.
