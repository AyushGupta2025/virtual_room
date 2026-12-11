import crypto from 'node:crypto';
import fs from 'node:fs';
import { getDb } from '../db/database.js';
import {
  AgentAutonomySettings,
  AgentProfile,
  AutonomyLevel,
  CharacterAsset,
  DataNamespace,
  GeminiModelTier,
  OperationalStatus,
  RoomPositionConfig,
  VisualState,
} from '../types/agents.js';

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapAssetRow(row: Record<string, unknown>): CharacterAsset {
  return {
    id: String(row.id),
    name: String(row.name),
    assetType: (row.asset_type as CharacterAsset['assetType']) || 'sprite_2d_pair',
    frontFilePath: String(row.front_file_path),
    backFilePath: row.back_file_path ? String(row.back_file_path) : null,
    associatedAgentId: row.associated_agent_id ? String(row.associated_agent_id) : null,
    animationConfig: parseJson(row.animation_config, {
      heightFt: 4.5,
      bobAmplitude: 0.08,
      walkSpeed: 2.5,
      supportedStates: ['walking', 'sitting', 'sleeping', 'reading', 'typing', 'exercising', 'stretching', 'inspecting', 'interacting', 'relaxing'],
    }),
    metadata: parseJson(row.metadata, {}),
    createdAt: String(row.created_at),
  };
}

function mapAgentRow(row: Record<string, unknown>): AgentProfile {
  return {
    id: String(row.id),
    name: String(row.name),
    role: String(row.role),
    description: String(row.description),
    characterAssetId: String(row.character_asset_id),
    systemInstructions: String(row.system_instructions),
    responsibilities: parseJson<string[]>(row.responsibilities, []),
    toolPermissions: parseJson<string[]>(row.tool_permissions, []),
    dataPermissions: parseJson<DataNamespace[]>(row.data_permissions, []),
    autonomyLevel: (Number(row.autonomy_level) as AutonomyLevel) || 2,
    autonomySettings: parseJson<AgentAutonomySettings>(row.autonomy_settings, {
      ambientEnabled: true,
      preferredActivities: ['relaxing', 'walking', 'reading'],
      workLocationAnchor: 'desk_workstation_2',
    }),
    modelTier:
      row.model_tier === 'fast' || row.model_tier === 'reasoning' ? row.model_tier : 'default',
    modelOverride: row.model_override ? String(row.model_override) : null,
    operationalStatus: (row.operational_status as OperationalStatus) || 'idle',
    visualState: (row.visual_state as VisualState) || 'relaxing',
    currentActivity: String(row.current_activity || 'Idle in room'),
    currentTask: row.current_task ? String(row.current_task) : null,
    roomPosition: parseJson<RoomPositionConfig>(row.room_position, {
      x: 4.5,
      y: 0,
      z: 5.5,
      facingDeg: 0,
      locked: false,
    }),
    isArchived: Boolean(row.is_archived),
    isSystemDefault: Boolean(row.is_system_default),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listCharacterAssets(): CharacterAsset[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM character_assets ORDER BY created_at ASC').all();
  return rows.map(mapAssetRow);
}

export function getCharacterAsset(id: string): CharacterAsset | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM character_assets WHERE id = ?').get(id);
  return row ? mapAssetRow(row) : null;
}

export function createCharacterAsset(input: {
  name: string;
  frontFilePath: string;
  backFilePath?: string | null;
  heightFt?: number;
  metadata?: Record<string, unknown>;
}): CharacterAsset {
  const db = getDb();
  const id = `char_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const animConfig = {
    heightFt: input.heightFt || 4.6,
    bobAmplitude: 0.08,
    walkSpeed: 2.5,
    supportedStates: [
      'walking',
      'sitting',
      'sleeping',
      'reading',
      'typing',
      'exercising',
      'stretching',
      'inspecting',
      'interacting',
      'relaxing',
    ],
  };

  db.prepare(`
    INSERT INTO character_assets (
      id, name, asset_type, front_file_path, back_file_path,
      associated_agent_id, animation_config, metadata, created_at
    ) VALUES (?, ?, 'sprite_2d_pair', ?, ?, NULL, ?, ?, ?)
  `).run(
    id,
    input.name,
    input.frontFilePath,
    input.backFilePath || null,
    JSON.stringify(animConfig),
    JSON.stringify(input.metadata || { source: 'user_uploaded' }),
    now
  );

  return getCharacterAsset(id)!;
}

export function updateCharacterAsset(
  id: string,
  patch: { name?: string; heightFt?: number; associatedAgentId?: string | null }
): CharacterAsset | null {
  const existing = getCharacterAsset(id);
  if (!existing) return null;
  const db = getDb();
  const nextAnim = {
    ...existing.animationConfig,
    ...(patch.heightFt ? { heightFt: patch.heightFt } : {}),
  };

  db.prepare(`
    UPDATE character_assets
    SET name = ?, associated_agent_id = ?, animation_config = ?
    WHERE id = ?
  `).run(
    patch.name ?? existing.name,
    patch.associatedAgentId !== undefined ? patch.associatedAgentId : existing.associatedAgentId,
    JSON.stringify(nextAnim),
    id
  );
  return getCharacterAsset(id);
}

export function listAgents(includeArchived = false): AgentProfile[] {
  const db = getDb();
  const rows = includeArchived
    ? db.prepare('SELECT * FROM agents ORDER BY is_system_default DESC, created_at ASC').all()
    : db
        .prepare(
          'SELECT * FROM agents WHERE is_archived = 0 ORDER BY is_system_default DESC, created_at ASC'
        )
        .all();
  return rows.map(mapAgentRow);
}

export function getAgent(id: string): AgentProfile | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
  return row ? mapAgentRow(row) : null;
}

export interface CreateAgentInput {
  name: string;
  role: string;
  description: string;
  characterAssetId: string;
  systemInstructions: string;
  responsibilities?: string[];
  toolPermissions?: string[];
  dataPermissions?: DataNamespace[];
  autonomyLevel?: AutonomyLevel;
  autonomySettings?: Partial<AgentAutonomySettings>;
  modelTier?: GeminiModelTier;
  modelOverride?: string | null;
  roomPosition?: Partial<RoomPositionConfig>;
}

export function createAgent(input: CreateAgentInput): AgentProfile {
  const db = getDb();
  const id = `agent_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  const asset = getCharacterAsset(input.characterAssetId) || listCharacterAssets()[0];
  if (!asset) {
    throw new Error('No character asset available to assign to the new agent.');
  }

  const autonomySettings: AgentAutonomySettings = {
    ambientEnabled: input.autonomySettings?.ambientEnabled ?? true,
    preferredActivities: input.autonomySettings?.preferredActivities ?? [
      'walking',
      'reading',
      'relaxing',
      'stretching',
    ],
    workLocationAnchor: input.autonomySettings?.workLocationAnchor ?? 'desk_workstation_2',
  };

  const roomPosition: RoomPositionConfig = {
    x: input.roomPosition?.x ?? 4.2,
    y: input.roomPosition?.y ?? 0,
    z: input.roomPosition?.z ?? 5.5,
    facingDeg: input.roomPosition?.facingDeg ?? 0,
    locked: input.roomPosition?.locked ?? false,
    preferredAnchor: input.roomPosition?.preferredAnchor,
  };

  db.prepare(`
    INSERT INTO agents (
      id, name, role, description, character_asset_id, system_instructions,
      responsibilities, tool_permissions, data_permissions, autonomy_level,
      autonomy_settings, model_tier, model_override, operational_status, visual_state, current_activity,
      current_task, room_position, is_archived, is_system_default, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'idle', 'relaxing', 'Entered the room', NULL, ?, 0, 0, ?, ?)
  `).run(
    id,
    input.name.trim(),
    input.role.trim(),
    input.description.trim(),
    asset.id,
    input.systemInstructions.trim(),
    JSON.stringify(input.responsibilities || []),
    JSON.stringify(input.toolPermissions || ['save_memory', 'read_memory']),
    JSON.stringify(input.dataPermissions || ['room', 'memory_shared']),
    input.autonomyLevel || 2,
    JSON.stringify(autonomySettings),
    input.modelTier || 'default',
    input.modelOverride || null,
    JSON.stringify(roomPosition),
    now,
    now
  );

  return getAgent(id)!;
}

export function updateAgent(
  id: string,
  patch: Partial<{
    name: string;
    role: string;
    description: string;
    characterAssetId: string;
    systemInstructions: string;
    responsibilities: string[];
    toolPermissions: string[];
    dataPermissions: DataNamespace[];
    autonomyLevel: AutonomyLevel;
    autonomySettings: AgentAutonomySettings;
    modelTier: GeminiModelTier;
    modelOverride: string | null;
    operationalStatus: OperationalStatus;
    visualState: VisualState;
    currentActivity: string;
    currentTask: string | null;
    roomPosition: RoomPositionConfig;
    isArchived: boolean;
  }>
): AgentProfile | null {
  const existing = getAgent(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE agents SET
      name = ?,
      role = ?,
      description = ?,
      character_asset_id = ?,
      system_instructions = ?,
      responsibilities = ?,
      tool_permissions = ?,
      data_permissions = ?,
      autonomy_level = ?,
      autonomy_settings = ?,
      model_tier = ?,
      model_override = ?,
      operational_status = ?,
      visual_state = ?,
      current_activity = ?,
      current_task = ?,
      room_position = ?,
      is_archived = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    patch.name ?? existing.name,
    patch.role ?? existing.role,
    patch.description ?? existing.description,
    patch.characterAssetId ?? existing.characterAssetId,
    patch.systemInstructions ?? existing.systemInstructions,
    JSON.stringify(patch.responsibilities ?? existing.responsibilities),
    JSON.stringify(patch.toolPermissions ?? existing.toolPermissions),
    JSON.stringify(patch.dataPermissions ?? existing.dataPermissions),
    patch.autonomyLevel ?? existing.autonomyLevel,
    JSON.stringify(patch.autonomySettings ?? existing.autonomySettings),
    patch.modelTier ?? existing.modelTier,
    patch.modelOverride !== undefined ? patch.modelOverride : existing.modelOverride,
    patch.operationalStatus ?? existing.operationalStatus,
    patch.visualState ?? existing.visualState,
    patch.currentActivity ?? existing.currentActivity,
    patch.currentTask !== undefined ? patch.currentTask : existing.currentTask,
    JSON.stringify(patch.roomPosition ?? existing.roomPosition),
    patch.isArchived !== undefined ? (patch.isArchived ? 1 : 0) : existing.isArchived ? 1 : 0,
    now,
    id
  );

  return getAgent(id);
}

export function deleteAgent(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM agents WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getCharacterImageFile(
  assetId: string,
  view: 'front' | 'back'
): { filePath: string; mimeType: string } | null {
  const asset = getCharacterAsset(assetId);
  if (!asset) return null;
  const targetPath =
    view === 'back' && asset.backFilePath ? asset.backFilePath : asset.frontFilePath;
  if (!targetPath || !fs.existsSync(targetPath)) return null;
  const lower = targetPath.toLowerCase();
  const mimeType = lower.endsWith('.jpg') || lower.endsWith('.jpeg')
    ? 'image/jpeg'
    : lower.endsWith('.webp')
    ? 'image/webp'
    : 'image/png';
  return { filePath: targetPath, mimeType };
}
