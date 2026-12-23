import React from 'react';
import AiAgentWidget from '../components/AiAgentWidget';

export default function AgentPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Operations Agent</h1>
        <p className="text-sm text-slate-500">
          Natural-language operational assistant backed by authorized database, SLA, and MCP tools.
        </p>
      </div>
      <AiAgentWidget embedded />
    </div>
  );
}
