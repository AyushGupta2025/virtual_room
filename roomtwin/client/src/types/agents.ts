export type OperationalStatus =
  | 'idle'
  | 'thinking'
  | 'working'
  | 'waiting_for_approval'
  | 'waiting_for_input'
  | 'completed'
  | 'paused'
  | 'error';

export type VisualState =
  | 'walking'
  | 'sitting'
  | 'sleeping'
  | 'reading'
  | 'typing'
  | 'exercising'
  | 'stretching'
  | 'inspecting'
  | 'interacting'
  | 'relaxing';

export type AutonomyLevel = 1 | 2 | 3;

export type DataNamespace =
  | 'tasks'
  | 'finance'
  | 'knowledge'
  | 'news'
  | 'room'
  | 'memory_shared';

export interface RoomPositionConfig {
  x: number;
  y: number;
  z: number;
  facingDeg: number;
  locked: boolean;
  preferredAnchor?: string;
}

export interface AgentAutonomySettings {
  ambientEnabled: boolean;
  preferredActivities: VisualState[];
  workLocationAnchor: string;
}

export interface CharacterAsset {
  id: string;
  name: string;
  assetType: 'sprite_2d_pair' | 'model_3d';
  frontFilePath: string;
  backFilePath: string | null;
  associatedAgentId: string | null;
  animationConfig: {
    heightFt: number;
    bobAmplitude: number;
    walkSpeed: number;
    supportedStates: VisualState[];
  };
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type GeminiModelTier = 'default' | 'fast' | 'reasoning';

export interface GeminiDiscoveredModel {
  id: string;
  name: string;
  displayName: string;
  description: string;
  inputTokenLimit: number;
  outputTokenLimit: number;
  supportedGenerationMethods: string[];
  recommendedTier: GeminiModelTier;
}

export interface AIEngineSettings {
  defaultModel: string;
  fastModel: string;
  reasoningModel: string;
  accessMode: 'ai_studio_free' | 'paid_approved';
  quotaPaused: boolean;
  quotaPauseReason: string | null;
  quotaPausedAt: string | null;
  dailyRequestLimit: number;
  dailyTokenLimit: number;
  updatedAt: string;
}

export interface GeminiUsageSummary {
  configured: boolean;
  settings: AIEngineSettings;
  totals: {
    totalRequests: number;
    successRequests: number;
    limitEvents: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  today: {
    requests: number;
    tokens: number;
  };
  byModel: Array<{
    model: string;
    requests: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  }>;
  recentLogs: Array<{
    id: string;
    agentId: string | null;
    executionId: string | null;
    taskType: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    status: string;
    errorCode: number | null;
    errorMessage: string | null;
    latencyMs: number;
    createdAt: string;
  }>;
  queuedTasks: Array<{
    id: string;
    agentId: string | null;
    requestText: string;
    taskType: string;
    status: string;
    error: string | null;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  billingNote: string;
}

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  description: string;
  characterAssetId: string;
  systemInstructions: string;
  responsibilities: string[];
  toolPermissions: string[];
  dataPermissions: DataNamespace[];
  autonomyLevel: AutonomyLevel;
  autonomySettings: AgentAutonomySettings;
  modelTier?: GeminiModelTier;
  modelOverride?: string | null;
  operationalStatus: OperationalStatus;
  visualState: VisualState;
  currentActivity: string;
  currentTask: string | null;
  roomPosition: RoomPositionConfig;
  isArchived: boolean;
  isSystemDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentTask {
  id: string;
  agentId: string;
  title: string;
  description: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  deadline: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentExecution {
  id: string;
  agentId: string;
  orchestratorRunId: string | null;
  collaboratingAgentIds: string[];
  request: string;
  executionStatus: 'running' | 'waiting_for_approval' | 'completed' | 'error';
  startTime: string;
  endTime: string | null;
  result: string | null;
  error: string | null;
  toolsUsed: string[];
}

export interface AgentMemoryItem {
  id: string;
  agentId: string;
  memoryType: 'fact' | 'preference' | 'summary' | 'shared';
  content: string;
  sharedWithAgents: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ToolExecutionLog {
  id: string;
  agentId: string;
  toolName: string;
  argumentsSummary: string;
  permissionCheck: 'allowed' | 'denied' | 'approval_required' | 'approved';
  status: 'success' | 'error' | 'blocked' | 'pending_approval';
  resultSummary: string;
  timestamp: string;
}

export interface PendingApproval {
  id: string;
  agentId: string;
  executionId: string | null;
  toolName: string;
  reason: string;
  payloadJson: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt: string | null;
}

export interface AmbientActivityLog {
  id: string;
  agentId: string;
  activityType: VisualState;
  location: string;
  startTime: string;
  endTime: string | null;
  activityStatus: 'active' | 'completed' | 'interrupted';
}

export interface NewsArticle {
  id: string;
  title: string;
  publisher: string;
  sourceUrl: string;
  publicationDate: string;
  eventDate: string | null;
  category:
    | 'companies'
    | 'models'
    | 'agents'
    | 'research'
    | 'open_source'
    | 'infrastructure'
    | 'startups'
    | 'regulations';
  summary: string;
  whatHappened: string;
  whyItMatters: string;
  whatToLearn: string;
  verificationStatus: 'verified_official' | 'verified_reputable' | 'unverified_community';
  isSaved: boolean;
  retrievedAt: string;
}

export interface NewsPreferences {
  briefingTime: string;
  watchlistCompanies: string[];
  topics: string[];
  schedulerPaused: boolean;
  lastDailyRun: string | null;
  lastWeeklyRun: string | null;
}

export interface ImportedTransaction {
  id: string;
  accountReference: string;
  transactionDate: string;
  description: string;
  debit: number;
  credit: number;
  currency: string;
  category: string;
  needsReview: boolean;
  isDuplicate: boolean;
  balance: number | null;
  sourceDocumentId: string;
  createdAt: string;
}

export interface FinanceDashboard {
  currency: string;
  monthFilter: string;
  transactionCount: number;
  totalIncome: number;
  totalExpenditure: number;
  netCashFlow: number;
  largestCategories: Array<{
    category: string;
    total: number;
    count: number;
    percentage: number;
    transactionIds: string[];
  }>;
  monthlyTrends: Array<{
    month: string;
    income: number;
    expenditure: number;
    net: number;
  }>;
  recurringTransactions: Array<{
    count: number;
    totalDebit: number;
    totalCredit: number;
    sampleDescription: string;
  }>;
  needsReviewCount: number;
  duplicateCount: number;
  transactions: ImportedTransaction[];
}

export interface KnowledgeDocument {
  id: string;
  name: string;
  fileReference: string;
  documentType: string;
  contentText: string;
  summary: string;
  tags: string[];
  uploadedAt: string;
  processingStatus: 'ready' | 'error';
}

export interface AgentChatMessage {
  id: string;
  channelId: string;
  role: 'user' | 'assistant' | 'system';
  agentId: string | null;
  content: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ToolCatalogItem {
  name: string;
  description: string;
  namespace: DataNamespace;
  isStateChanging: boolean;
  isConsequential: boolean;
}

export type AppSectionView =
  | 'room'
  | 'agents'
  | 'tasks'
  | 'finance'
  | 'knowledge'
  | 'news'
  | 'activity';
