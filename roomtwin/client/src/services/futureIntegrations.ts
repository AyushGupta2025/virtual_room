import { DigitalTwinActivityState, RoomScene } from '../types/scene';

/**
 * Version 2+ Future Integration Architecture Adapter.
 *
 * Designed so external telemetry (Spotify/OS media playback, PC idle/active status,
 * Pomodoro/study timer, day/night clock, and virtual voxel avatar animations)
 * can patch individual RoomObject metadata or lighting without rebuilding the scene.
 */
export function getInitialActivityState(): DigitalTwinActivityState {
  return {
    music: { playing: false },
    computer: { active: true, idleSeconds: 0 },
    study: { studying: false, sessionMinutes: 0 },
    environment: { timeOfDay: 'evening' },
  };
}

export function applyActivityToScene(
  scene: RoomScene,
  _activity: DigitalTwinActivityState
): RoomScene {
  // Version 1 intentionally leaves scene data untouched until live bridges are wired.
  return scene;
}
