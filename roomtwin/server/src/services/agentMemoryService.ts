import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { AgentMemoryItem } from '../types/agents.js';

function mapMemoryRow(row: Record<string, unknown>): AgentMemoryItem {
  let shared: string[] = [];
  try {
    shared = JSON.parse(String(row.shared_with_agents || '[]')) as string[];
  } catch {
    shared = [];
  }
  return {
    id: String(row.id),
    agentId: String(row.agent_id),
    memoryType: (row.memory_type as AgentMemoryItem['memoryType']) || 'fact',
    content: String(row.content),
    sharedWithAgents: shared,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listAgentMemories(
  targetAgentId: string,
  requestingAgentId?: string
): AgentMemoryItem[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM agent_memory WHERE agent_id = ? ORDER BY updated_at DESC')
    .all(targetAgentId);

  const items = rows.map(mapMemoryRow);
  if (!requestingAgentId || requestingAgentId === targetAgentId) {
    return items;
  }

  // Strict data isolation: only return memories explicitly shared with requestingAgentId or '*'
  return items.filter(
    (m) =>
      m.memoryType === 'shared' &&
      (m.sharedWithAgents.includes(requestingAgentId) || m.sharedWithAgents.includes('*'))
  );
}

export function listSharedMemoriesForAgent(requestingAgentId: string): AgentMemoryItem[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM agent_memory WHERE memory_type = 'shared' ORDER BY updated_at DESC")
    .all();
  return rows
    .map(mapMemoryRow)
    .filter(
      (m) =>
        m.agentId === requestingAgentId ||
        m.sharedWithAgents.includes(requestingAgentId) ||
        m.sharedWithAgents.includes('*')
    );
}

export function addAgentMemory(input: {
  agentId: string;
  memoryType?: AgentMemoryItem['memoryType'];
  content: string;
  sharedWithAgents?: string[];
}): AgentMemoryItem {
  const db = getDb();
  const id = `mem_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const memType = input.memoryType || 'fact';
  const shared = memType === 'shared' ? input.sharedWithAgents || [] : [];

  db.prepare(`
    INSERT INTO agent_memory (id, agent_id, memory_type, content, shared_with_agents, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, input.agentId, memType, input.content.trim(), JSON.stringify(shared), now, now);

  const row = db.prepare('SELECT * FROM agent_memory WHERE id = ?').get(id)!;
  return mapMemoryRow(row);
}

export function updateAgentMemory(
  id: string,
  patch: { content?: string; memoryType?: AgentMemoryItem['memoryType']; sharedWithAgents?: string[] }
): AgentMemoryItem | null {
  const db = getDb();
  const existingRow = db.prepare('SELECT * FROM agent_memory WHERE id = ?').get(id);
  if (!existingRow) return null;
  const existing = mapMemoryRow(existingRow);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE agent_memory
    SET content = ?, memory_type = ?, shared_with_agents = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.content?.trim() ?? existing.content,
    patch.memoryType ?? existing.memoryType,
    JSON.stringify(patch.sharedWithAgents ?? existing.sharedWithAgents),
    now,
    id
  );

  const updated = db.prepare('SELECT * FROM agent_memory WHERE id = ?').get(id)!;
  return mapMemoryRow(updated);
}

export function deleteAgentMemory(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM agent_memory WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}
