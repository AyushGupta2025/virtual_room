import crypto from 'node:crypto';
import { GeminiAccessMode, ServerConfig } from '../config/env.js';
import { getDb } from '../db/database.js';
import { GeminiModelTier } from '../types/agents.js';
import { ToolDefinition } from './permissionService.js';
import { LLMMessage, LLMResponse } from '../providers/llmChatProvider.js';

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
  accessMode: GeminiAccessMode;
  quotaPaused: boolean;
  quotaPauseReason: string | null;
  quotaPausedAt: string | null;
  dailyRequestLimit: number;
  dailyTokenLimit: number;
  updatedAt: string;
}

export interface GeminiUsageLogItem {
  id: string;
  agentId: string | null;
  executionId: string | null;
  taskType: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  status: 'success' | 'rate_limited' | 'quota_exceeded' | 'error' | 'blocked_by_quota';
  errorCode: number | null;
  errorMessage: string | null;
  latencyMs: number;
  createdAt: string;
}

export interface GeminiQueuedTask {
  id: string;
  agentId: string | null;
  requestText: string;
  taskType: string;
  status: 'queued' | 'resumed' | 'cancelled';
  error: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export class GeminiQuotaError extends Error {
  readonly code: 'QUOTA_PAUSED' | 'DAILY_LIMIT_REACHED' | 'RATE_LIMITED' | 'QUOTA_EXCEEDED';
  readonly retryable: boolean;

  constructor(
    message: string,
    code: GeminiQuotaError['code'],
    retryable = false
  ) {
    super(message);
    this.name = 'GeminiQuotaError';
    this.code = code;
    this.retryable = retryable;
  }
}

// In-memory model discovery cache (per process)
let cachedModels: GeminiDiscoveredModel[] = [];
let modelsCacheAt = 0;
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

// Serialized request queue to prevent burst RPM spikes
let requestQueueTail: Promise<unknown> = Promise.resolve();

function enqueueSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const next = requestQueueTail.then(fn, fn);
  requestQueueTail = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyModelTier(modelId: string): GeminiModelTier {
  const low = modelId.toLowerCase();
  if (low.includes('flash-lite') || low.includes('8b') || low.includes('flash')) {
    return 'fast';
  }
  if (low.includes('pro') || low.includes('thinking') || low.includes('ultra')) {
    return 'reasoning';
  }
  return 'default';
}

export function getAIEngineSettings(config: ServerConfig): AIEngineSettings {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM ai_engine_settings WHERE id = ?')
    .get('default') as Record<string, unknown> | undefined;

  if (!row) {
    return {
      defaultModel: config.geminiModelDefault,
      fastModel: config.geminiModelFast,
      reasoningModel: config.geminiModelReasoning,
      accessMode: config.geminiAccessMode,
      quotaPaused: false,
      quotaPauseReason: null,
      quotaPausedAt: null,
      dailyRequestLimit: config.geminiDailyRequestLimit,
      dailyTokenLimit: config.geminiDailyTokenLimit,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    defaultModel: String(row.default_model || '') || config.geminiModelDefault,
    fastModel: String(row.fast_model || '') || config.geminiModelFast,
    reasoningModel: String(row.reasoning_model || '') || config.geminiModelReasoning,
    accessMode:
      row.access_mode === 'paid_approved' ? 'paid_approved' : config.geminiAccessMode,
    quotaPaused: Boolean(row.quota_paused),
    quotaPauseReason: row.quota_pause_reason ? String(row.quota_pause_reason) : null,
    quotaPausedAt: row.quota_paused_at ? String(row.quota_paused_at) : null,
    dailyRequestLimit:
      Number(row.daily_request_limit || 0) || config.geminiDailyRequestLimit,
    dailyTokenLimit:
      Number(row.daily_token_limit || 0) || config.geminiDailyTokenLimit,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function updateAIEngineSettings(
  config: ServerConfig,
  patch: Partial<{
    defaultModel: string;
    fastModel: string;
    reasoningModel: string;
    accessMode: GeminiAccessMode;
    dailyRequestLimit: number;
    dailyTokenLimit: number;
  }>
): AIEngineSettings {
  const current = getAIEngineSettings(config);
  const now = new Date().toISOString();
  const db = getDb();

  db.prepare(`
    UPDATE ai_engine_settings SET
      default_model = ?,
      fast_model = ?,
      reasoning_model = ?,
      access_mode = ?,
      daily_request_limit = ?,
      daily_token_limit = ?,
      updated_at = ?
    WHERE id = 'default'
  `).run(
    patch.defaultModel !== undefined ? patch.defaultModel.trim() : current.defaultModel,
    patch.fastModel !== undefined ? patch.fastModel.trim() : current.fastModel,
    patch.reasoningModel !== undefined ? patch.reasoningModel.trim() : current.reasoningModel,
    patch.accessMode ?? current.accessMode,
    patch.dailyRequestLimit !== undefined
      ? Math.max(0, Number(patch.dailyRequestLimit))
      : current.dailyRequestLimit,
    patch.dailyTokenLimit !== undefined
      ? Math.max(0, Number(patch.dailyTokenLimit))
      : current.dailyTokenLimit,
    now
  );

  return getAIEngineSettings(config);
}

export function pauseGeminiQuota(reason: string): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE ai_engine_settings
    SET quota_paused = 1, quota_pause_reason = ?, quota_paused_at = ?, updated_at = ?
    WHERE id = 'default'
  `).run(reason, now, now);
}

export function resumeGeminiQuota(config: ServerConfig): {
  settings: AIEngineSettings;
  queuedCount: number;
} {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE ai_engine_settings
    SET quota_paused = 0, quota_pause_reason = NULL, quota_paused_at = NULL, updated_at = ?
    WHERE id = 'default'
  `).run(now);

  const countRow = db
    .prepare("SELECT COUNT(*) as cnt FROM gemini_request_queue WHERE status = 'queued'")
    .get() as { cnt: number };

  return {
    settings: getAIEngineSettings(config),
    queuedCount: countRow.cnt,
  };
}

export async function discoverGeminiModels(
  config: ServerConfig,
  forceRefresh = false
): Promise<{ models: GeminiDiscoveredModel[]; source: 'live_api' | 'cache' | 'unconfigured'; error?: string }> {
  if (!config.geminiApiKey) {
    return { models: [], source: 'unconfigured' };
  }

  const now = Date.now();
  if (!forceRefresh && cachedModels.length > 0 && now - modelsCacheAt < MODEL_CACHE_TTL_MS) {
    return { models: cachedModels, source: 'cache' };
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(
      config.geminiApiKey
    )}`;
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        models: cachedModels,
        source: cachedModels.length > 0 ? 'cache' : 'unconfigured',
        error: `Model discovery failed (${res.status}): ${errText.slice(0, 200)}`,
      };
    }

    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        description?: string;
        inputTokenLimit?: number;
        outputTokenLimit?: number;
        supportedGenerationMethods?: string[];
      }>;
    };

    const discovered = (data.models || [])
      .filter(
        (m) =>
          m.name &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          m.name.toLowerCase().includes('gemini')
      )
      .map((m): GeminiDiscoveredModel => {
        const fullName = String(m.name);
        const id = fullName.replace(/^models\//, '');
        return {
          id,
          name: fullName,
          displayName: String(m.displayName || id),
          description: String(m.description || ''),
          inputTokenLimit: Number(m.inputTokenLimit || 0),
          outputTokenLimit: Number(m.outputTokenLimit || 0),
          supportedGenerationMethods: m.supportedGenerationMethods || [],
          recommendedTier: classifyModelTier(id),
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));

    if (discovered.length > 0) {
      cachedModels = discovered;
      modelsCacheAt = now;
    }

    return { models: discovered, source: 'live_api' };
  } catch (err) {
    return {
      models: cachedModels,
      source: cachedModels.length > 0 ? 'cache' : 'unconfigured',
      error: err instanceof Error ? err.message : 'Model discovery failed',
    };
  }
}

export async function resolveGeminiModel(
  config: ServerConfig,
  options: { tier?: GeminiModelTier; overrideModel?: string | null } = {}
): Promise<string | null> {
  if (!config.geminiApiKey) return null;

  if (options.overrideModel && options.overrideModel.trim()) {
    return options.overrideModel.trim();
  }

  const settings = getAIEngineSettings(config);
  const tier = options.tier || 'default';

  if (tier === 'fast' && settings.fastModel) return settings.fastModel;
  if (tier === 'reasoning' && settings.reasoningModel) return settings.reasoningModel;
  if (settings.defaultModel && tier === 'default') return settings.defaultModel;

  // Dynamic discovery from accessible account models
  const { models } = await discoverGeminiModels(config);
  if (models.length > 0) {
    if (tier === 'fast') {
      const fastMatch =
        models.find((m) => m.id.includes('flash-lite')) ||
        models.find((m) => m.id.includes('flash') && !m.id.includes('thinking')) ||
        models[0];
      return fastMatch.id;
    }
    if (tier === 'reasoning') {
      const reasoningMatch =
        models.find((m) => m.id.includes('pro') && !m.id.includes('vision')) ||
        models.find((m) => m.id.includes('thinking')) ||
        models[0];
      return reasoningMatch.id;
    }
    const defaultMatch =
      models.find((m) => m.id.includes('flash') && !m.id.includes('lite')) ||
      models.find((m) => m.id.includes('flash')) ||
      models[0];
    return defaultMatch.id;
  }

  // Fallback only to configured env strings if discovery returned empty
  if (tier === 'fast') return settings.fastModel || settings.defaultModel || null;
  if (tier === 'reasoning') return settings.reasoningModel || settings.defaultModel || null;
  return settings.defaultModel || null;
}

function logGeminiUsage(entry: Omit<GeminiUsageLogItem, 'id' | 'createdAt'>): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO gemini_usage_logs (
        id, agent_id, execution_id, task_type, model,
        prompt_tokens, completion_tokens, total_tokens,
        status, error_code, error_message, latency_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `gem_${crypto.randomUUID().slice(0, 10)}`,
      entry.agentId,
      entry.executionId,
      entry.taskType,
      entry.model,
      entry.promptTokens,
      entry.completionTokens,
      entry.totalTokens,
      entry.status,
      entry.errorCode,
      entry.errorMessage,
      entry.latencyMs,
      new Date().toISOString()
    );
  } catch {
    // Do not crash agent execution if telemetry logging fails
  }
}

function checkQuotaBeforeRequest(config: ServerConfig): void {
  const settings = getAIEngineSettings(config);
  if (settings.quotaPaused) {
    throw new GeminiQuotaError(
      settings.quotaPauseReason ||
        'Gemini requests are paused because a quota or usage limit was reached. Resume in Settings when ready.',
      'QUOTA_PAUSED',
      false
    );
  }

  const db = getDb();
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayRow = db
    .prepare(
      `SELECT COUNT(*) as req_count, COALESCE(SUM(total_tokens), 0) as tok_count
       FROM gemini_usage_logs
       WHERE created_at LIKE ? AND status = 'success'`
    )
    .get(`${todayPrefix}%`) as { req_count: number; tok_count: number };

  if (settings.dailyRequestLimit > 0 && todayRow.req_count >= settings.dailyRequestLimit) {
    const reason = `Daily Gemini request limit (${settings.dailyRequestLimit}) reached.`;
    pauseGeminiQuota(reason);
    throw new GeminiQuotaError(reason, 'DAILY_LIMIT_REACHED', false);
  }

  if (settings.dailyTokenLimit > 0 && todayRow.tok_count >= settings.dailyTokenLimit) {
    const reason = `Daily Gemini token limit (${settings.dailyTokenLimit}) reached.`;
    pauseGeminiQuota(reason);
    throw new GeminiQuotaError(reason, 'DAILY_LIMIT_REACHED', false);
  }
}

export function enqueueDeferredTask(input: {
  agentId: string | null;
  requestText: string;
  taskType?: string;
  error?: string;
}): GeminiQueuedTask {
  const db = getDb();
  const id = `q_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO gemini_request_queue (id, agent_id, request_text, task_type, status, error, created_at, resolved_at)
    VALUES (?, ?, ?, ?, 'queued', ?, ?, NULL)
  `).run(id, input.agentId, input.requestText, input.taskType || 'agent_turn', input.error || null, now);

  return {
    id,
    agentId: input.agentId,
    requestText: input.requestText,
    taskType: input.taskType || 'agent_turn',
    status: 'queued',
    error: input.error || null,
    createdAt: now,
    resolvedAt: null,
  };
}

export function listQueuedTasks(status?: 'queued' | 'resumed' | 'cancelled'): GeminiQueuedTask[] {
  const db = getDb();
  const rows = status
    ? db
        .prepare('SELECT * FROM gemini_request_queue WHERE status = ? ORDER BY created_at DESC LIMIT 50')
        .all(status)
    : db.prepare('SELECT * FROM gemini_request_queue ORDER BY created_at DESC LIMIT 50').all();

  return (rows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    agentId: r.agent_id ? String(r.agent_id) : null,
    requestText: String(r.request_text),
    taskType: String(r.task_type),
    status: (r.status as GeminiQueuedTask['status']) || 'queued',
    error: r.error ? String(r.error) : null,
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));
}

export function updateQueuedTaskStatus(
  id: string,
  status: 'resumed' | 'cancelled'
): void {
  const db = getDb();
  db.prepare('UPDATE gemini_request_queue SET status = ?, resolved_at = ? WHERE id = ?').run(
    status,
    new Date().toISOString(),
    id
  );
}

export async function executeGeminiGenerateContent(
  config: ServerConfig,
  params: {
    agentId?: string | null;
    executionId?: string | null;
    taskType: string;
    tier?: GeminiModelTier;
    modelOverride?: string | null;
    body: Record<string, unknown>;
  }
): Promise<{ data: Record<string, unknown>; model: string }> {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the backend.');
  }

  return enqueueSerialized(async () => {
    checkQuotaBeforeRequest(config);

    const model = await resolveGeminiModel(config, {
      tier: params.tier || 'default',
      overrideModel: params.modelOverride,
    });
    if (!model) {
      throw new Error(
        'No accessible Gemini model could be resolved. Refresh available models in Settings or set GEMINI_MODEL_DEFAULT.'
      );
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const maxAttempts = 3;
    let lastErr: Error | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const started = Date.now();
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params.body),
        });
        const latencyMs = Date.now() - started;

        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown> & {
            usageMetadata?: {
              promptTokenCount?: number;
              candidatesTokenCount?: number;
              totalTokenCount?: number;
            };
          };
          const usage = data.usageMetadata || {};
          logGeminiUsage({
            agentId: params.agentId ?? null,
            executionId: params.executionId ?? null,
            taskType: params.taskType,
            model,
            promptTokens: Number(usage.promptTokenCount || 0),
            completionTokens: Number(usage.candidatesTokenCount || 0),
            totalTokens: Number(usage.totalTokenCount || 0),
            status: 'success',
            errorCode: null,
            errorMessage: null,
            latencyMs,
          });
          return { data, model };
        }

        const errText = (await res.text().catch(() => '')).slice(0, 400);
        const isRateOrQuota = res.status === 429 || errText.includes('RESOURCE_EXHAUSTED');
        const isHardQuota =
          isRateOrQuota &&
          (/quota|billing|limit:\s*0|exceeded your current quota/i.test(errText) ||
            attempt === maxAttempts);

        logGeminiUsage({
          agentId: params.agentId ?? null,
          executionId: params.executionId ?? null,
          taskType: params.taskType,
          model,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          status: isHardQuota ? 'quota_exceeded' : isRateOrQuota ? 'rate_limited' : 'error',
          errorCode: res.status,
          errorMessage: errText,
          latencyMs,
        });

        if (isRateOrQuota) {
          if (isHardQuota) {
            const msg = `Gemini quota/rate limit reached (${res.status}). Requests paused to prevent unexpected usage or errors.`;
            pauseGeminiQuota(msg);
            throw new GeminiQuotaError(msg, 'QUOTA_EXCEEDED', false);
          }
          // Sensible exponential backoff + jitter for transient 429
          const backoffMs = 1000 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 400);
          await sleep(backoffMs);
          lastErr = new GeminiQuotaError(
            `Gemini rate-limited (${res.status}): ${errText}`,
            'RATE_LIMITED',
            true
          );
          continue;
        }

        if (res.status >= 500 && attempt < maxAttempts) {
          await sleep(800 * attempt);
          lastErr = new Error(`Gemini server error (${res.status}): ${errText}`);
          continue;
        }

        throw new Error(`Gemini API error (${res.status}): ${errText}`);
      } catch (err) {
        if (err instanceof GeminiQuotaError && !err.retryable) {
          throw err;
        }
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt >= maxAttempts) break;
      }
    }

    throw lastErr || new Error('Gemini request failed after retries.');
  });
}

export async function callGeminiChatWithTools(
  config: ServerConfig,
  messages: LLMMessage[],
  tools: ToolDefinition[],
  options: {
    agentId?: string | null;
    executionId?: string | null;
    taskType?: string;
    tier?: GeminiModelTier;
    modelOverride?: string | null;
    temperature?: number;
  } = {}
): Promise<LLMResponse & { modelUsed: string }> {
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');

  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: m.toolName || 'tool',
                response: { result: m.content },
              },
            },
          ],
        };
      }
      if (m.role === 'assistant' && m.toolCalls?.length) {
        return {
          role: 'model',
          parts: m.toolCalls.map((tc) => ({
            functionCall: { name: tc.name, args: tc.arguments },
          })),
        };
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      };
    });

  const body: Record<string, unknown> = {
    contents,
    generationConfig: { temperature: options.temperature ?? 0.25 },
  };
  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }
  if (tools.length > 0) {
    body.tools = [
      {
        functionDeclarations: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parametersSchema,
        })),
      },
    ];
  }

  const { data, model } = await executeGeminiGenerateContent(config, {
    agentId: options.agentId,
    executionId: options.executionId,
    taskType: options.taskType || 'agent_chat',
    tier: options.tier || 'default',
    modelOverride: options.modelOverride,
    body,
  });

  const typed = data as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          functionCall?: { name: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
  };

  const parts = typed.candidates?.[0]?.content?.parts || [];
  const textParts: string[] = [];
  const toolCalls: LLMResponse['toolCalls'] = [];

  for (const part of parts) {
    if (part.text) textParts.push(part.text);
    if (part.functionCall?.name) {
      toolCalls.push({
        id: `call_${toolCalls.length}_${Date.now()}`,
        name: part.functionCall.name,
        arguments: part.functionCall.args || {},
      });
    }
  }

  return { text: textParts.join('\n').trim(), toolCalls, modelUsed: model };
}

export function getGeminiUsageSummary(config: ServerConfig) {
  const db = getDb();
  const settings = getAIEngineSettings(config);
  const todayPrefix = new Date().toISOString().slice(0, 10);

  const totals = db
    .prepare(
      `SELECT
        COUNT(*) as total_requests,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_requests,
        SUM(CASE WHEN status IN ('rate_limited', 'quota_exceeded') THEN 1 ELSE 0 END) as limit_events,
        COALESCE(SUM(prompt_tokens), 0) as prompt_tokens,
        COALESCE(SUM(completion_tokens), 0) as completion_tokens,
        COALESCE(SUM(total_tokens), 0) as total_tokens
       FROM gemini_usage_logs`
    )
    .get() as Record<string, number>;

  const today = db
    .prepare(
      `SELECT
        COUNT(*) as requests,
        COALESCE(SUM(total_tokens), 0) as tokens
       FROM gemini_usage_logs
       WHERE created_at LIKE ?`
    )
    .get(`${todayPrefix}%`) as Record<string, number>;

  const byModel = db
    .prepare(
      `SELECT
        model,
        COUNT(*) as requests,
        COALESCE(SUM(prompt_tokens), 0) as promptTokens,
        COALESCE(SUM(completion_tokens), 0) as completionTokens,
        COALESCE(SUM(total_tokens), 0) as totalTokens
       FROM gemini_usage_logs
       GROUP BY model
       ORDER BY requests DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const recentLogs = db
    .prepare('SELECT * FROM gemini_usage_logs ORDER BY created_at DESC LIMIT 25')
    .all() as Array<Record<string, unknown>>;

  const queuedTasks = listQueuedTasks('queued');

  return {
    configured: Boolean(config.geminiApiKey),
    settings,
    totals: {
      totalRequests: Number(totals.total_requests || 0),
      successRequests: Number(totals.success_requests || 0),
      limitEvents: Number(totals.limit_events || 0),
      promptTokens: Number(totals.prompt_tokens || 0),
      completionTokens: Number(totals.completion_tokens || 0),
      totalTokens: Number(totals.total_tokens || 0),
    },
    today: {
      requests: Number(today.requests || 0),
      tokens: Number(today.tokens || 0),
    },
    byModel: byModel.map((r) => ({
      model: String(r.model),
      requests: Number(r.requests || 0),
      promptTokens: Number(r.promptTokens || 0),
      completionTokens: Number(r.completionTokens || 0),
      totalTokens: Number(r.totalTokens || 0),
    })),
    recentLogs: recentLogs.map((r): GeminiUsageLogItem => ({
      id: String(r.id),
      agentId: r.agent_id ? String(r.agent_id) : null,
      executionId: r.execution_id ? String(r.execution_id) : null,
      taskType: String(r.task_type),
      model: String(r.model),
      promptTokens: Number(r.prompt_tokens || 0),
      completionTokens: Number(r.completion_tokens || 0),
      totalTokens: Number(r.total_tokens || 0),
      status: r.status as GeminiUsageLogItem['status'],
      errorCode: r.error_code !== null && r.error_code !== undefined ? Number(r.error_code) : null,
      errorMessage: r.error_message ? String(r.error_message) : null,
      latencyMs: Number(r.latency_ms || 0),
      createdAt: String(r.created_at),
    })),
    queuedTasks,
    billingNote:
      'Consumer Gemini subscriptions (e.g., Gemini Advanced) apply to the Gemini web/mobile app and do not automatically fund Gemini API calls. RoomTwin uses your backend GEMINI_API_KEY in ai_studio_free protection mode by default and never enables paid billing automatically.',
  };
}
