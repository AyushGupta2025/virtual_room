import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { AgentProfile, DataNamespace, PendingApproval, ToolExecutionLog } from '../types/agents.js';

export interface ToolDefinition {
  name: string;
  description: string;
  namespace: DataNamespace;
  isStateChanging: boolean;
  isConsequential: boolean;
  parametersSchema: Record<string, unknown>;
}

const FORBIDDEN_FINANCIAL_TOOLS = new Set([
  'bank_transfer',
  'send_payment',
  'withdraw_funds',
  'pay_bill',
  'move_money',
  'execute_shell',
  'raw_sql',
]);

export function logToolExecution(entry: {
  agentId: string;
  toolName: string;
  argumentsSummary: string;
  permissionCheck: ToolExecutionLog['permissionCheck'];
  status: ToolExecutionLog['status'];
  resultSummary: string;
}): ToolExecutionLog {
  const db = getDb();
  const id = `tool_${crypto.randomUUID().slice(0, 10)}`;
  const timestamp = new Date().toISOString();

  db.prepare(`
    INSERT INTO tool_executions (
      id, agent_id, tool_name, arguments_summary, permission_check, status, result_summary, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entry.agentId,
    entry.toolName,
    entry.argumentsSummary.slice(0, 400),
    entry.permissionCheck,
    entry.status,
    entry.resultSummary.slice(0, 500),
    timestamp
  );

  return {
    id,
    agentId: entry.agentId,
    toolName: entry.toolName,
    argumentsSummary: entry.argumentsSummary,
    permissionCheck: entry.permissionCheck,
    status: entry.status,
    resultSummary: entry.resultSummary,
    timestamp,
  };
}

export function listToolExecutions(limit = 60, agentId?: string): ToolExecutionLog[] {
  const db = getDb();
  const rows = agentId
    ? db
        .prepare('SELECT * FROM tool_executions WHERE agent_id = ? ORDER BY timestamp DESC LIMIT ?')
        .all(agentId, limit)
    : db.prepare('SELECT * FROM tool_executions ORDER BY timestamp DESC LIMIT ?').all(limit);

  return rows.map((r) => ({
    id: String(r.id),
    agentId: String(r.agent_id),
    toolName: String(r.tool_name),
    argumentsSummary: String(r.arguments_summary),
    permissionCheck: r.permission_check as ToolExecutionLog['permissionCheck'],
    status: r.status as ToolExecutionLog['status'],
    resultSummary: String(r.result_summary),
    timestamp: String(r.timestamp),
  }));
}

export function createPendingApproval(input: {
  agentId: string;
  executionId?: string | null;
  toolName: string;
  reason: string;
  payload: Record<string, unknown>;
}): PendingApproval {
  const db = getDb();
  const id = `appr_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();
  const payloadJson = JSON.stringify(input.payload);

  db.prepare(`
    INSERT INTO pending_approvals (
      id, agent_id, execution_id, tool_name, reason, payload_json, status, created_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, NULL)
  `).run(
    id,
    input.agentId,
    input.executionId || null,
    input.toolName,
    input.reason,
    payloadJson,
    createdAt
  );

  return {
    id,
    agentId: input.agentId,
    executionId: input.executionId || null,
    toolName: input.toolName,
    reason: input.reason,
    payloadJson,
    status: 'pending',
    createdAt,
    resolvedAt: null,
  };
}

export function listPendingApprovals(status: 'pending' | 'all' = 'pending'): PendingApproval[] {
  const db = getDb();
  const rows =
    status === 'pending'
      ? db
          .prepare("SELECT * FROM pending_approvals WHERE status = 'pending' ORDER BY created_at DESC")
          .all()
      : db.prepare('SELECT * FROM pending_approvals ORDER BY created_at DESC LIMIT 50').all();

  return rows.map((r) => ({
    id: String(r.id),
    agentId: String(r.agent_id),
    executionId: r.execution_id ? String(r.execution_id) : null,
    toolName: String(r.tool_name),
    reason: String(r.reason),
    payloadJson: String(r.payload_json),
    status: r.status as PendingApproval['status'],
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));
}

export function getPendingApproval(id: string): PendingApproval | null {
  const db = getDb();
  const r = db.prepare('SELECT * FROM pending_approvals WHERE id = ?').get(id);
  if (!r) return null;
  return {
    id: String(r.id),
    agentId: String(r.agent_id),
    executionId: r.execution_id ? String(r.execution_id) : null,
    toolName: String(r.tool_name),
    reason: String(r.reason),
    payloadJson: String(r.payload_json),
    status: r.status as PendingApproval['status'],
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  };
}

export function markApprovalResolved(
  id: string,
  status: 'approved' | 'rejected'
): PendingApproval | null {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare('UPDATE pending_approvals SET status = ?, resolved_at = ? WHERE id = ?').run(
    status,
    now,
    id
  );
  return getPendingApproval(id);
}

export function checkToolPermission(
  agent: AgentProfile,
  tool: ToolDefinition,
  options: { bypassApproval?: boolean } = {}
): { allowed: boolean; requiresApproval: boolean; reason?: string } {
  if (FORBIDDEN_FINANCIAL_TOOLS.has(tool.name)) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `Tool "${tool.name}" is permanently prohibited under RoomTwin Version 1 read-only financial & system security policy.`,
    };
  }

  if (agent.operationalStatus === 'paused' || agent.isArchived) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `Agent "${agent.name}" is currently paused or archived.`,
    };
  }

  if (!agent.toolPermissions.includes(tool.name)) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `Agent "${agent.name}" does not have permission to execute tool "${tool.name}".`,
    };
  }

  if (!agent.dataPermissions.includes(tool.namespace)) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `Agent "${agent.name}" lacks data access permission for "${tool.namespace}".`,
    };
  }

  if (options.bypassApproval) {
    return { allowed: true, requiresApproval: false };
  }

  // Autonomy Level checks:
  // Level 1 (Manual): any state-changing or consequential action needs explicit user approval
  if (agent.autonomyLevel === 1 && (tool.isStateChanging || tool.isConsequential)) {
    return {
      allowed: false,
      requiresApproval: true,
      reason: `Agent "${agent.name}" is in Autonomy Level 1 (Manual): approval required for "${tool.name}".`,
    };
  }

  // Level 2 (Supervised): consequential or irreversible actions require approval
  if (agent.autonomyLevel === 2 && tool.isConsequential) {
    return {
      allowed: false,
      requiresApproval: true,
      reason: `Agent "${agent.name}" is in Autonomy Level 2 (Supervised): approval required for consequential action "${tool.name}".`,
    };
  }

  return { allowed: true, requiresApproval: false };
}
