import { buildRoomAnalysisPrompt } from '../prompts/roomAnalysisPrompt.js';
import { RoomDimensions } from '../schemas/roomSceneSchema.js';
import { extractJsonFromText, UploadedPhoto, VisionAIProvider } from './types.js';

export class OpenAIVisionProvider implements VisionAIProvider {
  readonly name = 'openai';
  readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async analyzeRoomPhotos(photos: UploadedPhoto[], dimensions: RoomDimensions): Promise<unknown> {
    const prompt = buildRoomAnalysisPrompt(dimensions, photos.length);

    const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
    for (const photo of photos) {
      content.push({
        type: 'image_url',
        image_url: {
          url: `data:${photo.mimeType};base64,${photo.buffer.toString('base64')}`,
          detail: 'high',
        },
      });
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content }],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error (${response.status}): ${errorText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const text = data.choices?.[0]?.message?.content || '';
    if (!text) {
      throw new Error('OpenAI returned an empty response.');
    }

    return extractJsonFromText(text);
  }
}
