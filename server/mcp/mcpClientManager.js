const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { SSEClientTransport } = require('@modelcontextprotocol/sdk/client/sse.js');

class McpClientManager {
  constructor() {
    this.clients = new Map();
    this.status = new Map();
  }

  getStatus(name) {
    return (
      this.status.get(name) || {
        name,
        connected: false,
        status: 'not_configured',
        tools: [],
        lastCheckedAt: null,
        error: '',
      }
    );
  }

  async connect(name, serverConfig) {
    if (!serverConfig || !serverConfig.enabled) {
      const info = {
        name,
        connected: false,
        status: 'not_configured',
        tools: [],
        lastCheckedAt: new Date(),
        error: 'MCP server is disabled or not configured',
      };
      this.status.set(name, info);
      return info;
    }

    try {
      await this.disconnect(name);
      let transport;
      if (serverConfig.url) {
        transport = new SSEClientTransport(new URL(serverConfig.url));
      } else if (serverConfig.command) {
        transport = new StdioClientTransport({
          command: serverConfig.command,
          args: serverConfig.args || [],
          env: { ...process.env, ...(serverConfig.env || {}) },
        });
      } else {
        throw new Error('Either command or url must be provided for MCP server');
      }

      const client = new Client(
        { name: `allo-ai-${name}-client`, version: '1.0.0' },
        { capabilities: {} }
      );
      await client.connect(transport);
      const toolsResp = await client.listTools();
      const tools = (toolsResp?.tools || []).map((t) => ({
        name: t.name,
        description: t.description || '',
      }));

      this.clients.set(name, client);
      const info = {
        name,
        connected: true,
        status: 'connected',
        tools,
        lastCheckedAt: new Date(),
        error: '',
      };
      this.status.set(name, info);
      return info;
    } catch (err) {
      const info = {
        name,
        connected: false,
        status: 'error',
        tools: [],
        lastCheckedAt: new Date(),
        error: err.message,
      };
      this.status.set(name, info);
      return info;
    }
  }

  async callTool(name, toolName, args = {}) {
    const client = this.clients.get(name);
    if (!client) {
      return {
        ok: false,
        status: 'not_configured',
        error: `MCP server "${name}" is not connected`,
      };
    }
    try {
      const result = await client.callTool({ name: toolName, arguments: args });
      return { ok: true, status: 'executed', result };
    } catch (err) {
      return { ok: false, status: 'failed', error: err.message };
    }
  }

  hasTool(name, toolName) {
    const info = this.status.get(name);
    return Boolean(info?.connected && info.tools.some((t) => t.name === toolName));
  }

  async disconnect(name) {
    const existing = this.clients.get(name);
    if (existing) {
      try {
        await existing.close();
      } catch (_err) {
        // ignore close errors
      }
      this.clients.delete(name);
    }
  }
}

module.exports = new McpClientManager();
