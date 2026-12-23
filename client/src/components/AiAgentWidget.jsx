import React, { useState, useEffect, useRef } from 'react';
import { Terminal, Send, X, Check, AlertCircle, Loader2, ShieldAlert } from 'lucide-react';
import api from '../services/api';

const SUGGESTED_PROMPTS = [
  'Show me all tasks pending today.',
  'Which employee has the most overdue tasks?',
  'Has Employee B completed Portal Task A?',
  'Show me the escalation history for Employee D.',
  'Has the manager acknowledged the pending task?',
  'Summarize the team performance.',
];

function renderInlineMarkdown(text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function MessageContent({ content }) {
  return (
    <div className="assistant-message-content">
      {String(content || '').split('\n').map((line, index) => {
        if (!line.trim()) return <div key={index} className="assistant-message-gap" />;

        const heading = line.match(/^\s*#{1,3}\s+(.+)$/);
        if (heading) {
          return <div key={index} className="assistant-message-heading">{renderInlineMarkdown(heading[1])}</div>;
        }

        const listItem = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (listItem) {
          return (
            <div
              key={index}
              className={`assistant-list-item${listItem[1].length > 0 ? ' assistant-list-nested' : ''}`}
            >
              <span className="assistant-list-marker">{listItem[2]}</span>
              <span>{renderInlineMarkdown(listItem[3])}</span>
            </div>
          );
        }

        return <p key={index} className="assistant-message-paragraph">{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

export default function AiAgentWidget({ embedded = false, externalOpen, onClose }) {
  const [internalOpen, setInternalOpen] = useState(embedded);
  const open = embedded ? true : externalOpen !== undefined ? externalOpen : internalOpen;
  const closeDrawer = () => {
    if (onClose) onClose();
    else setInternalOpen(false);
  };

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    if (open && messages.length === 0) {
      api
        .get('/agent/conversations')
        .then((res) => {
          const latest = res.data.conversations?.[0];
          if (latest) {
            setConversationId(latest.conversationId);
            setMessages(
              (latest.messages || []).map((message) => ({
                ...message,
                pendingAction: message.pendingAction?.actionId ? message.pendingAction : null,
              }))
            );
          }
        })
        .catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textToSend) => {
    const text = (textToSend || input).trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: 'user', content: text, timestamp: new Date().toISOString() }]);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const res = await api.post('/agent/chat', { conversationId, message: text });
      setConversationId(res.data.conversationId);
      setMode(res.data.mode || '');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.data.reply,
          toolCalls: res.data.toolCalls || [],
          pendingAction: res.data.pendingAction || null,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Error: ${err.response?.data?.error || err.message}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (actionId, approve) => {
    if (!conversationId || !actionId) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'This approval is no longer available. Please ask me to run the request again.',
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/agent/confirm', { conversationId, actionId, approve });
      setMessages((prev) => [
        ...prev.map((m) =>
          m.pendingAction?.actionId === actionId
            ? { ...m, pendingAction: { ...m.pendingAction, confirmed: true } }
            : m
        ),
        {
          role: 'assistant',
          content: res.data.reply,
          toolCalls: res.data.execRes
            ? [
                {
                  toolName: res.data.execRes.ok ? 'Action Executed' : 'Action Failed',
                  status: res.data.execRes.ok ? 'executed' : 'failed',
                  resultSummary: res.data.execRes.error || 'Completed',
                },
              ]
            : [],
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Could not complete the approval: ${err.response?.data?.error || err.message}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const containerClass = embedded
    ? 'assistant-panel flex flex-col h-[calc(100vh-11rem)] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden'
    : 'assistant-panel fixed inset-y-0 right-0 z-50 w-[440px] max-w-full flex flex-col bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-lg';

  return (
    <div className={containerClass}>
      <div className="assistant-header h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-white dark:bg-zinc-900">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200">
            <Terminal className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Operations Assistant</div>
            <div className="text-[11px] text-zinc-500">
              {mode ? `Engine: ${mode}` : 'Authorized Tool Execution'}
            </div>
          </div>
        </div>
        {!embedded && (
          <button
            onClick={closeDrawer}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="assistant-messages flex-1 overflow-y-auto p-4 space-y-4 bg-zinc-50/50 dark:bg-zinc-950/40">
        {messages.length === 0 && (
          <div className="space-y-3">
            <div className="assistant-intro p-3.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Query live task cycles, overdue SLAs, manager acknowledgements, and escalations, or trigger authorized operational actions.
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">Quick Queries</div>
              <div className="grid gap-1.5">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendMessage(p)}
                    className="assistant-prompt text-left text-xs px-3 py-2 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 text-zinc-700 dark:text-zinc-200 transition"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`assistant-bubble assistant-${m.role} max-w-[90%] rounded-md px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100'
              }`}
            >
              <MessageContent content={m.content} />
            </div>

            {m.toolCalls?.length > 0 && (
              <div className="mt-1.5 space-y-1 w-full max-w-[90%]">
                {m.toolCalls.map((tc, tIdx) => (
                  <div
                    key={tIdx}
                    className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300"
                  >
                    {tc.status === 'executed' ? (
                      <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                    )}
                    <span className="font-mono font-medium text-zinc-800 dark:text-zinc-100">{tc.toolName}</span>
                    <span className="truncate text-zinc-500">{tc.resultSummary}</span>
                  </div>
                ))}
              </div>
            )}

            {m.pendingAction?.actionId && !m.pendingAction.confirmed && (
              <div className="mt-2 p-3 rounded-md border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-800 max-w-[90%] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Approval Required
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-200 font-mono">
                  {m.pendingAction.description}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleConfirm(m.pendingAction.actionId, true)}
                    disabled={loading}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-zinc-900 text-white hover:bg-zinc-800"
                  >
                    {loading ? 'Working…' : 'Approve & Execute'}
                  </button>
                  <button
                    onClick={() => handleConfirm(m.pendingAction.actionId, false)}
                    disabled={loading}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-zinc-300 text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Running operational tools...
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about tasks, SLAs, escalations, or reminders..."
          className="flex-1 text-xs px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-3 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 text-white disabled:opacity-40 transition"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
