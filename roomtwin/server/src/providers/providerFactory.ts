import { getActiveProviderStatus, ServerConfig } from '../config/env.js';
import { AnthropicVisionProvider } from './anthropicProvider.js';
import { GeminiVisionProvider } from './geminiProvider.js';
import { OpenAIVisionProvider } from './openaiProvider.js';
import { VisionAIProvider } from './types.js';

export function createVisionProvider(config: ServerConfig): VisionAIProvider | null {
  const status = getActiveProviderStatus(config);
  if (!status.configured) {
    return null;
  }

  switch (status.activeProvider) {
    case 'gemini':
      return new GeminiVisionProvider(config, status.activeModel);
    case 'openai':
      return new OpenAIVisionProvider(config.openaiApiKey, config.openaiModel);
    case 'anthropic':
      return new AnthropicVisionProvider(config.anthropicApiKey, config.anthropicModel);
    default:
      return null;
  }
}
