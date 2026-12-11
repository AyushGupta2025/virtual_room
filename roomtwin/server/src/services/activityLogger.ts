import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import {
  AgentChatMessage,
  AgentExecution,
  AmbientActivityLog,
  VisualState,
} from '../types/agents.js';

export function startAgentExecution(input: {
  agentId: string;
  request: string;
  orchestratorRunId?: string | null;
  collaboratingAgentIds?: string[];
}): AgentExecution {
  const db = getDb();
  const id = `exec_${crypto.randomUUID().slice(0, 10)}`;
  const startTime = new Date().toISOString();

  db.prepare(`
    INSERT INTO agent_executions (
      id, agent_id, orchestrator_run_id, collaborating_agent_ids, request,
      execution_status, start_time, end_time, result, error, tools_used
    ) VALUES (?, ?, ?, ?, ?, 'running', ?, NULL, NULL, NULL, '[]')
  `).run(
    id,
    input.agentId,
    input.orchestratorRunId || null,
    JSON.stringify(input.collaboratingAgentIds || []),
    input.request.slice(0, 2000),
    startTime
  );

  return {
    id,
    agentId: input.agentId,
    orchestratorRunId: input.orchestratorRunId || null,
    collaboratingAgentIds: input.collaboratingAgentIds || [],
    request: input.request,
    executionStatus: 'running',
    startTime,
    endTime: null,
    result: null,
    error: null,
    toolsUsed: [],
  };
}

export function finishAgentExecution(
  id: string,
  patch: {
    executionStatus: AgentExecution['executionStatus'];
    result?: string | null;
    error?: string | null;
    toolsUsed?: string[];
    collaboratingAgentIds?: string[];
  }
): void {
  const db = getDb();
  const endTime = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM agent_executions WHERE id = ?').get(id);
  if (!existing) return;

  db.prepare(`
    UPDATE agent_executions
    SET execution_status = ?,
        end_time = ?,
        result = ?,
        error = ?,
        tools_used = ?,
        collaborating_agent_ids = COALESCE(?, collaborating_agent_ids)
    WHERE id = ?
  `).run(
    patch.executionStatus,
    endTime,
    patch.result !== undefined ? patch.result : existing.result,
    patch.error !== undefined ? patch.error : existing.error,
    JSON.stringify(patch.toolsUsed || []),
    patch.collaboratingAgentIds ? JSON.stringify(patch.collaboratingAgentIds) : null,
    id
  );
}

export function listExecutions(limit = 50, agentId?: string): AgentExecution[] {
  const db = getDb();
  const rows = agentId
    ? db
        .prepare('SELECT * FROM agent_executions WHERE agent_id = ? ORDER BY start_time DESC LIMIT ?')
        .all(agentId, limit)
    : db.prepare('SELECT * FROM agent_executions ORDER BY start_time DESC LIMIT ?').all(limit);

  return rows.map((r) => {
    let collab: string[] = [];
    let tools: string[] = [];
    try {
      collab = JSON.parse(String(r.collaborating_agent_ids || '[]')) as string[];
    } catch {
      collab = [];
    }
    try {
      tools = JSON.parse(String(r.tools_used || '[]')) as string[];
    } catch {
      tools = [];
    }
    return {
      id: String(r.id),
      agentId: String(r.agent_id),
      orchestratorRunId: r.orchestrator_run_id ? String(r.orchestrator_run_id) : null,
      collaboratingAgentIds: collab,
      request: String(r.request),
      executionStatus: r.execution_status as AgentExecution['executionStatus'],
      startTime: String(r.start_time),
      endTime: r.end_time ? String(r.end_time) : null,
      result: r.result ? String(r.result) : null,
      error: r.error ? String(r.error) : null,
      toolsUsed: tools,
    };
  });
}

export function recordAmbientActivity(input: {
  agentId: string;
  activityType: VisualState;
  location: string;
}): AmbientActivityLog {
  const db = getDb();
  const now = new Date().toISOString();

  // Close previous active ambient log for this agent
  db.prepare(`
    UPDATE ambient_activities
    SET end_time = ?, activity_status = 'completed'
    WHERE agent_id = ? AND activity_status = 'active'
  `).run(now, input.agentId);

  const id = `amb_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO ambient_activities (id, agent_id, activity_type, location, start_time, end_time, activity_status)
    VALUES (?, ?, ?, ?, ?, NULL, 'active')
  `).run(id, input.agentId, input.activityType, input.location, now);

  return {
    id,
    agentId: input.agentId,
    activityType: input.activityType,
    location: input.location,
    startTime: now,
    endTime: null,
    activityStatus: 'active',
  };
}

export function listAmbientActivities(limit = 40, agentId?: string): AmbientActivityLog[] {
  const db = getDb();
  const rows = agentId
    ? db
        .prepare('SELECT * FROM ambient_activities WHERE agent_id = ? ORDER BY start_time DESC LIMIT ?')
        .all(agentId, limit)
    : db.prepare('SELECT * FROM ambient_activities ORDER BY start_time DESC LIMIT ?').all(limit);

  return rows.map((r) => ({
    id: String(r.id),
    agentId: String(r.agent_id),
    activityType: r.activity_type as VisualState,
    location: String(r.location),
    startTime: String(r.start_time),
    endTime: r.end_time ? String(r.end_time) : null,
    activityStatus: r.activity_status as AmbientActivityLog['activityStatus'],
  }));
}

export function appendChatMessage(input: {
  channelId: string;
  role: 'user' | 'assistant' | 'system';
  agentId?: string | null;
  content: string;
  metadata?: Record<string, unknown>;
}): AgentChatMessage {
  const db = getDb();
  const id = `msg_${crypto.randomUUID().slice(0, 10)}`;
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO agent_messages (id, channel_id, role, agent_id, content, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.channelId,
    input.role,
    input.agentId || null,
    input.content,
    JSON.stringify(input.metadata || {}),
    createdAt
  );

  return {
    id,
    channelId: input.channelId,
    role: input.role,
    agentId: input.agentId || null,
    content: input.content,
    metadata: input.metadata || {},
    createdAt,
  };
}

export function listChatMessages(channelId: string, limit = 60): AgentChatMessage[] {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT * FROM (SELECT * FROM agent_messages WHERE channel_id = ? ORDER BY created_at DESC LIMIT ?) ORDER BY created_at ASC'
    )
    .all(channelId, limit);

  return rows.map((r) => {
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(String(r.metadata || '{}')) as Record<string, unknown>;
    } catch {
      meta = {};
    }
    return {
      id: String(r.id),
      channelId: String(r.channel_id),
      role: r.role as AgentChatMessage['role'],
      agentId: r.agent_id ? String(r.agent_id) : null,
      content: String(r.content),
      metadata: meta,
      createdAt: String(r.created_at),
    };
  });
}
