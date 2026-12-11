import { useState } from 'react';
import { MagicWand, Plus, UploadSimple, X } from '@phosphor-icons/react';
import {
  AutonomyLevel,
  CharacterAsset,
  DataNamespace,
  ToolCatalogItem,
} from '../../types/agents';
import {
  createNewAgent,
  interpretCustomAgent,
  uploadCharacterAsset,
} from '../../services/agentApi';
import { ROOM_ANCHORS } from '../../engine/characterNavigation';

interface AddAgentModalProps {
  isOpen: boolean;
  assets: CharacterAsset[];
  toolsCatalog: ToolCatalogItem[];
  onClose: () => void;
  onAgentCreated: () => Promise<void>;
  onAssetUploaded: () => Promise<void>;
}

const NAMESPACES: Array<{ id: DataNamespace; label: string }> = [
  { id: 'room', label: 'Room & Navigation' },
  { id: 'memory_shared', label: 'Shared Memory' },
  { id: 'tasks', label: 'Tasks & Plans' },
  { id: 'knowledge', label: 'Knowledge Base' },
  { id: 'news', label: 'AI News' },
  { id: 'finance', label: 'Finance (Sensitive Read-Only)' },
];

export function AddAgentModal({
  isOpen,
  assets,
  toolsCatalog,
  onClose,
  onAgentCreated,
  onAssetUploaded,
}: AddAgentModalProps) {
  const [nlPrompt, setNlPrompt] = useState('');
  const [isInterpreting, setIsInterpreting] = useState(false);

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [description, setDescription] = useState('');
  const [systemInstructions, setSystemInstructions] = useState('');
  const [characterAssetId, setCharacterAssetId] = useState(assets[0]?.id || 'char_tactical');
  const [autonomyLevel, setAutonomyLevel] = useState<AutonomyLevel>(2);
  const [selectedTools, setSelectedTools] = useState<string[]>(['save_memory', 'read_memory']);
  const [selectedNamespaces, setSelectedNamespaces] = useState<DataNamespace[]>([
    'room',
    'memory_shared',
  ]);
  const [workAnchor, setWorkAnchor] = useState('desk_workstation_2');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Optional custom sprite upload inside modal
  const [showSpriteUpload, setShowSpriteUpload] = useState(false);
  const [spriteName, setSpriteName] = useState('');
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);

  if (!isOpen) return null;

  const handleInterpret = async () => {
    if (!nlPrompt.trim()) return;
    setIsInterpreting(true);
    setError(null);
    try {
      const proposal = await interpretCustomAgent(nlPrompt);
      setName(proposal.name);
      setRole(proposal.role);
      setDescription(proposal.description);
      setSystemInstructions(proposal.systemInstructions);
      setAutonomyLevel(proposal.autonomyLevel);
      setSelectedTools(proposal.toolPermissions);
      setSelectedNamespaces(proposal.dataPermissions as DataNamespace[]);
      setWorkAnchor(proposal.workLocationAnchor || 'desk_workstation_2');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to interpret agent description.');
    } finally {
      setIsInterpreting(false);
    }
  };

  const handleUploadSprite = async () => {
    if (!frontFile) return;
    setError(null);
    try {
      const uploaded = await uploadCharacterAsset({
        name: spriteName.trim() || frontFile.name.replace(/\.[^.]+$/, ''),
        front: frontFile,
        back: backFile,
      });
      await onAssetUploaded();
      setCharacterAssetId(uploaded.id);
      setShowSpriteUpload(false);
      setSpriteName('');
      setFrontFile(null);
      setBackFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Character upload failed.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !role.trim()) {
      setError('Agent name and role are required.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const anchor = ROOM_ANCHORS.find((a) => a.id === workAnchor) || ROOM_ANCHORS[1];
      await createNewAgent({
        name: name.trim(),
        role: role.trim(),
        description: description.trim() || role.trim(),
        characterAssetId,
        systemInstructions:
          systemInstructions.trim() || `You are ${name.trim()}, ${role.trim()} in RoomTwin.`,
        responsibilities: [description.trim() || role.trim()],
        toolPermissions: selectedTools,
        dataPermissions: selectedNamespaces,
        autonomyLevel,
        autonomySettings: {
          ambientEnabled: true,
          preferredActivities: ['walking', 'reading', 'typing', 'relaxing'],
          workLocationAnchor: anchor.id,
        },
        roomPosition: {
          x: anchor.approachPoint[0],
          y: 0,
          z: anchor.approachPoint[2],
          facingDeg: anchor.facingDeg,
          locked: false,
          preferredAnchor: anchor.id,
        },
      });
      await onAgentCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create agent.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleTool = (toolName: string) => {
    setSelectedTools((prev) =>
      prev.includes(toolName) ? prev.filter((t) => t !== toolName) : [...prev, toolName]
    );
  };

  const toggleNamespace = (ns: DataNamespace) => {
    setSelectedNamespaces((prev) =>
      prev.includes(ns) ? prev.filter((n) => n !== ns) : [...prev, ns]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Create New RoomTwin Agent</h2>
            <p className="text-[11px] text-slate-400">
              Describe an agent in natural language or configure role, tools, permissions, and sprite directly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Natural Language Generator */}
          <div className="rounded-xl border border-teal-500/30 bg-teal-950/20 p-3">
            <label className="mb-1.5 flex items-center gap-1.5 font-semibold text-teal-300">
              <MagicWand size={14} />
              <span>Natural Language Agent Builder</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                placeholder='e.g. "I want an agent that manages my GitHub projects, identifies bugs and plans next steps"'
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleInterpret}
                disabled={isInterpreting || !nlPrompt.trim()}
                className="rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white transition hover:bg-teal-500 disabled:opacity-50"
              >
                {isInterpreting ? 'Drafting...' : 'Draft Config'}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-rose-200">
              {error}
            </div>
          )}

          {/* Basic identity */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-300">Agent Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Codex"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Role</label>
              <input
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Project & Research Assistant"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this agent own?"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">System Instructions</label>
            <textarea
              rows={3}
              value={systemInstructions}
              onChange={(e) => setSystemInstructions(e.target.value)}
              placeholder="Instructions, constraints, and behavior..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 focus:border-teal-500 focus:outline-none"
            />
          </div>

          {/* Character Asset Picker */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="font-medium text-slate-300">Character Asset (8-Bit Sprite)</label>
              <button
                type="button"
                onClick={() => setShowSpriteUpload((v) => !v)}
                className="flex items-center gap-1 text-[11px] font-medium text-teal-400 hover:text-teal-300"
              >
                <UploadSimple size={12} />
                <span>{showSpriteUpload ? 'Cancel Upload' : 'Upload New Character PNGs'}</span>
              </button>
            </div>

            {showSpriteUpload && (
              <div className="mb-3 space-y-2 rounded-lg border border-slate-700 bg-slate-900/70 p-3">
                <input
                  type="text"
                  value={spriteName}
                  onChange={(e) => setSpriteName(e.target.value)}
                  placeholder="Character asset name"
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="mb-1 block text-[10px] text-slate-400">Front Sprite (PNG)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                      className="w-full text-[11px] text-slate-300"
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[10px] text-slate-400">Back Sprite (Optional)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setBackFile(e.target.files?.[0] || null)}
                      className="w-full text-[11px] text-slate-300"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUploadSprite}
                  disabled={!frontFile}
                  className="rounded bg-teal-600 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                >
                  Save Character Asset
                </button>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2">
              {assets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setCharacterAssetId(asset.id)}
                  className={`flex flex-col items-center rounded-lg border p-2 transition ${
                    characterAssetId === asset.id
                      ? 'border-teal-500 bg-teal-950/40'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                  }`}
                >
                  <img
                    src={`/api/character-assets/${encodeURIComponent(asset.id)}/image/front`}
                    alt={asset.name}
                    className="h-12 w-12 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="mt-1 line-clamp-1 text-[10px] text-slate-300">{asset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Autonomy + Anchor */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-300">Autonomy Level</label>
              <select
                value={autonomyLevel}
                onChange={(e) => setAutonomyLevel(Number(e.target.value) as AutonomyLevel)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
              >
                <option value={1}>Level 1 — Manual (Approve Actions)</option>
                <option value={2}>Level 2 — Supervised (Recommended)</option>
                <option value={3}>Level 3 — Automatic Within Scope</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Workstation Anchor</label>
              <select
                value={workAnchor}
                onChange={(e) => setWorkAnchor(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
              >
                {ROOM_ANCHORS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Data Permissions */}
          <div>
            <label className="mb-1.5 block font-medium text-slate-300">
              Data Access Permissions (Least Privilege)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {NAMESPACES.map((ns) => {
                const active = selectedNamespaces.includes(ns.id);
                return (
                  <button
                    key={ns.id}
                    type="button"
                    onClick={() => toggleNamespace(ns.id)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-teal-500/60 bg-teal-500/15 text-teal-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ns.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tool Permissions */}
          <div>
            <label className="mb-1.5 block font-medium text-slate-300">
              Authorized Tools ({selectedTools.length} selected)
            </label>
            <div className="grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60 p-2">
              {toolsCatalog.map((tool) => {
                const checked = selectedTools.includes(tool.name);
                return (
                  <label
                    key={tool.name}
                    className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-slate-900"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTool(tool.name)}
                      className="accent-teal-500"
                    />
                    <span className="truncate font-mono text-[10px] text-slate-200">
                      {tool.name}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
            >
              <Plus size={14} weight="bold" />
              <span>{isSubmitting ? 'Creating...' : 'Create Agent'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
