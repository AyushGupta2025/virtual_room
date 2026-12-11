import { RoomDimensions, RoomScene } from '../types/scene';
import { validateSceneClient } from '../utils/sceneValidation';

export interface ProviderStatus {
  configured: boolean;
  requestedProvider: string;
  activeProvider: string;
  activeModel: string;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  provider: ProviderStatus;
}

export interface AnalyzeRoomResponse {
  scene: RoomScene;
  mode: 'ai_reconstructed' | 'demo_preset';
  message?: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Backend health check failed (${res.status})`);
  }
  return (await res.json()) as HealthResponse;
}

export async function fetchDemoRoom(dimensions: RoomDimensions): Promise<RoomScene> {
  const params = new URLSearchParams({
    length: String(dimensions.length),
    width: String(dimensions.width),
    height: String(dimensions.height),
  });
  const res = await fetch(`/api/demo-room?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch demo room preset (${res.status})`);
  }
  const data = (await res.json()) as { scene: unknown };
  return validateSceneClient(data.scene);
}

export async function analyzeRoomPhotos(
  files: File[],
  dimensions: RoomDimensions,
  options: { allowDemoFallback?: boolean } = {}
): Promise<AnalyzeRoomResponse> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('photos', file);
  }
  formData.append('length', String(dimensions.length));
  formData.append('width', String(dimensions.width));
  formData.append('height', String(dimensions.height));
  if (options.allowDemoFallback) {
    formData.append('allowDemoFallback', 'true');
  }

  const res = await fetch('/api/analyze-room', {
    method: 'POST',
    body: formData,
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    scene?: unknown;
    mode?: 'ai_reconstructed' | 'demo_preset';
    message?: string;
  };

  if (!res.ok) {
    const err = new Error(payload.error || `Room analysis failed (${res.status})`);
    (err as Error & { code?: string }).code = payload.code;
    throw err;
  }

  const validated = validateSceneClient(payload.scene);
  return {
    scene: validated,
    mode: payload.mode || 'ai_reconstructed',
    message: payload.message,
  };
}
