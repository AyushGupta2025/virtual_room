import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Brain,
  Briefcase,
  ChatCircleDots,
  Gear,
  Lock,
  LockOpen,
  PaperPlaneRight,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react';
import {
  AgentChatMessage,
  AgentExecution,
  AgentMemoryItem,
  AgentProfile,
  AppSectionView,
  AutonomyLevel,
  CharacterAsset,
  DataNamespace,
  GeminiDiscoveredModel,
  GeminiModelTier,
  ToolCatalogItem,
} from '../../types/agents';
import {
  addMemoryItem,
  deleteAgentById,
  deleteMemoryItem,
  fetchAgentDetail,
  fetchGeminiModels,
  patchAgent,
  sendAgentChat,
} from '../../services/agentApi';
import { parseRoomBehaviorCommand, RoomBehaviorCommand } from '../../engine/ambientActivityEngine';
import { ROOM_ANCHORS } from '../../engine/characterNavigation';

interface AgentDetailPanelProps {
  agent: AgentProfile;
  assets: CharacterAsset[];
  toolsCatalog: ToolCatalogItem[];
  onClose: () => void;
  onAgentUpdated: () => Promise<void>;
  onRoomBehaviorCommand: (cmd: RoomBehaviorCommand) => void;
  onOpenSection: (section: AppSectionView) => void;
}

type TabId = 'chat' | 'workspace' | 'memory' | 'config';

export function AgentDetailPanel({
  agent,
  assets,
  toolsCatalog,
  onClose,
  onAgentUpdated,
  onRoomBehaviorCommand,
  onOpenSection,
}: AgentDetailPanelProps) {
  const [tab, setTab] = useState<TabId>('chat');
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [executions, setExecutions] = useState<AgentExecution[]>([]);
  const [memories, setMemories] = useState<AgentMemoryItem[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Memory form
  const [newMem, setNewMem] = useState('');
  const [newMemType, setNewMemType] = useState<AgentMemoryItem['memoryType']>('fact');

  // Config draft state
  const [editInstructions, setEditInstructions] = useState(agent.systemInstructions);
  const [editAutonomy, setEditAutonomy] = useState<AutonomyLevel>(agent.autonomyLevel);
  const [editAssetId, setEditAssetId] = useState(agent.characterAssetId);
  const [editTools, setEditTools] = useState<string[]>(agent.toolPermissions);
  const [editDataPerms, setEditDataPerms] = useState<DataNamespace[]>(agent.dataPermissions);
  const [editModelTier, setEditModelTier] = useState<GeminiModelTier>(agent.modelTier || 'default');
  const [editModelOverride, setEditModelOverride] = useState<string>(agent.modelOverride || '');
  const [availableModels, setAvailableModels] = useState<GeminiDiscoveredModel[]>([]);
  const [posX, setPosX] = useState(agent.roomPosition.x);
  const [posZ, setPosZ] = useState(agent.roomPosition.z);
  const [previewBack, setPreviewBack] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadDetail = async () => {
    try {
      const detail = await fetchAgentDetail(agent.id);
      setMessages(detail.messages);
      setExecutions(detail.executions);
      setMemories(detail.memories);
    } catch {
      // ignore transient
    }
  };

  useEffect(() => {
    setEditInstructions(agent.systemInstructions);
    setEditAutonomy(agent.autonomyLevel);
    setEditAssetId(agent.characterAssetId);
    setEditTools(agent.toolPermissions);
    setEditDataPerms(agent.dataPermissions);
    setEditModelTier(agent.modelTier || 'default');
    setEditModelOverride(agent.modelOverride || '');
    setPosX(agent.roomPosition.x);
    setPosZ(agent.roomPosition.z);
    void loadDetail();
    void fetchGeminiModels(false)
      .then((m) => setAvailableModels(m.models))
      .catch(() => {});
  }, [agent.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, tab]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isSending) return;
    setInput('');

    // Check if it's a pure room behavior command first
    const behavior = parseRoomBehaviorCommand(text, agent.id);
    if (behavior) {
      onRoomBehaviorCommand(behavior);
      setMessages((prev) => [
        ...prev,
        {
          id: `local_${Date.now()}`,
          channelId: agent.id,
          role: 'user',
          agentId: agent.id,
          content: text,
          metadata: {},
          createdAt: new Date().toISOString(),
        },
        {
          id: `local_ack_${Date.now()}`,
          channelId: agent.id,
          role: 'system',
          agentId: agent.id,
          content: `Room command applied (${behavior.type.replace(/_/g, ' ')}).`,
          metadata: {},
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    setIsSending(true);
    try {
      const res = await sendAgentChat(agent.id, text);
      setMessages(res.messages);
      await loadDetail();
      await onAgentUpdated();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          channelId: agent.id,
          role: 'system',
          agentId: agent.id,
          content: err instanceof Error ? err.message : 'Chat failed.',
          metadata: { error: true },
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMem.trim()) return;
    await addMemoryItem(agent.id, {
      content: newMem.trim(),
      memoryType: newMemType,
      sharedWithAgents: newMemType === 'shared' ? ['*'] : [],
    });
    setNewMem('');
    await loadDetail();
  };

  const handleSaveConfig = async () => {
    await patchAgent(agent.id, {
      systemInstructions: editInstructions,
      autonomyLevel: editAutonomy,
      characterAssetId: editAssetId,
      toolPermissions: editTools,
      dataPermissions: editDataPerms,
      modelTier: editModelTier,
      modelOverride: editModelOverride.trim() || null,
      roomPosition: {
        ...agent.roomPosition,
        x: Number(posX) || agent.roomPosition.x,
        z: Number(posZ) || agent.roomPosition.z,
      },
    });
    await onAgentUpdated();
  };

  const targetSection: AppSectionView =
    agent.id === 'agent_tasks'
      ? 'tasks'
      : agent.id === 'agent_finance'
      ? 'finance'
      : agent.id === 'agent_research'
      ? 'knowledge'
      : agent.id === 'agent_news'
      ? 'news'
      : 'activity';

  return (
    <aside className="pointer-events-auto flex max-h-[calc(100vh-12.5rem)] w-96 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#11161d]/95 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setPreviewBack((v) => !v)}
            title="Click to toggle Front / Back canonical sprite preview"
            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950"
          >
            <img
              src={`/api/character-assets/${encodeURIComponent(agent.characterAssetId)}/image/${
                previewBack ? 'back' : 'front'
              }`}
              alt={agent.name}
              className="h-10 w-10 object-contain"
              style={{ imageRendering: 'pixelated' }}
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-semibold text-white">{agent.name}</h2>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-teal-300">
                {agent.operationalStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">{agent.role}</p>
            <p className="truncate text-[10px] text-slate-500">
              Visual: <span className="capitalize text-slate-300">{agent.visualState}</span> ·{' '}
              {agent.currentActivity}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X size={15} />
        </button>
      </div>

      {/* Quick room behavior bar */}
      <div className="flex items-center gap-1 border-b border-slate-800 bg-slate-900/50 px-3 py-1.5 text-[10px]">
        <button
          type="button"
          onClick={() => onRoomBehaviorCommand({ type: 'sit_at_desk', agentId: agent.id })}
          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          Go to Desk
        </button>
        <button
          type="button"
          onClick={() => onRoomBehaviorCommand({ type: 'go_read', agentId: agent.id })}
          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          Go Read
        </button>
        <button
          type="button"
          onClick={() => onRoomBehaviorCommand({ type: 'open_wardrobe', agentId: agent.id })}
          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          Wardrobe
        </button>
        <button
          type="button"
          onClick={() => onRoomBehaviorCommand({ type: 'come_here', agentId: agent.id })}
          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          Floor
        </button>
        <button
          type="button"
          onClick={async () => {
            await patchAgent(agent.id, {
              roomPosition: { ...agent.roomPosition, locked: !agent.roomPosition.locked },
            });
            await onAgentUpdated();
          }}
          title={agent.roomPosition.locked ? 'Unlock position' : 'Lock position'}
          className="ml-auto flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300 hover:bg-slate-700"
        >
          {agent.roomPosition.locked ? <Lock size={10} className="text-amber-400" /> : <LockOpen size={10} />}
          <span>{agent.roomPosition.locked ? 'Locked' : 'Free'}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-900/40 text-[11px]">
        {(
          [
            ['chat', 'Chat', ChatCircleDots],
            ['workspace', 'Work', Briefcase],
            ['memory', 'Memory', Brain],
            ['config', 'Config', Gear],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-1 border-b-2 py-2 font-medium transition ${
              tab === id
                ? 'border-teal-400 text-teal-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon size={13} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {tab === 'chat' && (
          <>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
              {messages.length === 0 && (
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-slate-400">
                  <p className="font-medium text-slate-200">Talk directly to {agent.name}</p>
                  <p className="mt-1 text-[11px]">{agent.description}</p>
                  <p className="mt-2 text-[10px] text-teal-400">
                    Tools enabled: {agent.toolPermissions.slice(0, 5).join(', ')}
                    {agent.toolPermissions.length > 5 ? ` +${agent.toolPermissions.length - 5}` : ''}
                  </p>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-3 py-2 ${
                    m.role === 'user'
                      ? 'ml-6 bg-teal-600/25 text-teal-50 border border-teal-500/30'
                      : m.role === 'system'
                      ? 'bg-slate-800/70 text-amber-200 border border-amber-500/30 text-[11px]'
                      : 'mr-4 bg-slate-900/90 text-slate-200 border border-slate-800'
                  }`}
                >
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
                    {m.content}
                  </pre>
                  {Array.isArray(m.metadata?.toolsUsed) && m.metadata.toolsUsed.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(m.metadata.toolsUsed as string[]).map((t, idx) => (
                        <span
                          key={idx}
                          className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-teal-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-1.5 border-t border-slate-800 bg-[#0d1118] p-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Ask ${agent.name}...`}
                disabled={isSending}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white hover:bg-teal-500 disabled:opacity-50"
              >
                <PaperPlaneRight size={14} weight="bold" />
              </button>
            </form>
          </>
        )}

        {tab === 'workspace' && (
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            <button
              type="button"
              onClick={() => onOpenSection(targetSection)}
              className="w-full rounded-lg bg-teal-600 py-2 font-semibold text-white transition hover:bg-teal-500"
            >
              Open Full {agent.role.split(' ')[0]} Workspace
            </button>

            <div>
              <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recent Executions ({executions.length})
              </h3>
              {executions.length === 0 ? (
                <p className="text-slate-500">No executions recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {executions.slice(0, 8).map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-200">{ex.request}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                            ex.executionStatus === 'error'
                              ? 'bg-rose-500/20 text-rose-300'
                              : ex.executionStatus === 'waiting_for_approval'
                              ? 'bg-orange-500/20 text-orange-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {ex.executionStatus}
                        </span>
                      </div>
                      {ex.toolsUsed.length > 0 && (
                        <p className="mt-1 font-mono text-[10px] text-teal-400">
                          Tools: {ex.toolsUsed.join(', ')}
                        </p>
                      )}
                      {ex.error && <p className="mt-1 text-[10px] text-rose-300">{ex.error}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'memory' && (
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            <form onSubmit={handleAddMemory} className="space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newMem}
                  onChange={(e) => setNewMem(e.target.value)}
                  placeholder="Add memory fact or preference..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-teal-600 px-2.5 py-1 font-semibold text-white"
                >
                  <Plus size={13} />
                </button>
              </div>
              <select
                value={newMemType}
                onChange={(e) => setNewMemType(e.target.value as AgentMemoryItem['memoryType'])}
                className="w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-300"
              >
                <option value="fact">Private Agent Fact</option>
                <option value="preference">User Preference</option>
                <option value="summary">Task/Research Summary</option>
                <option value="shared">Explicitly Shared Memory</option>
              </select>
            </form>

            <div className="space-y-1.5">
              {memories.length === 0 ? (
                <p className="text-slate-500">No stored memories for {agent.name} yet.</p>
              ) : (
                memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-teal-300">
                        {mem.memoryType}
                      </span>
                      <p className="mt-1 text-slate-200">{mem.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteMemoryItem(mem.id);
                        await loadDetail();
                      }}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'config' && (
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            {/* Gemini Model Configuration */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
              <div className="mb-1.5 font-medium text-teal-300">Gemini Model Configuration</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-slate-400">Task Tier</label>
                  <select
                    value={editModelTier}
                    onChange={(e) => setEditModelTier(e.target.value as GeminiModelTier)}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100"
                  >
                    <option value="default">Default (Balanced)</option>
                    <option value="fast">Fast (Efficient)</option>
                    <option value="reasoning">Reasoning (Complex)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-slate-400">Model Override</label>
                  {availableModels.length > 0 ? (
                    <select
                      value={editModelOverride}
                      onChange={(e) => setEditModelOverride(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100"
                    >
                      <option value="">Use Tier Default</option>
                      {availableModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={editModelOverride}
                      placeholder="Use Tier Default"
                      onChange={(e) => setEditModelOverride(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Character Asset Reassignment */}
            <div>
              <label className="mb-1 block font-medium text-slate-300">Character Sprite</label>
              <div className="grid grid-cols-4 gap-1.5">
                {assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setEditAssetId(asset.id)}
                    className={`rounded-md border p-1 ${
                      editAssetId === asset.id
                        ? 'border-teal-500 bg-teal-950/40'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <img
                      src={`/api/character-assets/${encodeURIComponent(asset.id)}/image/front`}
                      alt={asset.name}
                      className="mx-auto h-9 w-9 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Position X / Z + Reset */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10px] text-slate-400">Room X (ft)</label>
                <input
                  type="number"
                  step={0.2}
                  min={0.8}
                  max={17.2}
                  value={posX}
                  onChange={(e) => setPosX(Number(e.target.value))}
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-400">Room Z (ft)</label>
                <input
                  type="number"
                  step={0.2}
                  min={0.8}
                  max={11.2}
                  value={posZ}
                  onChange={(e) => setPosZ(Number(e.target.value))}
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                const anchor =
                  ROOM_ANCHORS.find((a) => a.id === agent.autonomySettings.workLocationAnchor) ||
                  ROOM_ANCHORS[0];
                setPosX(anchor.approachPoint[0]);
                setPosZ(anchor.approachPoint[2]);
                await patchAgent(agent.id, {
                  roomPosition: {
                    x: anchor.approachPoint[0],
                    y: 0,
                    z: anchor.approachPoint[2],
                    facingDeg: anchor.facingDeg,
                    locked: false,
                    preferredAnchor: anchor.id,
                  },
                });
                await onAgentUpdated();
              }}
              className="w-full rounded border border-slate-700 bg-slate-800 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              Reset Position to Workstation
            </button>

            <div>
              <label className="mb-1 block font-medium text-slate-300">Autonomy Level</label>
              <select
                value={editAutonomy}
                onChange={(e) => setEditAutonomy(Number(e.target.value) as AutonomyLevel)}
                className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
              >
                <option value={1}>Level 1 — Manual (Approve Changes)</option>
                <option value={2}>Level 2 — Supervised</option>
                <option value={3}>Level 3 — Automatic Within Scope</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-300">System Instructions</label>
              <textarea
                rows={3}
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Data Permissions ({editDataPerms.join(', ')})
              </label>
              <div className="flex flex-wrap gap-1">
                {(['tasks', 'finance', 'knowledge', 'news', 'room', 'memory_shared'] as DataNamespace[]).map(
                  (ns) => {
                    const active = editDataPerms.includes(ns);
                    return (
                      <button
                        key={ns}
                        type="button"
                        onClick={() =>
                          setEditDataPerms((p) =>
                            p.includes(ns) ? p.filter((x) => x !== ns) : [...p, ns]
                          )
                        }
                        className={`rounded px-2 py-0.5 text-[10px] border ${
                          active
                            ? 'border-teal-500/60 bg-teal-500/20 text-teal-200'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {ns}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Authorized Tools ({editTools.length})
              </label>
              <div className="max-h-28 space-y-1 overflow-y-auto rounded border border-slate-800 bg-slate-950/60 p-2">
                {toolsCatalog.map((t) => (
                  <label key={t.name} className="flex items-center gap-2 text-[10px]">
                    <input
                      type="checkbox"
                      checked={editTools.includes(t.name)}
                      onChange={() =>
                        setEditTools((prev) =>
                          prev.includes(t.name)
                            ? prev.filter((x) => x !== t.name)
                            : [...prev, t.name]
                        )
                      }
                      className="accent-teal-500"
                    />
                    <span className="font-mono text-slate-300">{t.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveConfig}
                className="flex-1 rounded-lg bg-teal-600 py-1.5 font-semibold text-white hover:bg-teal-500"
              >
                Save Config
              </button>
              <button
                type="button"
                onClick={async () => {
                  await patchAgent(agent.id, { isArchived: true });
                  await onAgentUpdated();
                  onClose();
                }}
                title="Archive agent"
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-slate-300 hover:bg-slate-800"
              >
                <Archive size={14} />
              </button>
              {!agent.isSystemDefault && (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAgentById(agent.id);
                    await onAgentUpdated();
                    onClose();
                  }}
                  title="Delete custom agent"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash size={14} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
