import { useEffect, useState } from 'react';
import {
  ArrowSquareOut,
  BookmarkSimple,
  Books,
  MagnifyingGlass,
  Newspaper,
  Pause,
  Play,
  Plus,
  Pulse,
  Robot,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import {
  AgentExecution,
  AgentProfile,
  AmbientActivityLog,
  CharacterAsset,
  KnowledgeDocument,
  NewsArticle,
  NewsPreferences,
  PendingApproval,
  ToolExecutionLog,
} from '../../types/agents';
import {
  deleteKnowledgeDocumentApi,
  fetchActivitySnapshot,
  fetchKnowledgeDocuments,
  fetchNewsFeed,
  generateNewsBriefingApi,
  patchAgent,
  resolveApprovalApi,
  saveKnowledgeNoteApi,
  searchKnowledgeApi,
  toggleSaveNewsApi,
  updateNewsPrefsApi,
  uploadCharacterAsset,
  uploadKnowledgeFile,
} from '../../services/agentApi';

export function KnowledgeWorkspaceModal({ onClose }: { onClose: () => void }) {
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<
    Array<{ documentName: string; chunkIndex: number; excerpt: string }>
  >([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [tags, setTags] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const load = async () => {
    setDocs(await fetchKnowledgeDocuments());
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      await uploadKnowledgeFile(file, tags);
      await load();
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setMatches([]);
      return;
    }
    const res = await searchKnowledgeApi(query);
    setMatches(res.results);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    await saveKnowledgeNoteApi(
      noteTitle.trim(),
      noteContent.trim(),
      tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    );
    setNoteTitle('');
    setNoteContent('');
    await load();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Books size={18} className="text-teal-400" />
            <h2 className="text-sm font-semibold text-white">
              Research & Knowledge Base Workspace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Search + Upload bar */}
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearch} className="flex flex-1 gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search stored notes & PDFs (e.g. LangChain, RAG)..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-100"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                <MagnifyingGlass size={13} />
                <span>Search</span>
              </button>
            </form>

            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500">
              <UploadSimple size={13} weight="bold" />
              <span>{isUploading ? 'Indexing...' : 'Upload PDF / Text'}</span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.csv,.json"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Search results with source citations */}
          {matches.length > 0 && (
            <div className="space-y-2 rounded-xl border border-teal-500/30 bg-teal-950/20 p-3">
              <h3 className="font-semibold text-teal-300">
                Retrieved Passages ({matches.length})
              </h3>
              {matches.map((m, idx) => (
                <div key={idx} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <span className="font-mono text-[10px] text-teal-400">
                    Source: {m.documentName} · Chunk #{m.chunkIndex}
                  </span>
                  <p className="mt-1 text-slate-200">{m.excerpt}</p>
                </div>
              ))}
            </div>
          )}

          {/* Quick Note Saver + Document List */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <form
              onSubmit={handleSaveNote}
              className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5"
            >
              <h3 className="font-semibold text-slate-200">Save Research Note</h3>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Tags (comma-separated, e.g. langchain, rag)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
              <textarea
                rows={5}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Paste research notes or study summary..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500"
              >
                Save & Index Note
              </button>
            </form>

            <div className="space-y-2">
              <h3 className="font-semibold text-slate-200">Stored Documents ({docs.length})</h3>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {docs.length === 0 ? (
                  <p className="text-slate-500">No documents uploaded yet.</p>
                ) : (
                  docs.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-100">{d.name}</p>
                        <p className="text-[10px] text-teal-400">
                          {d.documentType.toUpperCase()} · {d.uploadedAt.slice(0, 10)}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{d.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteKnowledgeDocumentApi(d.id);
                          await load();
                        }}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NewsWorkspaceModal({ onClose }: { onClose: () => void }) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [briefings, setBriefings] = useState<
    Array<{
      id: string;
      briefingType: 'daily' | 'weekly';
      periodLabel: string;
      generatedAt: string;
      content: Record<string, unknown>;
    }>
  >([]);
  const [prefs, setPrefs] = useState<NewsPreferences | null>(null);
  const [category, setCategory] = useState('all');
  const [searchQ, setSearchQ] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const load = async (refresh = false) => {
    setIsLoading(true);
    try {
      const res = await fetchNewsFeed({
        refresh,
        q: searchQ || undefined,
        category: category === 'saved' ? 'all' : category,
      });
      setArticles(category === 'saved' ? res.articles.filter((a) => a.isSaved) : res.articles);
      setBriefings(res.briefings);
      setPrefs(res.preferences);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, [category]);

  const latestBriefing = briefings[0];
  const topHeadlines = (latestBriefing?.content?.topHeadlines || []) as NewsArticle[];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Newspaper size={18} className="text-teal-400" />
            <h2 className="text-sm font-semibold text-white">
              AI News & Market Intelligence Workspace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Controls & Scheduler bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Filter or live-search (OpenAI, DeepMind, RAG)..."
                className="w-64 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
              />
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={isLoading}
                className="rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
              >
                {isLoading ? 'Fetching Live Sources...' : 'Fetch Live AI News'}
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={async () => {
                  setIsLoading(true);
                  try {
                    const res = await generateNewsBriefingApi('daily');
                    setBriefings(res.briefings);
                    await load(false);
                  } finally {
                    setIsLoading(false);
                  }
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                Daily Briefing
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={async () => {
                  setIsLoading(true);
                  try {
                    const res = await generateNewsBriefingApi('weekly');
                    setBriefings(res.briefings);
                    await load(false);
                  } finally {
                    setIsLoading(false);
                  }
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                Weekly Report
              </button>
            </div>

            {prefs && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-400">Daily @</span>
                <input
                  type="time"
                  value={prefs.briefingTime}
                  onChange={async (e) => {
                    setPrefs(await updateNewsPrefsApi({ briefingTime: e.target.value }));
                  }}
                  className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-200"
                />
                <button
                  type="button"
                  onClick={async () => {
                    setPrefs(await updateNewsPrefsApi({ schedulerPaused: !prefs.schedulerPaused }));
                  }}
                  className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200"
                >
                  {prefs.schedulerPaused ? <Play size={11} /> : <Pause size={11} />}
                  <span>{prefs.schedulerPaused ? 'Paused' : 'Scheduled'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Latest Structured Briefing */}
          {latestBriefing && topHeadlines.length > 0 && (
            <div className="rounded-xl border border-teal-500/30 bg-teal-950/15 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold text-teal-300">
                  Latest {latestBriefing.briefingType === 'weekly' ? 'Weekly Report' : 'Daily Briefing'} (
                  {latestBriefing.periodLabel})
                </h3>
                <span className="text-[10px] text-slate-400">
                  Generated {latestBriefing.generatedAt.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {topHeadlines.map((a, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={a.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-slate-100 hover:text-teal-300"
                      >
                        {idx + 1}. {a.title}
                      </a>
                      <ArrowSquareOut size={13} className="shrink-0 text-slate-400" />
                    </div>
                    <p className="mt-1 text-[10px] text-teal-400">
                      {a.publisher} · {a.publicationDate} · {a.verificationStatus}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-300">
                      <strong className="text-slate-100">What happened:</strong> {a.whatHappened}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      <strong className="text-slate-200">Why it matters:</strong> {a.whyItMatters}
                    </p>
                    <p className="mt-0.5 text-[11px] text-sky-300">
                      <strong>Learn:</strong> {a.whatToLearn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Category filter pills */}
          <div className="flex flex-wrap gap-1.5">
            {[
              'all',
              'companies',
              'models',
              'agents',
              'research',
              'open_source',
              'infrastructure',
              'startups',
              'regulations',
              'saved',
            ].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] capitalize ${
                  category === cat
                    ? 'bg-teal-600 font-semibold text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                {cat.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Verified Live Articles List */}
          <div className="space-y-2">
            {articles.length === 0 ? (
              <p className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-slate-400">
                No articles cached yet for this filter. Click &ldquo;Fetch Live AI News&rdquo; to
                query official AI blogs, Hugging Face Daily Papers, and Hacker News in real time.
              </p>
            ) : (
              articles.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px]">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 uppercase text-teal-300">
                        {a.category}
                      </span>
                      <span className="text-slate-400">
                        {a.publisher} · {a.publicationDate}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 ${
                          a.verificationStatus === 'verified_official'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : a.verificationStatus === 'verified_reputable'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {a.verificationStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <a
                      href={a.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 font-semibold text-slate-100 hover:text-teal-300"
                    >
                      <span>{a.title}</span>
                      <ArrowSquareOut size={12} />
                    </a>
                    <p className="mt-1 text-[11px] text-slate-400">{a.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleSaveNewsApi(a.id, !a.isSaved);
                      await load(false);
                    }}
                    className={`rounded-md p-1.5 ${
                      a.isSaved ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    <BookmarkSimple size={16} weight={a.isSaved ? 'fill' : 'regular'} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AgentsDirectoryModal({
  agents,
  assets,
  onClose,
  onRefresh,
  onOpenAddAgent,
}: {
  agents: AgentProfile[];
  assets: CharacterAsset[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenAddAgent: () => void;
}) {
  const [spriteName, setSpriteName] = useState('');
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);

  const handleUploadAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontFile) return;
    await uploadCharacterAsset({
      name: spriteName.trim() || frontFile.name.replace(/\.[^.]+$/, ''),
      front: frontFile,
      back: backFile,
    });
    setSpriteName('');
    setFrontFile(null);
    setBackFile(null);
    await onRefresh();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Robot size={18} className="text-teal-400" />
            <h2 className="text-sm font-semibold text-white">All Agents & Character Assets</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAddAgent();
              }}
              className="flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1 text-xs font-semibold text-white"
            >
              <Plus size={13} />
              <span>Add New Agent</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          <div>
            <h3 className="mb-2 font-semibold text-slate-200">
              Configured Agents ({agents.length})
            </h3>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {agents.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={`/api/character-assets/${encodeURIComponent(a.characterAssetId)}/image/front`}
                      alt={a.name}
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-700 bg-slate-950 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-white">{a.name}</p>
                      <p className="text-[11px] text-teal-300">{a.role}</p>
                      <p className="text-[10px] text-slate-400">
                        Autonomy L{a.autonomyLevel} · {a.toolPermissions.length} tools ·{' '}
                        {a.isArchived ? 'Archived' : a.operationalStatus}
                      </p>
                    </div>
                  </div>
                  {a.isArchived ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await patchAgent(a.id, { isArchived: false, operationalStatus: 'idle' });
                        await onRefresh();
                      }}
                      className="rounded bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Restore
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await patchAgent(a.id, {
                          operationalStatus: a.operationalStatus === 'paused' ? 'idle' : 'paused',
                        });
                        await onRefresh();
                      }}
                      className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      {a.operationalStatus === 'paused' ? 'Resume' : 'Pause'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-semibold text-slate-200">
              Supplied & Uploaded Character Assets ({assets.length})
            </h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5 text-center"
                >
                  <div className="flex justify-center gap-2">
                    <img
                      src={`/api/character-assets/${encodeURIComponent(asset.id)}/image/front`}
                      alt={`${asset.name} front`}
                      className="h-16 w-14 object-contain"
                      style={{ imageRendering: 'pixelated' }}
                    />
                    {asset.backFilePath && (
                      <img
                        src={`/api/character-assets/${encodeURIComponent(asset.id)}/image/back`}
                        alt={`${asset.name} back`}
                        className="h-16 w-14 object-contain"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    )}
                  </div>
                  <p className="mt-1.5 truncate font-medium text-slate-200">{asset.name}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleUploadAsset}
              className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
            >
              <input
                type="text"
                value={spriteName}
                onChange={(e) => setSpriteName(e.target.value)}
                placeholder="New character asset name"
                className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-100"
              />
              <label className="text-[11px] text-slate-300">
                Front:
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                  className="ml-1 text-[11px]"
                />
              </label>
              <label className="text-[11px] text-slate-300">
                Back:
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBackFile(e.target.files?.[0] || null)}
                  className="ml-1 text-[11px]"
                />
              </label>
              <button
                type="submit"
                disabled={!frontFile}
                className="rounded-lg bg-teal-600 px-3 py-1 font-semibold text-white disabled:opacity-50"
              >
                Add Sprite Asset
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ActivityHistoryModal({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<{
    executions: AgentExecution[];
    toolExecutions: ToolExecutionLog[];
    ambientActivities: AmbientActivityLog[];
    pendingApprovals: PendingApproval[];
  } | null>(null);

  const load = async () => {
    setData(await fetchActivitySnapshot());
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#11161d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Pulse size={18} className="text-teal-400" />
            <h2 className="text-sm font-semibold text-white">
              Execution History, Tool Audit & Ambient Log
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2 text-xs">
          {/* Executions & Approvals */}
          <div className="space-y-3">
            {data && data.pendingApprovals.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-orange-500/40 bg-orange-950/20 p-3">
                <h3 className="font-semibold text-orange-300">Pending Approvals</h3>
                {data.pendingApprovals.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-slate-200">
                      {a.toolName}: {a.reason}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveApprovalApi(a.id, true);
                          await load();
                        }}
                        className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveApprovalApi(a.id, false);
                          await load();
                        }}
                        className="rounded bg-rose-600 px-2 py-0.5 text-[10px] text-white"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <h3 className="font-semibold text-slate-200">
              Agent Executions ({data?.executions.length || 0})
            </h3>
            <div className="space-y-2">
              {(data?.executions || []).map((ex) => (
                <div key={ex.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-slate-100">{ex.request}</span>
                    <span className="shrink-0 font-mono text-[10px] text-teal-400">
                      {ex.executionStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Agent: {ex.agentId}
                    {ex.collaboratingAgentIds.length > 0
                      ? ` · Collaborated: ${ex.collaboratingAgentIds.join(', ')}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Tool Audit & Ambient Log */}
          <div className="space-y-3">
            <h3 className="font-semibold text-slate-200">
              Tool Permission Audit Log ({data?.toolExecutions.length || 0})
            </h3>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {(data?.toolExecutions || []).map((t) => (
                <div key={t.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-2">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-teal-300">
                      {t.agentId} → {t.toolName}
                    </span>
                    <span
                      className={
                        t.status === 'blocked' || t.status === 'error'
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }
                    >
                      {t.permissionCheck} / {t.status}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-slate-400">{t.resultSummary}</p>
                </div>
              ))}
            </div>

            <h3 className="font-semibold text-slate-200">
              Recent Ambient Activities ({data?.ambientActivities.length || 0})
            </h3>
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {(data?.ambientActivities || []).map((a) => (
                <div
                  key={a.id}
                  className="flex justify-between rounded border border-slate-800/80 bg-slate-900/50 px-2.5 py-1 text-[11px]"
                >
                  <span className="text-slate-200">
                    {a.agentId}: {a.activityType} @ {a.location}
                  </span>
                  <span className="text-slate-500">{a.startTime.slice(11, 19)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
