import { useState } from 'react';
import {
  CaretLeft,
  CaretRight,
  Pause,
  Play,
  Plus,
  Robot,
  Sparkle,
} from '@phosphor-icons/react';
import { AgentProfile, OperationalStatus } from '../../types/agents';

interface AgentRosterSidebarProps {
  agents: AgentProfile[];
  selectedAgentId: string | null;
  globalAmbientPaused: boolean;
  onSelectAgent: (id: string) => void;
  onOpenAddAgent: () => void;
  onTogglePauseAgent: (agent: AgentProfile) => void;
  onToggleGlobalAmbient: () => void;
  onAllToWorkstations: () => void;
}

const STATUS_BADGE: Record<OperationalStatus, { label: string; cls: string }> = {
  idle: { label: 'Idle', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
  thinking: { label: 'Thinking', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse' },
  working: { label: 'Working', cls: 'bg-teal-500/20 text-teal-300 border-teal-500/40 animate-pulse' },
  waiting_for_approval: {
    label: 'Approval',
    cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  waiting_for_input: { label: 'Input', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  completed: { label: 'Done', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  paused: { label: 'Paused', cls: 'bg-slate-900 text-slate-500 border-slate-800' },
  error: { label: 'Error', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
};

export function AgentRosterSidebar({
  agents,
  selectedAgentId,
  globalAmbientPaused,
  onSelectAgent,
  onOpenAddAgent,
  onTogglePauseAgent,
  onToggleGlobalAmbient,
  onAllToWorkstations,
}: AgentRosterSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#11161d]/90 px-3 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur-md hover:border-teal-500/40"
      >
        <Robot size={15} className="text-teal-400" />
        <span>Agents ({agents.length})</span>
        <CaretRight size={13} />
      </button>
    );
  }

  return (
    <aside className="pointer-events-auto flex max-h-[calc(100vh-14rem)] w-72 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#11161d]/90 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Robot size={16} className="text-teal-400" />
          <span className="text-xs font-semibold text-slate-100">
            Room Agents ({agents.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenAddAgent}
            className="flex items-center gap-1 rounded-md bg-teal-600 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-teal-500"
          >
            <Plus size={12} weight="bold" />
            <span>Add New Agent</span>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse sidebar"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <CaretLeft size={14} />
          </button>
        </div>
      </div>

      {/* Ambient controls */}
      <div className="flex items-center gap-1.5 border-b border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5 text-[10px]">
        <button
          type="button"
          onClick={onToggleGlobalAmbient}
          className={`flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1 font-medium transition ${
            globalAmbientPaused
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white'
          }`}
        >
          {globalAmbientPaused ? <Play size={11} /> : <Pause size={11} />}
          <span>{globalAmbientPaused ? 'Resume Ambient' : 'Pause Ambient'}</span>
        </button>
        <button
          type="button"
          onClick={onAllToWorkstations}
          className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-1 font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
          title="Send all agents to their workstations"
        >
          <Sparkle size={11} className="text-teal-400" />
          <span>To Desks</span>
        </button>
      </div>

      {/* Agent cards */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
        {agents.map((agent) => {
          const isSelected = agent.id === selectedAgentId;
          const badge = STATUS_BADGE[agent.operationalStatus] || STATUS_BADGE.idle;
          return (
            <div
              key={agent.id}
              onClick={() => onSelectAgent(agent.id)}
              className={`group cursor-pointer rounded-lg border p-2 transition ${
                isSelected
                  ? 'border-teal-500/60 bg-teal-950/35'
                  : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-900/90'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-700 bg-slate-950">
                  <img
                    src={`/api/character-assets/${encodeURIComponent(agent.characterAssetId)}/image/front`}
                    alt={agent.name}
                    className="h-9 w-9 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-semibold text-slate-100">
                      {agent.name}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="truncate text-[10px] font-medium text-teal-300/90">{agent.role}</p>
                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-400">
                    <span className="truncate">
                      <span className="capitalize text-slate-300">{agent.visualState}</span> ·{' '}
                      {agent.currentActivity}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePauseAgent(agent);
                      }}
                      title={agent.operationalStatus === 'paused' ? 'Resume agent' : 'Pause agent'}
                      className="shrink-0 rounded p-0.5 text-slate-500 opacity-0 transition hover:bg-slate-800 hover:text-white group-hover:opacity-100"
                    >
                      {agent.operationalStatus === 'paused' ? (
                        <Play size={11} />
                      ) : (
                        <Pause size={11} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
