import { useState } from 'react';
import {
  Bell,
  CaretDown,
  CaretUp,
  Check,
  PaperPlaneRight,
  TerminalWindow,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  AgentExecution,
  AgentProfile,
  PendingApproval,
} from '../../types/agents';
import { resolveApprovalApi, sendOrchestratorCommand } from '../../services/agentApi';
import { parseRoomBehaviorCommand, RoomBehaviorCommand } from '../../engine/ambientActivityEngine';

interface GlobalCommandBarProps {
  agents: AgentProfile[];
  executions: AgentExecution[];
  pendingApprovals: PendingApproval[];
  onRefreshAll: () => Promise<void>;
  onRoomBehaviorCommand: (cmd: RoomBehaviorCommand) => void;
}

export function GlobalCommandBar({
  agents,
  executions,
  pendingApprovals,
  onRefreshAll,
  onRoomBehaviorCommand,
}: GlobalCommandBarProps) {
  const [command, setCommand] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [lastResult, setLastResult] = useState<{
    participatingAgents: Array<{ id: string; name: string; role: string }>;
    unifiedResponse: string;
  } | null>(null);
  const [feedOpen, setFeedOpen] = useState(false);

  const workingAgents = agents.filter(
    (a) => a.operationalStatus === 'working' || a.operationalStatus === 'thinking'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || isRunning) return;
    setCommand('');

    // Handle pure visual room behavior commands directly without calling LLM
    const behavior = parseRoomBehaviorCommand(trimmed);
    if (behavior) {
      onRoomBehaviorCommand(behavior);
      setLastResult({
        participatingAgents: [],
        unifiedResponse: `Room behavior command executed locally: ${behavior.type.replace(/_/g, ' ')}.`,
      });
      return;
    }

    setIsRunning(true);
    try {
      const res = await sendOrchestratorCommand(trimmed);
      setLastResult({
        participatingAgents: res.participatingAgents,
        unifiedResponse: res.unifiedResponse,
      });
      await onRefreshAll();
    } catch (err) {
      setLastResult({
        participatingAgents: [],
        unifiedResponse: err instanceof Error ? err.message : 'Orchestrator command failed.',
      });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="pointer-events-auto flex w-full max-w-3xl flex-col gap-2">
      {/* Expandable Result / Activity Feed Drawer */}
      {(lastResult || feedOpen || pendingApprovals.length > 0) && (
        <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-800 bg-[#11161d]/95 p-3 text-xs shadow-2xl backdrop-blur-md">
          {pendingApprovals.length > 0 && (
            <div className="mb-2.5 space-y-1.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-orange-300">
                <Bell size={13} weight="fill" />
                <span>Pending Approvals ({pendingApprovals.length})</span>
              </p>
              {pendingApprovals.map((appr) => (
                <div
                  key={appr.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-orange-500/30 bg-orange-950/25 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-orange-200">{appr.toolName}</span>
                    <p className="truncate text-[11px] text-slate-300">{appr.reason}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await resolveApprovalApi(appr.id, true);
                        await onRefreshAll();
                      }}
                      className="flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-500"
                    >
                      <Check size={11} />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await resolveApprovalApi(appr.id, false);
                        await onRefreshAll();
                      }}
                      className="flex items-center gap-1 rounded bg-rose-600/80 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-500"
                    >
                      <X size={11} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {lastResult && (
            <div className="mb-2 rounded-lg border border-teal-500/30 bg-slate-900/90 p-2.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-400">
                    Orchestrator Output
                  </span>
                  {lastResult.participatingAgents.map((a) => (
                    <span
                      key={a.id}
                      className="rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-medium text-teal-200"
                    >
                      {a.name} ({a.role})
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setLastResult(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={13} />
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-200">
                {lastResult.unifiedResponse}
              </pre>
            </div>
          )}

          {feedOpen && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Recent Agent Activity Feed
              </p>
              {executions.length === 0 ? (
                <p className="text-slate-500">No executions yet.</p>
              ) : (
                executions.slice(0, 6).map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded border border-slate-800/80 bg-slate-900/60 px-2 py-1"
                  >
                    <span className="truncate text-slate-200">{ex.request}</span>
                    <span
                      className={`shrink-0 text-[10px] font-semibold ${
                        ex.executionStatus === 'error'
                          ? 'text-rose-400'
                          : ex.executionStatus === 'running'
                          ? 'text-teal-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {ex.executionStatus}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Global Command Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#11161d]/95 px-3 py-2 shadow-xl backdrop-blur-md"
      >
        <TerminalWindow size={16} className="shrink-0 text-teal-400" />
        <input
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          disabled={isRunning}
          placeholder='Global Command Centre: "What’s happening in AI today?" or "Create my tasks for tomorrow"...'
          className="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
        />

        {workingAgents.length > 0 && (
          <span className="flex items-center gap-1 rounded bg-teal-500/20 px-2 py-0.5 text-[10px] font-medium text-teal-300">
            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-teal-400" />
            {workingAgents.map((a) => a.name).join(', ')} working
          </span>
        )}

        {pendingApprovals.length > 0 && (
          <span className="flex items-center gap-1 rounded bg-orange-500/20 px-2 py-0.5 text-[10px] font-semibold text-orange-300">
            <WarningCircle size={12} />
            {pendingApprovals.length}
          </span>
        )}

        <button
          type="button"
          onClick={() => setFeedOpen((v) => !v)}
          className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] font-medium text-slate-300 hover:text-white"
        >
          <span>Feed</span>
          {feedOpen ? <CaretDown size={11} /> : <CaretUp size={11} />}
        </button>

        <button
          type="submit"
          disabled={isRunning || !command.trim()}
          className="flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:opacity-50"
        >
          <PaperPlaneRight size={13} weight="bold" />
          <span>{isRunning ? 'Routing...' : 'Run'}</span>
        </button>
      </form>
    </div>
  );
}
