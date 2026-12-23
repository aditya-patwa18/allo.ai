const config = require('../../config/env');
const mcpClientManager = require('../../mcp/mcpClientManager');
const IntegrationConfig = require('../../models/IntegrationConfig');

class WhatsAppService {
  async initMcp() {
    if (config.mcp.whatsapp.enabled) {
      return mcpClientManager.connect('whatsapp', config.mcp.whatsapp);
    }
    return mcpClientManager.getStatus('whatsapp');
  }

  async getStatus() {
    const mcpStatus = mcpClientManager.getStatus('whatsapp');
    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    return {
      connected: mcpStatus.connected,
      connectionStatus: mcpStatus.connected ? 'connected' : 'not_configured',
      operationsGroupId: settings?.whatsappMcp?.operationsGroupId || config.mcp.whatsapp.operationsGroupId || '',
      operationsGroupName: settings?.whatsappMcp?.operationsGroupName || 'Allo Daily Operations',
      authorizedEmployeePhones: settings?.whatsappMcp?.authorizedEmployeePhones || [],
      managerPhone: settings?.whatsappMcp?.managerPhone || '',
      leadershipPhones: settings?.whatsappMcp?.leadershipPhones || [],
      mcpTools: mcpStatus.tools || [],
      mcpError: mcpStatus.error || '',
    };
  }

  async isAuthorizedRecipient(recipientPhoneOrGroup) {
    if (!recipientPhoneOrGroup) return false;
    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const wa = settings?.whatsappMcp || {};
    const allowed = new Set(
      [
        ...(wa.authorizedEmployeePhones || []),
        wa.managerPhone,
        ...(wa.leadershipPhones || []),
        wa.operationsGroupId,
        config.mcp.whatsapp.operationsGroupId,
      ]
        .filter(Boolean)
        .map((s) => s.trim())
    );
    return allowed.has(recipientPhoneOrGroup.trim());
  }

  async sendMessage({ to, message }) {
    const authorized = await this.isAuthorizedRecipient(to);
    if (!authorized) {
      return {
        ok: false,
        status: 'failed',
        error: `Recipient "${to}" is not in the authorized WhatsApp contacts/groups list.`,
      };
    }

    const mcpStatus = mcpClientManager.getStatus('whatsapp');
    if (!mcpStatus.connected) {
      return {
        ok: false,
        status: 'not_configured',
        error: 'WhatsApp MCP server is not connected.',
      };
    }

    const sendTool = mcpStatus.tools.find((t) =>
      ['send_message', 'send-message', 'whatsapp_send_message', 'send_whatsapp_message'].includes(t.name)
    );
    if (!sendTool) {
      return {
        ok: false,
        status: 'failed',
        error: 'Connected WhatsApp MCP server does not expose a recognized send_message tool.',
      };
    }

    const resp = await mcpClientManager.callTool('whatsapp', sendTool.name, {
      recipient: to,
      to,
      message,
      text: message,
    });

    if (resp.ok) {
      return {
        ok: true,
        status: 'sent',
        externalMessageId: resp.result?.messageId || resp.result?.id || '',
      };
    }
    return {
      ok: false,
      status: 'failed',
      error: resp.error,
    };
  }

  /**
   * Optionally verify a Daily Operations Update in the configured WhatsApp group
   * if the MCP server exposes an authorized message-retrieval tool.
   */
  async verifyGroupUpdate({ employeePhone, sinceDate }) {
    const mcpStatus = mcpClientManager.getStatus('whatsapp');
    if (!mcpStatus.connected) {
      return { verified: false, method: 'employee_confirmed', reason: 'WhatsApp MCP not connected' };
    }
    const listTool = mcpStatus.tools.find((t) =>
      ['list_messages', 'get_messages', 'read_group_messages'].includes(t.name)
    );
    if (!listTool) {
      return { verified: false, method: 'employee_confirmed', reason: 'MCP server does not support group message reading' };
    }

    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const groupId = settings?.whatsappMcp?.operationsGroupId || config.mcp.whatsapp.operationsGroupId;
    if (!groupId) {
      return { verified: false, method: 'employee_confirmed', reason: 'No operations group configured' };
    }

    const resp = await mcpClientManager.callTool('whatsapp', listTool.name, {
      groupId,
      chatId: groupId,
      since: sinceDate?.toISOString(),
    });
    if (!resp.ok) {
      return { verified: false, method: 'employee_confirmed', reason: resp.error };
    }

    const messages = Array.isArray(resp.result?.messages) ? resp.result.messages : [];
    const match = messages.find((m) => (m.sender || '').includes(employeePhone));
    if (match) {
      return {
        verified: true,
        method: 'whatsapp_mcp_verified',
        messageId: match.id || '',
      };
    }
    return { verified: false, method: 'employee_confirmed', reason: 'No matching group message found' };
  }
}

module.exports = new WhatsAppService();
