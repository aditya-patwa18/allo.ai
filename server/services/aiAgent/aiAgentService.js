const { GoogleGenAI } = require('@google/genai');
const config = require('../../config/env');
const AgentConversation = require('../../models/AgentConversation');
const IntegrationConfig = require('../../models/IntegrationConfig');
const { TOOL_DEFINITIONS, executeAgentTool } = require('../../tools/agentTools');
const { generateId } = require('../../utils/idGenerator');
const { formatDateInTZ } = require('../../utils/dateUtils');

function getAuthorizedTools(userRole) {
  return TOOL_DEFINITIONS.filter((t) => t.allowedRoles.includes(userRole));
}

function summarizeToolData(toolName, res) {
  if (!res.ok) return res.error || res.status || 'Failed';
  const d = res.data;
  if (Array.isArray(d)) return `Returned ${d.length} record(s)`;
  if (d && typeof d === 'object') return `Executed ${toolName} successfully`;
  return 'Done';
}

async function runWithGemini({ message, history, user, modelName }) {
  const ai = new GoogleGenAI({ apiKey: config.ai.geminiApiKey });
  const allowedTools = getAuthorizedTools(user.role);
  const functionDeclarations = allowedTools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));

  const systemInstruction = `You are Allo AI, the Intelligent Operations Manager Assistant for Allo Innoware.
Current user: ${user.name} (${user.employeeId}), role: ${user.role}.
Always use your tools to query live operational data before answering. Never invent task statuses, dates, or delivery results.
If a tool returns requires_confirmation, ask the user to confirm the pending action in the UI.`;

  const contents = [
    ...history.slice(-8).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content || '' }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const toolCallsLog = [];
  let pendingAction = null;

  for (let step = 0; step < 4; step += 1) {
    const response = await ai.models.generateContent({
      model: modelName || 'gemini-2.5-flash',
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations }],
        temperature: 0.2,
      },
    });

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      return {
        reply: response.text || 'Completed.',
        toolCalls: toolCallsLog,
        pendingAction,
      };
    }

    const functionResponses = [];
    for (const call of calls) {
      const execRes = await executeAgentTool(call.name, call.args || {}, user);
      toolCallsLog.push({
        toolName: call.name,
        args: call.args || {},
        status: execRes.requiresConfirmation ? 'requires_confirmation' : execRes.ok ? 'executed' : 'failed',
        resultSummary: summarizeToolData(call.name, execRes),
        data: execRes.data,
      });

      if (execRes.requiresConfirmation) {
        pendingAction = {
          actionId: generateId('ACT'),
          toolName: call.name,
          args: call.args || {},
          description: execRes.description,
          confirmed: false,
        };
      }

      functionResponses.push({
        functionResponse: {
          name: call.name,
          response: execRes,
        },
      });
    }

    contents.push(response.candidates[0].content);
    contents.push({ role: 'user', parts: functionResponses });

    if (pendingAction) {
      return {
        reply: `I need your confirmation before executing **${pendingAction.toolName}**: ${pendingAction.description}`,
        toolCalls: toolCallsLog,
        pendingAction,
      };
    }
  }

  return {
    reply: 'I completed the tool checks. Please review the results above.',
    toolCalls: toolCallsLog,
    pendingAction,
  };
}

/**
 * Deterministic live-tool router used when no external LLM API key is configured.
 * Still executes real MongoDB/integration tools — never fabricates answers.
 */
async function runWithLiveToolRouter({ message, user }) {
  const q = message.toLowerCase();
  const toolCalls = [];
  let pendingAction = null;

  const runTool = async (name, args = {}) => {
    const res = await executeAgentTool(name, args, user);
    toolCalls.push({
      toolName: name,
      args,
      status: res.requiresConfirmation ? 'requires_confirmation' : res.ok ? 'executed' : 'failed',
      resultSummary: summarizeToolData(name, res),
      data: res.data,
    });
    if (res.requiresConfirmation) {
      pendingAction = {
        actionId: generateId('ACT'),
        toolName: name,
        args,
        description: res.description,
        confirmed: false,
      };
    }
    return res;
  };

  if (q.includes('due today') || (q.includes('pending') && q.includes('today'))) {
    const res = await runTool('get_tasks_due_today');
    const items = res.data || [];
    const reply = items.length
      ? `There are **${items.length}** task(s) due today:\n` +
        items.map((c) => `- **${c.task?.taskName}** (${c.cycleId}) — ${c.assignedEmployee?.name} [${c.status}]`).join('\n')
      : 'No tasks are due today.';
    return { reply, toolCalls, pendingAction };
  }

  if (q.includes('most overdue') || q.includes('team') || q.includes('performance') || q.includes('summarize')) {
    const res = await runTool('get_team_performance');
    if (!res.ok) return { reply: res.error, toolCalls, pendingAction };
    const stats = res.data || [];
    const sorted = [...stats].sort((a, b) => b.overdue - a.overdue);
    const top = sorted[0];
    const lines = stats.map(
      (s) => `- **${s.name}**: ${s.completed}/${s.totalCycles} completed (${s.completionRate}%), ${s.pending} pending, ${s.overdue} overdue`
    );
    const lead = top && top.overdue > 0 ? `**${top.name}** currently has the most overdue tasks (${top.overdue}).\n\n` : '';
    return { reply: `${lead}**Team Operational Performance:**\n${lines.join('\n')}`, toolCalls, pendingAction };
  }

  if (q.includes('overdue')) {
    const minDays = q.includes('more than one day') || q.includes('1 day') ? 1 : 0;
    const res = await runTool('get_overdue_tasks', minDays ? { minDaysOverdue: minDays } : {});
    const items = res.data || [];
    const reply = items.length
      ? `Found **${items.length}** overdue/escalated task(s):\n` +
        items
          .map(
            (c) =>
              `- **${c.task?.taskName}** (${c.cycleId}) — ${c.assignedEmployee?.name}, due ${formatDateInTZ(c.dueDate)}, overdue by **${c.overdueDuration}**, status: \`${c.status}\``
          )
          .join('\n')
      : 'There are currently no overdue tasks matching your criteria.';
    return { reply, toolCalls, pendingAction };
  }

  if (q.includes('escalation') || q.includes('escalated')) {
    const empMatch = message.match(/employee\s+([a-z0-9]+)/i);
    const res = await runTool('get_escalation_history', empMatch ? { employeeName: `Employee ${empMatch[1]}` } : {});
    if (!res.ok) return { reply: res.error, toolCalls, pendingAction };
    const items = res.data || [];
    const reply = items.length
      ? `Found **${items.length}** escalation record(s):\n` +
        items
          .map(
            (e) =>
              `- **${e.escalationId}** (${e.task?.taskName || e.taskId}) — ${e.employee?.name}, reason: ${e.triggerReason}, status: \`${e.resolutionStatus}\`, manager ack: ${e.managerAcknowledged ? 'Yes' : 'No'}`
          )
          .join('\n')
      : 'No escalation records found.';
    return { reply, toolCalls, pendingAction };
  }

  if (q.includes('acknowledged') || q.includes('acknowledgement')) {
    const res = await runTool('get_manager_acknowledgements');
    if (!res.ok) return { reply: res.error, toolCalls, pendingAction };
    const items = res.data || [];
    const reply = items.length
      ? `Recent manager alerts & acknowledgements:\n` +
        items
          .slice(0, 6)
          .map(
            (a) =>
              `- **${a.cycleId}** (${a.channel}) — Ack: **${a.acknowledgementStatus}**${a.acknowledgedBy ? ` by ${a.acknowledgedBy.name}` : ''}`
          )
          .join('\n')
      : 'No manager alert acknowledgements recorded yet.';
    return { reply, toolCalls, pendingAction };
  }

  if (q.includes('create') && q.includes('task')) {
    const freqMatch = q.match(/every\s+(\d+)\s+days?/i);
    const empMatch = message.match(/employee\s+([a-z0-9]+)/i);
    const res = await runTool('create_recurring_task', {
      taskName: 'AI Created Recurring Task',
      frequencyDays: freqMatch ? parseInt(freqMatch[1], 10) : 15,
      employeeName: empMatch ? `Employee ${empMatch[1]}` : 'Employee B',
    });
    if (res.requiresConfirmation) {
      return {
        reply: `Please confirm creating this recurring task: ${pendingAction.description}`,
        toolCalls,
        pendingAction,
      };
    }
    return { reply: res.ok ? `Created task ${res.data.taskId}` : res.error, toolCalls, pendingAction };
  }

  if (q.includes('whatsapp') || q.includes('remind') || q.includes('notify')) {
    const empMatch = message.match(/employee\s+([a-z0-9]+)/i);
    const target = q.includes('manager') ? 'Manager' : empMatch ? `Employee ${empMatch[1]}` : 'Manager';
    const tool = q.includes('whatsapp') ? 'send_whatsapp_notification' : 'send_email_notification';
    const res = await runTool(tool, {
      recipientName: target,
      message: `Operational follow-up requested by ${user.name}: please review pending/overdue tasks in Allo AI.`,
    });
    if (res.requiresConfirmation) {
      return {
        reply: `Confirmation required before sending external notification to **${target}**.`,
        toolCalls,
        pendingAction,
      };
    }
    return { reply: res.ok ? 'Notification sent.' : res.error, toolCalls, pendingAction };
  }

  if (q.includes('portal task') || q.includes('daily operations')) {
    const taskNameMatch = message.match(/(Portal Task [A-Z]|Daily Operations Update)/i);
    const res = await runTool('get_task_details', {
      taskName: taskNameMatch ? taskNameMatch[1] : 'Portal Task A',
    });
    if (!res.ok) return { reply: res.error, toolCalls, pendingAction };
    const { task, recentCycles } = res.data;
    const latest = recentCycles[0];
    return {
      reply: `**${task.taskName}** (${task.taskId}) is assigned to **${task.assignedEmployee?.name}** every ${task.frequencyDays} day(s).\nLatest cycle: **${latest?.cycleId}** — Status: \`${latest?.status}\`, Due: ${latest ? formatDateInTZ(latest.dueDate) : 'N/A'}.`,
      toolCalls,
      pendingAction,
    };
  }

  // Default: fetch pending tasks
  const res = await runTool('get_pending_tasks');
  const items = res.data || [];
  return {
    reply: items.length
      ? `Here are the **${items.length}** currently pending task cycles:\n` +
        items
          .slice(0, 8)
          .map((c) => `- **${c.task?.taskName}** (${c.cycleId}) — ${c.assignedEmployee?.name}, due ${formatDateInTZ(c.dueDate)}`)
          .join('\n')
      : 'All assigned tasks are currently up to date with no pending cycles.',
    toolCalls,
    pendingAction,
  };
}

class AiAgentService {
  async chat({ user, conversationId, message }) {
    let conv = conversationId
      ? await AgentConversation.findOne({ conversationId, user: user._id })
      : null;

    if (!conv) {
      conv = await AgentConversation.create({
        conversationId: conversationId || generateId('CONV'),
        user: user._id,
        title: message.slice(0, 48),
        messages: [],
      });
    }

    conv.messages.push({ role: 'user', content: message, timestamp: new Date() });

    const settings = await IntegrationConfig.findOne({ key: 'global_settings' });
    const provider = settings?.aiAgent?.provider || config.ai.provider;
    const modelName = settings?.aiAgent?.model || config.ai.model;

    let result;
    if (provider === 'gemini' && config.ai.geminiApiKey) {
      try {
        result = await runWithGemini({
          message,
          history: conv.messages,
          user,
          modelName,
        });
      } catch (err) {
        result = await runWithLiveToolRouter({ message, user });
        result.reply = `${result.reply}\n\n_(Note: Gemini API fallback triggered: ${err.message})_`;
      }
    } else {
      result = await runWithLiveToolRouter({ message, user });
    }

    conv.messages.push({
      role: 'assistant',
      content: result.reply,
      toolCalls: result.toolCalls,
      pendingAction: result.pendingAction || undefined,
      timestamp: new Date(),
    });
    await conv.save();

    return {
      conversationId: conv.conversationId,
      reply: result.reply,
      toolCalls: result.toolCalls,
      pendingAction: result.pendingAction,
      mode: provider === 'gemini' && config.ai.geminiApiKey ? 'gemini-llm' : 'live-tool-router',
    };
  }

  async confirmAction({ user, conversationId, actionId, approve }) {
    const conv = await AgentConversation.findOne({ conversationId, user: user._id });
    if (!conv) {
      const err = new Error('Conversation not found');
      err.statusCode = 404;
      throw err;
    }

    const msgWithAction = [...conv.messages]
      .reverse()
      .find((m) => m.pendingAction && m.pendingAction.actionId === actionId && !m.pendingAction.confirmed);

    if (!msgWithAction) {
      const err = new Error('Pending action not found or already resolved');
      err.statusCode = 404;
      throw err;
    }

    msgWithAction.pendingAction.confirmed = true;

    if (!approve) {
      const reply = `Cancelled action **${msgWithAction.pendingAction.toolName}**.`;
      conv.messages.push({ role: 'assistant', content: reply, timestamp: new Date() });
      await conv.save();
      return { conversationId, reply, cancelled: true };
    }

    const execRes = await executeAgentTool(
      msgWithAction.pendingAction.toolName,
      msgWithAction.pendingAction.args || {},
      user,
      { confirmed: true }
    );

    const reply = execRes.ok
      ? `Executed **${msgWithAction.pendingAction.toolName}** successfully.`
      : `Action **${msgWithAction.pendingAction.toolName}** failed: ${execRes.error || execRes.status}`;

    conv.messages.push({
      role: 'assistant',
      content: reply,
      toolCalls: [
        {
          toolName: msgWithAction.pendingAction.toolName,
          args: msgWithAction.pendingAction.args,
          status: execRes.ok ? 'executed' : 'failed',
          resultSummary: summarizeToolData(msgWithAction.pendingAction.toolName, execRes),
          data: execRes.data,
        },
      ],
      timestamp: new Date(),
    });
    await conv.save();

    return { conversationId, reply, execRes };
  }
}

module.exports = new AiAgentService();
