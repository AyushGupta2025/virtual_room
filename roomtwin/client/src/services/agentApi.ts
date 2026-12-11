import {
  AgentChatMessage,
  AgentExecution,
  AgentMemoryItem,
  AgentProfile,
  AgentTask,
  AIEngineSettings,
  AmbientActivityLog,
  CharacterAsset,
  FinanceDashboard,
  GeminiDiscoveredModel,
  GeminiUsageSummary,
  ImportedTransaction,
  KnowledgeDocument,
  NewsArticle,
  NewsPreferences,
  PendingApproval,
  ToolCatalogItem,
  ToolExecutionLog,
  VisualState,
} from '../types/agents';

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data;
}

// --- Character Assets ---
export const fetchCharacterAssets = () =>
  apiJson<{ assets: CharacterAsset[] }>('/api/character-assets').then((r) => r.assets);

export async function uploadCharacterAsset(input: {
  name: string;
  front: File;
  back?: File | null;
  heightFt?: number;
}): Promise<CharacterAsset> {
  const fd = new FormData();
  fd.append('name', input.name);
  fd.append('front', input.front);
  if (input.back) fd.append('back', input.back);
  if (input.heightFt) fd.append('heightFt', String(input.heightFt));
  const res = await apiJson<{ asset: CharacterAsset }>('/api/character-assets/upload', {
    method: 'POST',
    body: fd,
  });
  return res.asset;
}

export const fetchToolCatalog = () =>
  apiJson<{ tools: ToolCatalogItem[] }>('/api/tools/catalog').then((r) => r.tools);

// --- Agents ---
export const fetchAgents = (includeArchived = false) =>
  apiJson<{ agents: AgentProfile[] }>(`/api/agents?includeArchived=${includeArchived}`).then(
    (r) => r.agents
  );

export const fetchAgentDetail = (id: string) =>
  apiJson<{
    agent: AgentProfile;
    executions: AgentExecution[];
    memories: AgentMemoryItem[];
    toolExecutions: ToolExecutionLog[];
    messages: AgentChatMessage[];
  }>(`/api/agents/${id}`);

export const interpretCustomAgent = (description: string) =>
  apiJson<{
    proposal: {
      name: string;
      role: string;
      description: string;
      responsibilities: string[];
      toolPermissions: string[];
      dataPermissions: string[];
      autonomyLevel: 1 | 2 | 3;
      systemInstructions: string;
      workLocationAnchor: string;
      interpretedBy: string;
    };
  }>('/api/agents/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description }),
  }).then((r) => r.proposal);

export const createNewAgent = (payload: Record<string, unknown>) =>
  apiJson<{ agent: AgentProfile }>('/api/agents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then((r) => r.agent);

export const patchAgent = (id: string, patch: Partial<AgentProfile>) =>
  apiJson<{ agent: AgentProfile }>(`/api/agents/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).then((r) => r.agent);

export const deleteAgentById = (id: string) =>
  apiJson<{ deleted: boolean }>(`/api/agents/${id}`, { method: 'DELETE' });

export const sendAgentChat = (agentId: string, message: string) =>
  apiJson<{
    executionId: string;
    agent: AgentProfile;
    reply: string;
    toolsUsed: string[];
    approvalIds: string[];
    messages: AgentChatMessage[];
  }>(`/api/agents/${agentId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });

export const syncAgentAmbientState = (
  agentId: string,
  payload: {
    visualState: VisualState;
    currentActivity: string;
    location?: string;
    roomPosition?: AgentProfile['roomPosition'];
  }
) =>
  apiJson<{ agent: AgentProfile }>(`/api/agents/${agentId}/ambient`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

// --- Memories ---
export const addMemoryItem = (
  agentId: string,
  payload: { content: string; memoryType: AgentMemoryItem['memoryType']; sharedWithAgents?: string[] }
) =>
  apiJson<{ memory: AgentMemoryItem }>(`/api/agents/${agentId}/memories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then((r) => r.memory);

export const deleteMemoryItem = (memId: string) =>
  apiJson<{ deleted: boolean }>(`/api/memories/${memId}`, { method: 'DELETE' });

// --- Tasks ---
export const fetchTasks = () =>
  apiJson<{ tasks: AgentTask[] }>('/api/tasks').then((r) => r.tasks);

export const createTaskApi = (payload: Partial<AgentTask>) =>
  apiJson<{ task: AgentTask }>('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then((r) => r.task);

export const updateTaskApi = (id: string, patch: Partial<AgentTask>) =>
  apiJson<{ task: AgentTask }>(`/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).then((r) => r.task);

export const deleteTaskApi = (id: string) =>
  apiJson<{ deleted: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' });

export const fetchDailyPlan = () =>
  apiJson<{
    plan: {
      date: string;
      totalPending: number;
      overdueCount: number;
      completedToday: number;
      schedule: Array<{
        slot: string;
        taskId: string;
        title: string;
        priority: string;
        category: string;
        deadline: string | null;
        isOverdue: boolean;
      }>;
    };
  }>('/api/tasks/plan/daily').then((r) => r.plan);

// --- Finance ---
export const fetchFinanceDashboard = (month = 'all') =>
  apiJson<{ dashboard: FinanceDashboard }>(
    `/api/finance/dashboard?month=${encodeURIComponent(month)}`
  ).then((r) => r.dashboard);

export async function importBankStatementFile(
  file: File,
  accountReference?: string
): Promise<{
  sourceDocumentId: string;
  importedCount: number;
  duplicateCount: number;
  needsReviewCount: number;
}> {
  const fd = new FormData();
  fd.append('statement', file);
  if (accountReference) fd.append('accountReference', accountReference);
  return apiJson('/api/finance/import', { method: 'POST', body: fd });
}

export const updateTransactionCategoryApi = (txId: string, category: string) =>
  apiJson<{ transaction: ImportedTransaction }>(`/api/finance/transactions/${txId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category }),
  }).then((r) => r.transaction);

export const clearFinanceDataApi = () =>
  apiJson<{ deleted: number }>('/api/finance/transactions', { method: 'DELETE' });

// --- Knowledge Base ---
export const fetchKnowledgeDocuments = () =>
  apiJson<{ documents: KnowledgeDocument[] }>('/api/knowledge/documents').then((r) => r.documents);

export async function uploadKnowledgeFile(file: File, tags: string): Promise<KnowledgeDocument> {
  const fd = new FormData();
  fd.append('document', file);
  fd.append('tags', tags);
  const res = await apiJson<{ document: KnowledgeDocument }>('/api/knowledge/upload', {
    method: 'POST',
    body: fd,
  });
  return res.document;
}

export const saveKnowledgeNoteApi = (title: string, contentText: string, tags: string[]) =>
  apiJson<{ document: KnowledgeDocument }>('/api/knowledge/notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, contentText, tags }),
  }).then((r) => r.document);

export const searchKnowledgeApi = (query: string) =>
  apiJson<{
    query: string;
    totalMatches: number;
    results: Array<{
      documentId: string;
      documentName: string;
      documentType: string;
      chunkIndex: number;
      excerpt: string;
      score: number;
    }>;
  }>(`/api/knowledge/search?q=${encodeURIComponent(query)}`);

export const deleteKnowledgeDocumentApi = (id: string) =>
  apiJson<{ deleted: boolean }>(`/api/knowledge/documents/${id}`, { method: 'DELETE' });

// --- AI News ---
export const fetchNewsFeed = (options: { refresh?: boolean; q?: string; category?: string } = {}) => {
  const params = new URLSearchParams();
  if (options.refresh) params.set('refresh', 'true');
  if (options.q) params.set('q', options.q);
  if (options.category) params.set('category', options.category);
  return apiJson<{
    articles: NewsArticle[];
    briefings: Array<{
      id: string;
      briefingType: 'daily' | 'weekly';
      periodLabel: string;
      generatedAt: string;
      content: Record<string, unknown>;
    }>;
    preferences: NewsPreferences;
    sourcesSucceeded?: string[];
  }>(`/api/news?${params.toString()}`);
};

export const generateNewsBriefingApi = (type: 'daily' | 'weekly') =>
  apiJson<{
    briefing: Record<string, unknown>;
    briefings: Array<{
      id: string;
      briefingType: 'daily' | 'weekly';
      periodLabel: string;
      generatedAt: string;
      content: Record<string, unknown>;
    }>;
  }>('/api/news/briefing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type }),
  });

export const toggleSaveNewsApi = (articleId: string, saved: boolean) =>
  apiJson<{ article: NewsArticle }>(`/api/news/${articleId}/save`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saved }),
  }).then((r) => r.article);

export const updateNewsPrefsApi = (patch: Partial<NewsPreferences>) =>
  apiJson<{ preferences: NewsPreferences }>('/api/news/preferences', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).then((r) => r.preferences);

// --- Orchestrator & Activity ---
export const fetchOrchestratorMessages = () =>
  apiJson<{ messages: AgentChatMessage[] }>('/api/orchestrator/messages').then((r) => r.messages);

export const sendOrchestratorCommand = (command: string) =>
  apiJson<{
    orchestratorRunId: string;
    participatingAgents: Array<{ id: string; name: string; role: string }>;
    steps: Array<{
      agentId: string;
      agentName: string;
      role: string;
      subRequest: string;
      reply: string;
      toolsUsed: string[];
      approvalIds: string[];
    }>;
    unifiedResponse: string;
    pendingApprovalIds: string[];
    messages: AgentChatMessage[];
  }>('/api/orchestrator/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command }),
  });

export const fetchActivitySnapshot = () =>
  apiJson<{
    executions: AgentExecution[];
    toolExecutions: ToolExecutionLog[];
    ambientActivities: AmbientActivityLog[];
    pendingApprovals: PendingApproval[];
  }>('/api/activity');

export const resolveApprovalApi = (id: string, approve: boolean) =>
  apiJson<{ approval: PendingApproval }>(`/api/approvals/${id}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approve }),
  });

// --- Gemini-First AI Engine ---
export const fetchGeminiModels = (refresh = false) =>
  apiJson<{
    configured: boolean;
    models: GeminiDiscoveredModel[];
    source: string;
    error?: string;
    resolved: { default: string | null; fast: string | null; reasoning: string | null };
  }>(`/api/ai/models${refresh ? '?refresh=true' : ''}`);

export const fetchGeminiUsage = () => apiJson<GeminiUsageSummary>('/api/ai/usage');

export const updateGeminiSettings = (patch: Partial<AIEngineSettings>) =>
  apiJson<{ settings: AIEngineSettings }>('/api/ai/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });

export const resumeGeminiQuotaApi = (runQueued = false) =>
  apiJson<{ settings: AIEngineSettings; queuedCount: number }>('/api/ai/quota/resume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runQueued }),
  });

export const runQueuedGeminiTaskApi = (id: string) =>
  apiJson<{ result: unknown }>(`/api/ai/queue/${id}/run`, { method: 'POST' });

export const cancelQueuedGeminiTaskApi = (id: string) =>
  apiJson<{ cancelled: boolean }>(`/api/ai/queue/${id}`, { method: 'DELETE' });
