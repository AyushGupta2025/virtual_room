import { ServerConfig } from '../config/env.js';
import { buildRoomAnalysisPrompt } from '../prompts/roomAnalysisPrompt.js';
import { RoomDimensions } from '../schemas/roomSceneSchema.js';
import { executeGeminiGenerateContent } from '../services/geminiService.js';
import { extractJsonFromText, UploadedPhoto, VisionAIProvider } from './types.js';

export class GeminiVisionProvider implements VisionAIProvider {
  readonly name = 'gemini';
  model: string;
  private readonly config: ServerConfig;

  constructor(config: ServerConfig, initialModelLabel = 'auto-discover') {
    this.config = config;
    this.model = initialModelLabel;
  }

  async analyzeRoomPhotos(photos: UploadedPhoto[], dimensions: RoomDimensions): Promise<unknown> {
    const prompt = buildRoomAnalysisPrompt(dimensions, photos.length);

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const photo of photos) {
      parts.push({
        inline_data: {
          mime_type: photo.mimeType,
          data: photo.buffer.toString('base64'),
        },
      });
    }

    const { data, model } = await executeGeminiGenerateContent(this.config, {
      agentId: null,
      executionId: null,
      taskType: 'room_vision_analysis',
      tier: 'reasoning',
      body: {
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      },
    });

    this.model = model;

    const typed = data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const text = typed.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    return extractJsonFromText(text);
  }
}
