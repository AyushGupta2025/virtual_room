import { RoomDimensions } from '../schemas/roomSceneSchema.js';

export interface UploadedPhoto {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}

export interface VisionAIProvider {
  readonly name: string;
  readonly model: string;
  analyzeRoomPhotos(photos: UploadedPhoto[], dimensions: RoomDimensions): Promise<unknown>;
}

/**
 * Extracts valid JSON from an LLM response string, stripping optional markdown code fences.
 */
export function extractJsonFromText(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model response did not contain a valid JSON object.');
  }

  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}
