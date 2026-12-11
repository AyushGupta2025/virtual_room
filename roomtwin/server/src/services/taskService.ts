import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { AgentTask } from '../types/agents.js';

function mapTaskRow(r: Record<string, unknown>): AgentTask {
  return {
    id: String(r.id),
    agentId: String(r.agent_id),
    title: String(r.title),
    description: String(r.description || ''),
    category: String(r.category || 'general'),
    priority: (r.priority as AgentTask['priority']) || 'medium',
    status: (r.status as AgentTask['status']) || 'pending',
    deadline: r.deadline ? String(r.deadline) : null,
    scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
    completedAt: r.completed_at ? String(r.completed_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

const PRIORITY_WEIGHT: Record<AgentTask['priority'], number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function createTask(input: {
  agentId?: string;
  title: string;
  description?: string;
  category?: string;
  priority?: AgentTask['priority'];
  deadline?: string | null;
  scheduledAt?: string | null;
}): AgentTask {
  const db = getDb();
  const id = `task_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const agentId = input.agentId || 'agent_tasks';

  db.prepare(`
    INSERT INTO agent_tasks (
      id, agent_id, title, description, category, priority, status,
      deadline, scheduled_at, completed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, NULL, ?, ?)
  `).run(
    id,
    agentId,
    input.title.trim(),
    (input.description || '').trim(),
    (input.category || 'general').trim().toLowerCase(),
    input.priority || 'medium',
    input.deadline || null,
    input.scheduledAt || null,
    now,
    now
  );

  return getTaskById(id)!;
}

export function getTaskById(id: string): AgentTask | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(id);
  return row ? mapTaskRow(row) : null;
}

export function getTasks(agentId?: string): AgentTask[] {
  const db = getDb();
  const rows = agentId
    ? db.prepare('SELECT * FROM agent_tasks WHERE agent_id = ? ORDER BY created_at DESC').all(agentId)
    : db.prepare('SELECT * FROM agent_tasks ORDER BY created_at DESC').all();
  return rows.map(mapTaskRow);
}

export function filterTasks(filters: {
  agentId?: string;
  status?: AgentTask['status'] | 'overdue';
  category?: string;
  priority?: AgentTask['priority'];
  search?: string;
}): AgentTask[] {
  const all = getTasks(filters.agentId);
  const todayIso = new Date().toISOString().slice(0, 10);

  return all.filter((t) => {
    if (filters.status === 'overdue') {
      if (t.status === 'completed' || t.status === 'cancelled') return false;
      if (!t.deadline || t.deadline >= todayIso) return false;
    } else if (filters.status && t.status !== filters.status) {
      return false;
    }
    if (filters.category && t.category.toLowerCase() !== filters.category.toLowerCase()) {
      return false;
    }
    if (filters.priority && t.priority !== filters.priority) {
      return false;
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      if (
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !t.category.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });
}

export function updateTask(
  id: string,
  patch: Partial<{
    title: string;
    description: string;
    category: string;
    priority: AgentTask['priority'];
    status: AgentTask['status'];
    deadline: string | null;
    scheduledAt: string | null;
  }>
): AgentTask | null {
  const existing = getTaskById(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const nextStatus = patch.status ?? existing.status;
  const completedAt =
    nextStatus === 'completed' && !existing.completedAt
      ? now
      : nextStatus !== 'completed'
      ? null
      : existing.completedAt;

  db.prepare(`
    UPDATE agent_tasks
    SET title = ?, description = ?, category = ?, priority = ?, status = ?,
        deadline = ?, scheduled_at = ?, completed_at = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.title?.trim() ?? existing.title,
    patch.description?.trim() ?? existing.description,
    patch.category?.trim().toLowerCase() ?? existing.category,
    patch.priority ?? existing.priority,
    nextStatus,
    patch.deadline !== undefined ? patch.deadline : existing.deadline,
    patch.scheduledAt !== undefined ? patch.scheduledAt : existing.scheduledAt,
    completedAt,
    now,
    id
  );

  return getTaskById(id);
}

export function deleteTask(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM agent_tasks WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function generateDailyPlan(agentId?: string) {
  const all = getTasks(agentId);
  const today = new Date().toISOString().slice(0, 10);
  const active = all.filter((t) => t.status === 'pending' || t.status === 'in_progress');
  const overdue = active.filter((t) => t.deadline && t.deadline < today);

  const sorted = [...active].sort((a, b) => {
    const aOverdue = a.deadline && a.deadline < today ? 1 : 0;
    const bOverdue = b.deadline && b.deadline < today ? 1 : 0;
    if (aOverdue !== bOverdue) return bOverdue - aOverdue;
    const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (pDiff !== 0) return pDiff;
    return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
  });

  const slots = [
    '09:00 - 10:30',
    '11:00 - 12:30',
    '14:00 - 15:30',
    '16:00 - 17:30',
    '19:00 - 20:30',
  ];

  const schedule = sorted.slice(0, slots.length).map((task, idx) => ({
    slot: slots[idx],
    taskId: task.id,
    title: task.title,
    priority: task.priority,
    category: task.category,
    deadline: task.deadline,
    isOverdue: Boolean(task.deadline && task.deadline < today),
  }));

  return {
    date: today,
    totalPending: active.length,
    overdueCount: overdue.length,
    completedToday: all.filter(
      (t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === today
    ).length,
    schedule,
    backlogCount: Math.max(0, sorted.length - slots.length),
  };
}

export function generateWeeklyPlan(agentId?: string) {
  const all = getTasks(agentId);
  const active = all.filter((t) => t.status === 'pending' || t.status === 'in_progress');
  const sorted = [...active].sort((a, b) => {
    const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (pDiff !== 0) return pDiff;
    return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
  });

  const days: Array<{ date: string; dayName: string; tasks: AgentTask[] }> = [];
  const base = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    days.push({
      date: d.toISOString().slice(0, 10),
      dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
      tasks: [],
    });
  }

  for (const task of sorted) {
    const deadlinePrefix = task.deadline ? task.deadline.slice(0, 10) : null;
    const matchingDay = deadlinePrefix
      ? days.find((d) => d.date === deadlinePrefix)
      : undefined;
    if (matchingDay) {
      matchingDay.tasks.push(task);
    } else {
      // Distribute across days with fewest tasks (max 3/day)
      const target = [...days].sort((a, b) => a.tasks.length - b.tasks.length)[0];
      target.tasks.push(task);
    }
  }

  return {
    weekStarting: days[0].date,
    totalActiveTasks: active.length,
    days,
  };
}
