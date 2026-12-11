import { ServerConfig } from '../config/env.js';
import { addAgentMemory, listAgentMemories, listSharedMemoriesForAgent } from './agentMemoryService.js';
import {
  getAllTransactions,
  getFinancialSummary,
  updateTransactionCategory,
} from './financeService.js';
import {
  getDocumentById,
  listDocuments,
  performWebResearch,
  saveKnowledgeDocument,
  searchDocuments,
} from './knowledgeService.js';
import {
  fetchLiveAiNews,
  generateStructuredBriefing,
  getNewsPreferences,
  listStoredNews,
  setNewsArticleSaved,
  updateNewsPreferences,
} from './newsService.js';
import {
  checkToolPermission,
  createPendingApproval,
  logToolExecution,
  ToolDefinition,
} from './permissionService.js';
import {
  createTask,
  deleteTask,
  filterTasks,
  generateDailyPlan,
  generateWeeklyPlan,
  getTasks,
  updateTask,
} from './taskService.js';
import { AgentProfile, AgentTask } from '../types/agents.js';

export interface ToolExecutionContext {
  agent: AgentProfile;
  executionId?: string | null;
  config: ServerConfig;
  bypassApproval?: boolean;
}

export interface ToolExecutionOutcome {
  ok: boolean;
  status: 'success' | 'denied' | 'approval_required' | 'error';
  data?: unknown;
  approvalId?: string;
  message: string;
}

export const TOOL_CATALOG: ToolDefinition[] = [
  // Task Manager
  {
    name: 'create_task',
    description: 'Create and persist a new personal task with optional category, priority, and deadline.',
    namespace: 'tasks',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        category: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        deadline: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task',
    description: 'Edit an existing task title, description, category, priority, or status.',
    namespace: 'tasks',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        category: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled'] },
        deadline: { type: 'string' },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete_task',
    description: 'Permanently delete a task by ID.',
    namespace: 'tasks',
    isStateChanging: true,
    isConsequential: true,
    parametersSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'get_tasks',
    description: 'Retrieve all stored tasks.',
    namespace: 'tasks',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'filter_tasks',
    description: 'Filter tasks by status (pending, in_progress, completed, overdue), category, priority, or search text.',
    namespace: 'tasks',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled', 'overdue'] },
        category: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
        search: { type: 'string' },
      },
    },
  },
  {
    name: 'set_deadline',
    description: 'Set or update a deadline (YYYY-MM-DD) for an existing task.',
    namespace: 'tasks',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, deadline: { type: 'string' } },
      required: ['id', 'deadline'],
    },
  },
  {
    name: 'update_task_status',
    description: 'Update the completion status of a task.',
    namespace: 'tasks',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled'] },
      },
      required: ['id', 'status'],
    },
  },
  {
    name: 'generate_daily_plan',
    description: 'Generate a prioritized daily schedule from stored pending and overdue tasks.',
    namespace: 'tasks',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'generate_weekly_plan',
    description: 'Generate a 7-day weekly plan distributing active tasks by deadline and priority.',
    namespace: 'tasks',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },

  // Finance Manager (Read-only)
  {
    name: 'analyze_finances',
    description: 'Deterministically compute INR total income, expenditure, net cash flow, top categories, and monthly trends.',
    namespace: 'finance',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { month: { type: 'string', description: 'Optional YYYY-MM filter' } },
    },
  },
  {
    name: 'get_transactions',
    description: 'Retrieve imported bank transactions with optional category, month, or review filter.',
    namespace: 'finance',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        month: { type: 'string' },
        category: { type: 'string' },
        needsReviewOnly: { type: 'boolean' },
      },
    },
  },
  {
    name: 'categorize_transaction',
    description: 'Manually assign or correct the category of an imported transaction.',
    namespace: 'finance',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        transactionId: { type: 'string' },
        category: { type: 'string' },
      },
      required: ['transactionId', 'category'],
    },
  },
  {
    name: 'flag_uncertain_transactions',
    description: 'List transactions marked as uncertain/needing review or duplicate.',
    namespace: 'finance',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'compare_monthly_spending',
    description: 'Compare deterministic monthly INR income, expenditure, and net cash flow across imported months.',
    namespace: 'finance',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_recurring_transactions',
    description: 'Identify recurring income and expense merchants across imported statements.',
    namespace: 'finance',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },

  // Research & Knowledge Manager
  {
    name: 'search_documents',
    description: 'Search stored PDFs, text files, and saved notes returning cited passages.',
    namespace: 'knowledge',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { query: { type: 'string' }, limit: { type: 'number' } },
      required: ['query'],
    },
  },
  {
    name: 'list_documents',
    description: 'List all uploaded knowledge documents and saved research notes.',
    namespace: 'knowledge',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'summarize_document',
    description: 'Retrieve a specific document summary and key text excerpt by ID.',
    namespace: 'knowledge',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { documentId: { type: 'string' } },
      required: ['documentId'],
    },
  },
  {
    name: 'save_knowledge_note',
    description: 'Save synthesized research notes or comparison documents to the knowledge base.',
    namespace: 'knowledge',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'web_research',
    description: 'Perform live web research across Wikipedia, Hacker News, arXiv, and Tavily (if configured).',
    namespace: 'knowledge',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
  },

  // AI News & Market Intelligence Manager
  {
    name: 'search_ai_news',
    description: 'Fetch current AI industry news across live RSS feeds, Hugging Face Daily Papers, and HN.',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        days: { type: 'number' },
      },
    },
  },
  {
    name: 'search_company_updates',
    description: 'Search latest AI company updates (OpenAI, Google DeepMind, Anthropic, Meta, NVIDIA, xAI).',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { company: { type: 'string' } },
    },
  },
  {
    name: 'search_ai_model_releases',
    description: 'Search recent AI model releases, benchmarks, and open-weight updates.',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'search_ai_research',
    description: 'Search current AI research papers (arXiv, Hugging Face Daily Papers).',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'search_ai_startups',
    description: 'Search AI startup launches, funding rounds, and acquisitions.',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'search_ai_regulations',
    description: 'Search AI policy, regulations, safety standards, and governance updates.',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
    },
  },
  {
    name: 'compare_ai_developments',
    description: 'Fetch and compare recent developments across multiple AI companies or topics.',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { topics: { type: 'array', items: { type: 'string' } } },
    },
  },
  {
    name: 'generate_daily_briefing',
    description: 'Generate a verified structured Daily AI Briefing with Top 5 headlines and learning notes.',
    namespace: 'news',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'generate_weekly_report',
    description: 'Generate a 7-day Weekly AI Market & Research Report.',
    namespace: 'news',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'save_news_article',
    description: 'Bookmark or unbookmark a news article ID for reference.',
    namespace: 'news',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: { articleId: { type: 'string' }, saved: { type: 'boolean' } },
      required: ['articleId'],
    },
  },
  {
    name: 'get_saved_news',
    description: 'Retrieve bookmarked AI news articles.',
    namespace: 'news',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
  {
    name: 'manage_news_preferences',
    description: 'View or update scheduled briefing time, watchlists, topics, or pause/resume schedule.',
    namespace: 'news',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        briefingTime: { type: 'string' },
        watchlistCompanies: { type: 'array', items: { type: 'string' } },
        topics: { type: 'array', items: { type: 'string' } },
        schedulerPaused: { type: 'boolean' },
      },
    },
  },

  // Agent Memory
  {
    name: 'save_memory',
    description: 'Persist a fact or user preference to this agent’s memory.',
    namespace: 'memory_shared',
    isStateChanging: true,
    isConsequential: false,
    parametersSchema: {
      type: 'object',
      properties: {
        content: { type: 'string' },
        memoryType: { type: 'string', enum: ['fact', 'preference', 'summary', 'shared'] },
      },
      required: ['content'],
    },
  },
  {
    name: 'read_memory',
    description: 'Read this agent’s stored memories and explicitly shared memories.',
    namespace: 'memory_shared',
    isStateChanging: false,
    isConsequential: false,
    parametersSchema: { type: 'object', properties: {} },
  },
];

export function getToolDefinition(name: string): ToolDefinition | undefined {
  return TOOL_CATALOG.find((t) => t.name === name);
}

export function getToolsForAgent(agent: AgentProfile): ToolDefinition[] {
  return TOOL_CATALOG.filter(
    (t) => agent.toolPermissions.includes(t.name) && agent.dataPermissions.includes(t.namespace)
  );
}

export async function executeAgentTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  const toolDef = getToolDefinition(toolName);
  const argsSummary = JSON.stringify(args).slice(0, 350);

  if (!toolDef) {
    logToolExecution({
      agentId: ctx.agent.id,
      toolName,
      argumentsSummary: argsSummary,
      permissionCheck: 'denied',
      status: 'blocked',
      resultSummary: 'Unknown tool requested.',
    });
    return {
      ok: false,
      status: 'denied',
      message: `Tool "${toolName}" does not exist in RoomTwin Tool Registry.`,
    };
  }

  const perm = checkToolPermission(ctx.agent, toolDef, {
    bypassApproval: ctx.bypassApproval,
  });

  if (perm.requiresApproval) {
    const approval = createPendingApproval({
      agentId: ctx.agent.id,
      executionId: ctx.executionId,
      toolName,
      reason: perm.reason || 'Approval required.',
      payload: args,
    });
    logToolExecution({
      agentId: ctx.agent.id,
      toolName,
      argumentsSummary: argsSummary,
      permissionCheck: 'approval_required',
      status: 'pending_approval',
      resultSummary: `Approval queued: ${approval.id}`,
    });
    return {
      ok: false,
      status: 'approval_required',
      approvalId: approval.id,
      message: perm.reason || `Approval required (${approval.id})`,
    };
  }

  if (!perm.allowed) {
    logToolExecution({
      agentId: ctx.agent.id,
      toolName,
      argumentsSummary: argsSummary,
      permissionCheck: 'denied',
      status: 'blocked',
      resultSummary: perm.reason || 'Permission denied.',
    });
    return {
      ok: false,
      status: 'denied',
      message: perm.reason || 'Permission denied.',
    };
  }

  try {
    const data = await runToolImplementation(toolName, args, ctx);
    logToolExecution({
      agentId: ctx.agent.id,
      toolName,
      argumentsSummary: argsSummary,
      permissionCheck: ctx.bypassApproval ? 'approved' : 'allowed',
      status: 'success',
      resultSummary: JSON.stringify(data).slice(0, 350),
    });
    return {
      ok: true,
      status: 'success',
      data,
      message: 'Tool executed successfully.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Tool execution error';
    logToolExecution({
      agentId: ctx.agent.id,
      toolName,
      argumentsSummary: argsSummary,
      permissionCheck: ctx.bypassApproval ? 'approved' : 'allowed',
      status: 'error',
      resultSummary: msg,
    });
    return { ok: false, status: 'error', message: msg };
  }
}

async function runToolImplementation(
  toolName: string,
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<unknown> {
  switch (toolName) {
    case 'create_task':
      return createTask({
        agentId: ctx.agent.id,
        title: String(args.title || 'Untitled Task'),
        description: args.description ? String(args.description) : '',
        category: args.category ? String(args.category) : 'general',
        priority: (args.priority as AgentTask['priority']) || 'medium',
        deadline: args.deadline ? String(args.deadline) : null,
      });

    case 'update_task':
      return updateTask(String(args.id), {
        title: args.title ? String(args.title) : undefined,
        description: args.description ? String(args.description) : undefined,
        category: args.category ? String(args.category) : undefined,
        priority: args.priority as AgentTask['priority'] | undefined,
        status: args.status as AgentTask['status'] | undefined,
        deadline: args.deadline !== undefined ? (args.deadline ? String(args.deadline) : null) : undefined,
      });

    case 'delete_task':
      return { deleted: deleteTask(String(args.id)), id: String(args.id) };

    case 'get_tasks':
      return getTasks();

    case 'filter_tasks':
      return filterTasks({
        status: args.status as AgentTask['status'] | 'overdue' | undefined,
        category: args.category ? String(args.category) : undefined,
        priority: args.priority as AgentTask['priority'] | undefined,
        search: args.search ? String(args.search) : undefined,
      });

    case 'set_deadline':
      return updateTask(String(args.id), { deadline: String(args.deadline) });

    case 'update_task_status':
      return updateTask(String(args.id), { status: args.status as AgentTask['status'] });

    case 'generate_daily_plan':
      return generateDailyPlan();

    case 'generate_weekly_plan':
      return generateWeeklyPlan();

    case 'analyze_finances':
      return getFinancialSummary(args.month ? String(args.month) : undefined);

    case 'get_transactions': {
      let txs = getAllTransactions();
      if (args.month) txs = txs.filter((t) => t.transactionDate.startsWith(String(args.month)));
      if (args.category) {
        txs = txs.filter((t) => t.category.toLowerCase() === String(args.category).toLowerCase());
      }
      if (args.needsReviewOnly) txs = txs.filter((t) => t.needsReview);
      return txs.slice(0, 100);
    }

    case 'categorize_transaction':
      return updateTransactionCategory(String(args.transactionId), String(args.category));

    case 'flag_uncertain_transactions': {
      const all = getAllTransactions();
      return {
        needsReview: all.filter((t) => t.needsReview),
        duplicates: all.filter((t) => t.isDuplicate),
      };
    }

    case 'compare_monthly_spending': {
      const summary = getFinancialSummary();
      return { currency: summary.currency, monthlyTrends: summary.monthlyTrends };
    }

    case 'get_recurring_transactions': {
      const summary = getFinancialSummary();
      return { currency: summary.currency, recurringTransactions: summary.recurringTransactions };
    }

    case 'search_documents':
      return searchDocuments(String(args.query || ''), Number(args.limit || 6));

    case 'list_documents':
      return listDocuments().map((d) => ({
        id: d.id,
        name: d.name,
        documentType: d.documentType,
        summary: d.summary,
        tags: d.tags,
        uploadedAt: d.uploadedAt,
      }));

    case 'summarize_document': {
      const doc = getDocumentById(String(args.documentId));
      if (!doc) throw new Error('Document not found.');
      return {
        id: doc.id,
        name: doc.name,
        documentType: doc.documentType,
        summary: doc.summary,
        excerpt: doc.contentText.slice(0, 1800),
      };
    }

    case 'save_knowledge_note':
      return saveKnowledgeDocument({
        name: String(args.title || 'Research Note'),
        documentType: 'research_note',
        contentText: String(args.content || ''),
        tags: Array.isArray(args.tags) ? args.tags.map(String) : ['research'],
      });

    case 'web_research':
      return performWebResearch(String(args.query || ''), ctx.config);

    case 'search_ai_news':
      return fetchLiveAiNews({
        query: args.query ? String(args.query) : undefined,
        days: Number(args.days || 7),
        config: ctx.config,
      });

    case 'search_company_updates':
      return fetchLiveAiNews({
        query: args.company ? String(args.company) : 'OpenAI Google DeepMind Anthropic NVIDIA',
        category: 'companies',
        days: 7,
        config: ctx.config,
      });

    case 'search_ai_model_releases':
      return fetchLiveAiNews({
        query: args.query ? String(args.query) : 'model release LLM benchmark',
        category: 'models',
        days: 7,
        config: ctx.config,
      });

    case 'search_ai_research':
      return fetchLiveAiNews({
        query: args.query ? String(args.query) : undefined,
        category: 'research',
        days: 7,
        config: ctx.config,
      });

    case 'search_ai_startups':
      return fetchLiveAiNews({
        query: args.query ? String(args.query) : 'funding startup acquisition',
        category: 'startups',
        days: 7,
        config: ctx.config,
      });

    case 'search_ai_regulations':
      return fetchLiveAiNews({
        query: args.query ? String(args.query) : 'regulation policy safety',
        category: 'regulations',
        days: 14,
        config: ctx.config,
      });

    case 'compare_ai_developments': {
      const topics = Array.isArray(args.topics) ? args.topics.map(String) : ['OpenAI', 'Google', 'Anthropic'];
      const results = await Promise.all(
        topics.slice(0, 4).map(async (topic) => ({
          topic,
          articles: (await fetchLiveAiNews({ query: topic, days: 7, config: ctx.config })).articles.slice(0, 4),
        }))
      );
      return { topics, results };
    }

    case 'generate_daily_briefing':
      return generateStructuredBriefing('daily', ctx.config);

    case 'generate_weekly_report':
      return generateStructuredBriefing('weekly', ctx.config);

    case 'save_news_article':
      return setNewsArticleSaved(String(args.articleId), args.saved !== false);

    case 'get_saved_news':
      return listStoredNews({ savedOnly: true });

    case 'manage_news_preferences':
      if (
        args.briefingTime ||
        args.watchlistCompanies ||
        args.topics ||
        args.schedulerPaused !== undefined
      ) {
        return updateNewsPreferences({
          briefingTime: args.briefingTime ? String(args.briefingTime) : undefined,
          watchlistCompanies: Array.isArray(args.watchlistCompanies)
            ? args.watchlistCompanies.map(String)
            : undefined,
          topics: Array.isArray(args.topics) ? args.topics.map(String) : undefined,
          schedulerPaused:
            args.schedulerPaused !== undefined ? Boolean(args.schedulerPaused) : undefined,
        });
      }
      return getNewsPreferences();

    case 'save_memory':
      return addAgentMemory({
        agentId: ctx.agent.id,
        memoryType: (args.memoryType as 'fact' | 'preference' | 'summary' | 'shared') || 'fact',
        content: String(args.content || ''),
      });

    case 'read_memory':
      return {
        own: listAgentMemories(ctx.agent.id, ctx.agent.id),
        shared: listSharedMemoriesForAgent(ctx.agent.id),
      };

    default:
      throw new Error(`No handler for tool "${toolName}".`);
  }
}
