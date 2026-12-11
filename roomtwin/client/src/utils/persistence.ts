import { CameraPreferences, RoomScene } from '../types/scene';

const SCENE_STORAGE_KEY = 'roomtwin_scene_v7';
const CAMERA_STORAGE_KEY = 'roomtwin_camera_v1';
const EXCLUDED_IDS_KEY = 'roomtwin_excluded_ids_v1';

export function saveSceneToStorage(scene: RoomScene): void {
  try {
    localStorage.setItem(SCENE_STORAGE_KEY, JSON.stringify(scene));
  } catch (err) {
    console.warn('Failed to save RoomTwin scene to localStorage:', err);
  }
}

export function loadSceneFromStorage(): RoomScene | null {
  try {
    const raw = localStorage.getItem(SCENE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomScene;
    if (!parsed || !Array.isArray(parsed.objects) || !parsed.architecture?.dimensions) {
      return null;
    }

    // Ensure manually excluded IDs never reappear
    const excludedIds = loadExcludedObjectIds();
    if (excludedIds.length > 0) {
      const blocked = new Set(excludedIds);
      parsed.objects = parsed.objects.filter((obj) => !blocked.has(obj.id));
    }

    return parsed;
  } catch (err) {
    console.warn('Failed to load RoomTwin scene from localStorage:', err);
    return null;
  }
}

export function clearSavedScene(): void {
  try {
    localStorage.removeItem(SCENE_STORAGE_KEY);
    localStorage.removeItem(EXCLUDED_IDS_KEY);
  } catch (err) {
    console.warn('Failed to clear saved RoomTwin scene:', err);
  }
}

export function saveExcludedObjectId(id: string): void {
  try {
    const current = new Set(loadExcludedObjectIds());
    current.add(id);
    localStorage.setItem(EXCLUDED_IDS_KEY, JSON.stringify(Array.from(current)));
  } catch (err) {
    console.warn('Failed to save excluded ID:', err);
  }
}

export function loadExcludedObjectIds(): string[] {
  try {
    const raw = localStorage.getItem(EXCLUDED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearExcludedObjectIds(): void {
  try {
    localStorage.removeItem(EXCLUDED_IDS_KEY);
  } catch {
    // ignore
  }
}

export function saveCameraPreferences(prefs: CameraPreferences): void {
  try {
    localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadCameraPreferences(): CameraPreferences | null {
  try {
    const raw = localStorage.getItem(CAMERA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CameraPreferences;
    if (!Array.isArray(parsed.position) || !Array.isArray(parsed.target)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
