import { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  CheckCircle,
  DownloadSimple,
  Play,
  ShieldCheck,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { ProviderStatus } from '../../services/api';
import {
  cancelQueuedGeminiTaskApi,
  fetchGeminiModels,
  fetchGeminiUsage,
  resumeGeminiQuotaApi,
  runQueuedGeminiTaskApi,
  updateGeminiSettings,
} from '../../services/agentApi';
import { GeminiDiscoveredModel, GeminiUsageSummary } from '../../types/agents';
import { RoomScene } from '../../types/scene';

interface SettingsModalProps {
  isOpen: boolean;
  scene: RoomScene;
  providerStatus: ProviderStatus | null;
  onClose: () => void;
  onResetSaved: () => void;
}

export function SettingsModal({
  isOpen,
  scene,
  providerStatus,
  onClose,
  onResetSaved,
}: SettingsModalProps) {
  const [usage, setUsage] = useState<GeminiUsageSummary | null>(null);
  const [models, setModels] = useState<GeminiDiscoveredModel[]>([]);
  const [resolvedModels, setResolvedModels] = useState<{
    default: string | null;
    fast: string | null;
    reasoning: string | null;
  }>({ default: null, fast: null, reasoning: null });
  const [defaultModel, setDefaultModel] = useState('');
  const [fastModel, setFastModel] = useState('');
  const [reasoningModel, setReasoningModel] = useState('');
  const [dailyReqLimit, setDailyReqLimit] = useState(0);
  const [dailyTokLimit, setDailyTokLimit] = useState(0);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [isSavingAi, setIsSavingAi] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const loadGeminiState = async (refreshModels = false) => {
    try {
      const [u, m] = await Promise.all([
        fetchGeminiUsage(),
        fetchGeminiModels(refreshModels),
      ]);
      setUsage(u);
      setModels(m.models);
      setResolvedModels(m.resolved);
      setDefaultModel(u.settings.defaultModel || '');
      setFastModel(u.settings.fastModel || '');
      setReasoningModel(u.settings.reasoningModel || '');
      setDailyReqLimit(u.settings.dailyRequestLimit || 0);
      setDailyTokLimit(u.settings.dailyTokenLimit || 0);
      if (m.error) setAiNotice(m.error);
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Failed to load Gemini engine state.');
    }
  };

  useEffect(() => {
    if (isOpen) {
      setAiNotice(null);
      void loadGeminiState(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRefreshModels = async () => {
    setIsRefreshingModels(true);
    setAiNotice(null);
    await loadGeminiState(true);
    setIsRefreshingModels(false);
  };

  const handleSaveAiSettings = async () => {
    setIsSavingAi(true);
    setAiNotice(null);
    try {
      await updateGeminiSettings({
        defaultModel,
        fastModel,
        reasoningModel,
        dailyRequestLimit: dailyReqLimit,
        dailyTokenLimit: dailyTokLimit,
      });
      await loadGeminiState(false);
      setAiNotice('Gemini model & quota settings saved.');
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Failed to save AI settings.');
    } finally {
      setIsSavingAi(false);
    }
  };

  const handleResumeQuota = async (runQueued: boolean) => {
    setAiNotice(null);
    try {
      await resumeGeminiQuotaApi(runQueued);
      await loadGeminiState(false);
      setAiNotice(
        runQueued
          ? 'Gemini requests resumed and queued tasks processed.'
          : 'Gemini requests resumed.'
      );
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Failed to resume Gemini quota.');
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roomtwin-scene-${scene.architecture.dimensions.length}x${scene.architecture.dimensions.width}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#12171f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold text-white">
            RoomTwin Settings, Gemini AI Engine & Usage
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Quota Paused Alert */}
          {usage?.settings.quotaPaused && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3.5 text-amber-200">
              <div className="flex items-start gap-2">
                <WarningCircle size={18} className="mt-0.5 shrink-0 text-amber-400" />
                <div className="flex-1">
                  <p className="font-semibold">Gemini Requests Paused (Usage / Quota Protection)</p>
                  <p className="mt-1 text-[11px] text-amber-200/80">
                    {usage.settings.quotaPauseReason ||
                      'A Gemini rate or quota limit was reached. Additional requests are paused to prevent unexpected usage.'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResumeQuota(false)}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30"
                    >
                      <Play size={12} />
                      Resume Requests
                    </button>
                    {usage.queuedTasks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleResumeQuota(true)}
                        className="inline-flex items-center gap-1 rounded-md bg-teal-600/30 px-2.5 py-1 text-[11px] font-medium text-teal-200 hover:bg-teal-600/40"
                      >
                        <Play size={12} />
                        Resume & Run {usage.queuedTasks.length} Queued Task(s)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Primary Gemini Engine Status */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-teal-400" />
                <h3 className="font-semibold text-slate-200">Gemini-First AI Engine (Backend-Only)</h3>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshModels()}
                disabled={isRefreshingModels}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                <ArrowsClockwise size={12} className={isRefreshingModels ? 'animate-spin' : ''} />
                <span>Refresh Models</span>
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div>
                <span className="text-slate-400">API Key: </span>
                <span className={usage?.configured ? 'text-teal-400' : 'text-amber-400'}>
                  {usage?.configured ? 'Configured (Backend Env)' : 'Not Set (Local Demo Tools)'}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Provider: </span>
                <span className="text-slate-200">{providerStatus?.activeProvider || 'gemini'}</span>
              </div>
              <div>
                <span className="text-slate-400">Access Mode: </span>
                <span className="text-slate-200">{usage?.settings.accessMode || 'ai_studio_free'}</span>
              </div>
              <div>
                <span className="text-slate-400">Discovered Models: </span>
                <span className="text-slate-200">{models.length}</span>
              </div>
            </div>

            {usage?.billingNote && (
              <p className="mt-2.5 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-[11px] leading-relaxed text-slate-400">
                {usage.billingNote}
              </p>
            )}

            {/* Dynamic Model Role Configuration */}
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {[
                {
                  label: 'Default Model (Chat / Tasks)',
                  value: defaultModel,
                  setter: setDefaultModel,
                  resolved: resolvedModels.default,
                },
                {
                  label: 'Fast Model (Finance / Triage)',
                  value: fastModel,
                  setter: setFastModel,
                  resolved: resolvedModels.fast,
                },
                {
                  label: 'Reasoning Model (Research / Orch)',
                  value: reasoningModel,
                  setter: setReasoningModel,
                  resolved: resolvedModels.reasoning,
                },
              ].map((field) => (
                <div key={field.label}>
                  <label className="mb-1 block text-[10px] text-slate-400">{field.label}</label>
                  {models.length > 0 ? (
                    <select
                      value={field.value}
                      onChange={(e) => field.setter(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100"
                    >
                      <option value="">
                        Auto ({field.resolved || 'discover'})
                      </option>
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} ({m.recommendedTier})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={field.value}
                      placeholder={field.resolved || 'Auto-discover when key set'}
                      onChange={(e) => field.setter(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500"
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Soft Daily Caps */}
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] text-slate-400">
                  Daily Request Cap (0 = API limit only)
                </label>
                <input
                  type="number"
                  min={0}
                  value={dailyReqLimit}
                  onChange={(e) => setDailyReqLimit(Number(e.target.value) || 0)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-400">
                  Daily Token Cap (0 = API limit only)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={dailyTokLimit}
                  onChange={(e) => setDailyTokLimit(Number(e.target.value) || 0)}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100"
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              {aiNotice ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-teal-300">
                  <CheckCircle size={13} />
                  {aiNotice}
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">
                  All 4 default agents & new agents inherit this Gemini service.
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleSaveAiSettings()}
                disabled={isSavingAi}
                className="rounded-lg bg-teal-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-teal-500 disabled:opacity-50"
              >
                {isSavingAi ? 'Saving...' : 'Save Gemini Config'}
              </button>
            </div>
          </div>

          {/* Usage & Token Telemetry */}
          {usage && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
              <h3 className="font-semibold text-slate-200">Gemini Usage & Quota Telemetry</h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <div className="text-[10px] text-slate-400">Today Requests</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {usage.today.requests}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <div className="text-[10px] text-slate-400">Today Tokens</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {usage.today.tokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <div className="text-[10px] text-slate-400">All-Time Requests</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-teal-300">
                    {usage.totals.totalRequests}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <div className="text-[10px] text-slate-400">All-Time Tokens</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-teal-300">
                    {usage.totals.totalTokens.toLocaleString()}
                  </div>
                </div>
              </div>

              {usage.byModel.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1 text-[11px] font-medium text-slate-300">Usage by Model</div>
                  <div className="space-y-1">
                    {usage.byModel.map((m) => (
                      <div
                        key={m.model}
                        className="flex items-center justify-between rounded border border-slate-800/80 bg-slate-950/50 px-2.5 py-1 font-mono text-[11px]"
                      >
                        <span className="text-slate-200">{m.model}</span>
                        <span className="text-slate-400">
                          {m.requests} req · {m.totalTokens.toLocaleString()} tok
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {usage.queuedTasks.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1 text-[11px] font-medium text-amber-300">
                    Preserved Queued Tasks ({usage.queuedTasks.length})
                  </div>
                  <div className="space-y-1.5">
                    {usage.queuedTasks.map((qt) => (
                      <div
                        key={qt.id}
                        className="flex items-center justify-between gap-2 rounded border border-amber-500/30 bg-amber-950/20 px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] text-slate-200">{qt.requestText}</div>
                          <div className="text-[10px] text-slate-400">
                            Agent: {qt.agentId || 'orchestrator'} · {qt.createdAt.slice(0, 19)}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void runQueuedGeminiTaskApi(qt.id).then(() => loadGeminiState(false))
                            }
                            className="rounded bg-teal-600/30 px-2 py-0.5 text-[10px] text-teal-200 hover:bg-teal-600/40"
                          >
                            Run
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void cancelQueuedGeminiTaskApi(qt.id).then(() =>
                                loadGeminiState(false)
                              )
                            }
                            className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                          >
                            Drop
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Decluttering Summary */}
          <div>
            <h3 className="mb-2 font-semibold text-slate-200">
              Automatically Excluded Clutter ({scene.excludedClutter.length})
            </h3>
            {scene.excludedClutter.length === 0 ? (
              <p className="text-slate-400">No clutter exclusions recorded.</p>
            ) : (
              <div className="space-y-1.5">
                {scene.excludedClutter.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2"
                  >
                    <p className="font-medium text-slate-200">{item.name}</p>
                    <p className="text-[11px] text-slate-400">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Scene Notes */}
          {scene.notes.length > 0 && (
            <div>
              <h3 className="mb-1.5 font-semibold text-slate-200">Reconstruction Notes</h3>
              <ul className="list-disc space-y-1 pl-4 text-slate-400">
                {scene.notes.map((n, idx) => (
                  <li key={idx}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-[#0e131a] px-5 py-3.5">
          <button
            type="button"
            onClick={onResetSaved}
            className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash size={14} />
            <span>Reset Saved Room</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <DownloadSimple size={14} />
            <span>Export Scene JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
}
