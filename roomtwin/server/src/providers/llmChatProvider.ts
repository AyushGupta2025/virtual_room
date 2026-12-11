import { getActiveProviderStatus, ServerConfig } from '../config/env.js';
import { callGeminiChatWithTools } from '../services/geminiService.js';
import { ToolDefinition } from '../services/permissionService.js';
import { GeminiModelTier } from '../types/agents.js';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
  toolCallId?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
}

export interface LLMResponse {
  text: string;
  toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
  modelUsed?: string;
  providerUsed?: string;
}

export interface LLMCallOptions {
  agentId?: string | null;
  executionId?: string | null;
  taskType?: string;
  tier?: GeminiModelTier;
  modelOverride?: string | null;
}

export async function callConfiguredLLM(
  config: ServerConfig,
  messages: LLMMessage[],
  tools: ToolDefinition[],
  options: LLMCallOptions = {}
): Promise<LLMResponse | null> {
  const status = getActiveProviderStatus(config);
  if (!status.configured) return null;

  switch (status.activeProvider) {
    case 'gemini': {
      const res = await callGeminiChatWithTools(config, messages, tools, options);
      return { ...res, providerUsed: 'gemini' };
    }
    case 'openai':
      return callOpenAIWithTools(config.openaiApiKey, config.openaiModel, messages, tools);
    case 'anthropic':
      return callAnthropicWithTools(config.anthropicApiKey, config.anthropicModel, messages, tools);
    default:
      return null;
  }
}

async function callOpenAIWithTools(
  apiKey: string,
  model: string,
  messages: LLMMessage[],
  tools: ToolDefinition[]
): Promise<LLMResponse> {
  const formatted = messages.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'tool',
        tool_call_id: m.toolCallId || 'call_0',
        content: m.content,
      };
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
        })),
      };
    }
    return { role: m.role, content: m.content };
  });

  const body: Record<string, unknown> = {
    model,
    temperature: 0.25,
    messages: formatted,
  };
  if (tools.length > 0) {
    body.tools = tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parametersSchema,
      },
    }));
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`OpenAI error (${res.status}): ${(await res.text()).slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id: string;
          function: { name: string; arguments: string };
        }>;
      };
    }>;
  };

  const msg = data.choices?.[0]?.message;
  const toolCalls: LLMResponse['toolCalls'] = (msg?.tool_calls || []).map((tc) => {
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>;
    } catch {
      args = {};
    }
    return { id: tc.id, name: tc.function.name, arguments: args };
  });

  return { text: (msg?.content || '').trim(), toolCalls };
}

async function callAnthropicWithTools(
  apiKey: string,
  model: string,
  messages: LLMMessage[],
  tools: ToolDefinition[]
): Promise<LLMResponse> {
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');

  const formatted = messages
    .filter((m) => m.role !== 'system')
    .map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: m.toolCallId || 'call_0',
              content: m.content,
            },
          ],
        };
      }
      if (m.role === 'assistant' && m.toolCalls?.length) {
        return {
          role: 'assistant',
          content: m.toolCalls.map((tc) => ({
            type: 'tool_use',
            id: tc.id,
            name: tc.name,
            input: tc.arguments,
          })),
        };
      }
      return { role: m.role, content: m.content };
    });

  const body: Record<string, unknown> = {
    model,
    max_tokens: 2048,
    system: systemText || undefined,
    messages: formatted,
  };
  if (tools.length > 0) {
    body.tools = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parametersSchema,
    }));
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Anthropic error (${res.status}): ${(await res.text()).slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{
      type: string;
      text?: string;
      id?: string;
      name?: string;
      input?: Record<string, unknown>;
    }>;
  };

  const textParts: string[] = [];
  const toolCalls: LLMResponse['toolCalls'] = [];
  for (const block of data.content || []) {
    if (block.type === 'text' && block.text) textParts.push(block.text);
    if (block.type === 'tool_use' && block.name) {
      toolCalls.push({
        id: block.id || `call_${toolCalls.length}`,
        name: block.name,
        arguments: block.input || {},
      });
    }
  }

  return { text: textParts.join('\n').trim(), toolCalls };
}
