import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load .env from server/ or parent roomtwin/ directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export type AIProviderName = 'gemini' | 'openai' | 'anthropic' | 'demo';
export type GeminiAccessMode = 'ai_studio_free' | 'paid_approved';

export interface ServerConfig {
  port: number;
  aiProvider: AIProviderName;
  geminiApiKey: string;
  geminiModel: string;
  geminiModelDefault: string;
  geminiModelFast: string;
  geminiModelReasoning: string;
  geminiAccessMode: GeminiAccessMode;
  geminiDailyRequestLimit: number;
  geminiDailyTokenLimit: number;
  openaiApiKey: string;
  openaiModel: string;
  anthropicApiKey: string;
  anthropicModel: string;
  tavilyApiKey: string;
  serperApiKey: string;
  dbPath: string;
  dataDir: string;
  agentCharsDir: string;
  roomtwinSecret: string;
}

export function getServerConfig(): ServerConfig {
  const rawProvider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const aiProvider: AIProviderName =
    rawProvider === 'openai' || rawProvider === 'anthropic' || rawProvider === 'demo'
      ? rawProvider
      : 'gemini';

  const rawAccessMode = (process.env.GEMINI_ACCESS_MODE || 'ai_studio_free').toLowerCase();
  const geminiAccessMode: GeminiAccessMode =
    rawAccessMode === 'paid_approved' ? 'paid_approved' : 'ai_studio_free';

  const serverRoot = path.resolve(__dirname, '../..');
  const dataDir = path.resolve(serverRoot, 'data');
  const defaultCharsDir = path.resolve(serverRoot, '../../agent_chars');

  const legacyGeminiModel = (process.env.GEMINI_MODEL || '').trim();
  const geminiModelDefault = (process.env.GEMINI_MODEL_DEFAULT || legacyGeminiModel).trim();
  const geminiModelFast = (process.env.GEMINI_MODEL_FAST || '').trim();
  const geminiModelReasoning = (process.env.GEMINI_MODEL_REASONING || '').trim();

  return {
    port: Number(process.env.PORT || 4000),
    aiProvider,
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: geminiModelDefault || legacyGeminiModel,
    geminiModelDefault,
    geminiModelFast,
    geminiModelReasoning,
    geminiAccessMode,
    geminiDailyRequestLimit: Math.max(0, Number(process.env.GEMINI_DAILY_REQUEST_LIMIT || 0)),
    geminiDailyTokenLimit: Math.max(0, Number(process.env.GEMINI_DAILY_TOKEN_LIMIT || 0)),
    openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o',
    anthropicApiKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest',
    tavilyApiKey: process.env.TAVILY_API_KEY || '',
    serperApiKey: process.env.SERPER_API_KEY || '',
    dbPath: process.env.DB_PATH || path.join(dataDir, 'roomtwin.db'),
    dataDir,
    agentCharsDir: process.env.AGENT_CHARS_DIR || defaultCharsDir,
    roomtwinSecret: process.env.ROOMTWIN_SECRET || '',
  };
}

export function getActiveProviderStatus(config: ServerConfig) {
  const hasGemini = Boolean(config.geminiApiKey.trim());
  const hasOpenAI = Boolean(config.openaiApiKey.trim());
  const hasAnthropic = Boolean(config.anthropicApiKey.trim());

  let configured = false;
  let activeProvider: AIProviderName = config.aiProvider;
  let activeModel = 'auto-discover';

  if (config.aiProvider === 'gemini' && hasGemini) {
    configured = true;
    activeProvider = 'gemini';
    activeModel = config.geminiModelDefault || 'auto-discover';
  } else if (config.aiProvider === 'openai' && hasOpenAI) {
    configured = true;
    activeProvider = 'openai';
    activeModel = config.openaiModel;
  } else if (config.aiProvider === 'anthropic' && hasAnthropic) {
    configured = true;
    activeProvider = 'anthropic';
    activeModel = config.anthropicModel;
  } else if (config.aiProvider === 'demo') {
    configured = false;
    activeProvider = 'demo';
  } else if (hasGemini) {
    // Gemini is primary: only fall back to Gemini if available, never silently switch to paid third-party providers.
    configured = true;
    activeProvider = 'gemini';
    activeModel = config.geminiModelDefault || 'auto-discover';
  }

  return {
    configured,
    requestedProvider: config.aiProvider,
    activeProvider: configured ? activeProvider : 'demo',
    activeModel: configured ? activeModel : 'roomtwin-local-runtime-v1',
    geminiConfigured: hasGemini,
    geminiAccessMode: hasGemini ? config.geminiAccessMode : 'unconfigured',
    searchProviders: {
      tavily: Boolean(config.tavilyApiKey.trim()),
      serper: Boolean(config.serperApiKey.trim()),
      liveFeeds: true,
    },
  };
}
