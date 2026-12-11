import { buildRoomAnalysisPrompt } from '../prompts/roomAnalysisPrompt.js';
import { RoomDimensions } from '../schemas/roomSceneSchema.js';
import { extractJsonFromText, UploadedPhoto, VisionAIProvider } from './types.js';

export class AnthropicVisionProvider implements VisionAIProvider {
  readonly name = 'anthropic';
  readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async analyzeRoomPhotos(photos: UploadedPhoto[], dimensions: RoomDimensions): Promise<unknown> {
    const prompt = buildRoomAnalysisPrompt(dimensions, photos.length);

    const content: Array<Record<string, unknown>> = [];
    for (const photo of photos) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: photo.mimeType,
          data: photo.buffer.toString('base64'),
        },
      });
    }
    content.push({ type: 'text', text: prompt });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 4096,
        temperature: 0.2,
        messages: [{ role: 'user', content }],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic API error (${response.status}): ${errorText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };

    const text =
      data.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text || '')
        .join('\n') || '';

    if (!text) {
      throw new Error('Anthropic returned an empty response.');
    }

    return extractJsonFromText(text);
  }
}
