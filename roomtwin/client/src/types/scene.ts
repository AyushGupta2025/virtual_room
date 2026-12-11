export type ObjectCategory =
  | 'furniture'
  | 'equipment'
  | 'architecture'
  | 'decor'
  | 'lighting';

export type ObjectType =
  | 'bed'
  | 'wardrobe'
  | 'desk'
  | 'chair'
  | 'bookshelf'
  | 'nightstand'
  | 'laptop'
  | 'monitor'
  | 'air_purifier'
  | 'air_conditioner'
  | 'ceiling_fan'
  | 'window'
  | 'door'
  | 'mirror'
  | 'chalkboard'
  | 'lamp'
  | 'wall_art'
  | 'rug'
  | 'router'
  | 'switchboard'
  | 'custom_voxel';

export type WallAttachment =
  | 'none'
  | 'north_z0'
  | 'south_zMax'
  | 'west_x0'
  | 'east_xMax'
  | 'ceiling';

export type MaterialKind =
  | 'wood'
  | 'matte'
  | 'metal'
  | 'fabric'
  | 'glass'
  | 'emissive'
  | 'voxel';

export interface RoomDimensions {
  length: number; // X-axis in feet (default 14)
  width: number;  // Z-axis in feet (default 12)
  height: number; // Y-axis in feet (default 10)
}

export interface RoomObject {
  id: string;
  name: string;
  category: ObjectCategory;
  type: ObjectType;
  position: [number, number, number];   // [centerX, bottomY, centerZ] in feet
  dimensions: [number, number, number]; // [widthX, heightY, depthZ] in feet
  rotation: [number, number, number];   // Euler degrees [rx, ry, rz]
  color: string;
  secondaryColor?: string;
  material: MaterialKind;
  appearance: string;
  interactive: boolean;
  simplified: boolean;
  confidence: number;
  wallAttachment?: WallAttachment;
  metadata?: Record<string, unknown>;
}

export interface RoomArchitecture {
  dimensions: RoomDimensions;
  wallColor: string;
  accentWall: {
    wall: WallAttachment;
    color: string;
    secondaryColor?: string;
    pattern: 'damask_teal' | 'solid' | 'textured';
  };
  floor: {
    color: string;
    secondaryColor: string;
    style: 'marble' | 'wood' | 'tile';
  };
  ceiling: {
    color: string;
    accentColor: string;
    style: 'false_ceiling_blue_white' | 'flat';
  };
  ambientLighting: Array<{
    color: string;
    position: [number, number, number];
    intensity: number;
  }>;
}

export interface ExcludedClutterItem {
  name: string;
  reason: string;
}

export interface RoomScene {
  version: string;
  roomName: string;
  source: 'ai_reconstructed' | 'demo_preset' | 'manual';
  architecture: RoomArchitecture;
  objects: RoomObject[];
  excludedClutter: ExcludedClutterItem[];
  providerInfo?: {
    provider: string;
    model: string;
    analyzedAt: string;
    imageCount: number;
  };
  notes: string[];
}

export type EditorMode = 'normal' | 'edit';
export type CutawayMode = 'auto' | 'open_front' | 'full';
export type CameraPreset = 'isometric' | 'top' | 'desk' | 'bed' | 'shelves';

export interface CameraPreferences {
  position: [number, number, number];
  target: [number, number, number];
  cutawayMode: CutawayMode;
  showCeiling: boolean;
}

/**
 * Future integration contract (Version 2+ architecture hook).
 * Keeps live telemetry cleanly decoupled from the 3D scene data.
 */
export interface DigitalTwinActivityState {
  music: {
    playing: boolean;
    title?: string;
    artist?: string;
  };
  computer: {
    active: boolean;
    idleSeconds: number;
  };
  study: {
    studying: boolean;
    sessionMinutes: number;
  };
  environment: {
    timeOfDay: 'day' | 'evening' | 'night';
  };
}
