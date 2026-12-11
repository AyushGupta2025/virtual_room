import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { ServerConfig } from '../config/env.js';
import {
  appendChatMessage,
  listAmbientActivities,
  listChatMessages,
  listExecutions,
  recordAmbientActivity,
} from '../services/activityLogger.js';
import {
  addAgentMemory,
  deleteAgentMemory,
  listAgentMemories,
  updateAgentMemory,
} from '../services/agentMemoryService.js';
import {
  createAgent,
  createCharacterAsset,
  deleteAgent,
  getAgent,
  getCharacterImageFile,
  listAgents,
  listCharacterAssets,
  updateAgent,
  updateCharacterAsset,
} from '../services/agentRegistry.js';
import { interpretCustomAgentPrompt, runAgentTurn } from '../services/agentRuntime.js';
import {
  clearAllTransactions,
  deleteTransactionsBySource,
  getFinancialSummary,
  importBankStatement,
  updateTransactionCategory,
} from '../services/financeService.js';
import {
  deleteDocument,
  ingestDocumentFile,
  listDocuments,
  saveKnowledgeDocument,
  searchDocuments,
} from '../services/knowledgeService.js';
import {
  fetchLiveAiNews,
  generateStructuredBriefing,
  getNewsPreferences,
  listBriefings,
  listStoredNews,
  setNewsArticleSaved,
  updateNewsPreferences,
} from '../services/newsService.js';
import { runOrchestratorCommand } from '../services/orchestrator.js';
import {
  getPendingApproval,
  listPendingApprovals,
  listToolExecutions,
  markApprovalResolved,
} from '../services/permissionService.js';
import {
  createTask,
  deleteTask,
  generateDailyPlan,
  generateWeeklyPlan,
  getTasks,
  updateTask,
} from '../services/taskService.js';
import { executeAgentTool, TOOL_CATALOG } from '../services/toolRegistry.js';
import {
  discoverGeminiModels,
  getGeminiUsageSummary,
  listQueuedTasks,
  resolveGeminiModel,
  resumeGeminiQuota,
  updateAIEngineSettings,
  updateQueuedTaskStatus,
} from '../services/geminiService.js';
import { VisualState } from '../types/agents.js';

export function createAgentRouter(config: ServerConfig): express.Router {
  const router = express.Router();

  const fileUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024, files: 4 },
  });

  // --- Character Assets ---
  router.get('/character-assets', (_req, res) => {
    res.json({ assets: listCharacterAssets() });
  });

  router.get('/character-assets/:id/image/:view', (req, res) => {
    const view = req.params.view === 'back' ? 'back' : 'front';
    const file = getCharacterImageFile(req.params.id, view);
    if (!file) {
      res.status(404).json({ error: 'Character sprite image not found.' });
      return;
    }
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    fs.createReadStream(file.filePath).pipe(res);
  });

  // Serve user-supplied 8-bit thinking cloud asset from agent_chars
  router.get('/room-props/thinking-cloud', (_req, res) => {
    const cloudPath = path.join(
      config.agentCharsDir,
      'Gemini_Generated_Image_3hd6xp3hd6xp3hd6.png'
    );
    if (!fs.existsSync(cloudPath)) {
      res.status(404).json({ error: 'Thinking cloud asset not found.' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    fs.createReadStream(cloudPath).pipe(res);
  });

  // Serve user-supplied 8-bit sleeping Zzz sprite asset from agent_chars
  router.get('/room-props/zzz', (_req, res) => {
    const zzzPath = path.join(
      config.agentCharsDir,
      'Gemini_Generated_Image_v23b7yv23b7yv23b.png'
    );
    if (!fs.existsSync(zzzPath)) {
      res.status(404).json({ error: 'Sleeping Zzz asset not found.' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    fs.createReadStream(zzzPath).pipe(res);
  });

  router.post(
    '/character-assets/upload',
    fileUpload.fields([
      { name: 'front', maxCount: 1 },
      { name: 'back', maxCount: 1 },
    ]),
    (req, res) => {
      try {
        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const frontFile = files?.front?.[0];
        if (!frontFile) {
          res.status(400).json({ error: 'Front sprite image is required.' });
          return;
        }
        const backFile = files?.back?.[0];
        const dir = path.join(config.dataDir, 'uploads', 'characters');
        fs.mkdirSync(dir, { recursive: true });

        const uid = crypto.randomUUID().slice(0, 8);
        const frontExt = path.extname(frontFile.originalname) || '.png';
        const frontPath = path.join(dir, `${uid}_front${frontExt}`);
        fs.writeFileSync(frontPath, frontFile.buffer);

        let backPath: string | null = null;
        if (backFile) {
          const backExt = path.extname(backFile.originalname) || '.png';
          backPath = path.join(dir, `${uid}_back${backExt}`);
          fs.writeFileSync(backPath, backFile.buffer);
        }

        const asset = createCharacterAsset({
          name: String(req.body?.name || frontFile.originalname.replace(/\.[^.]+$/, '')),
          frontFilePath: frontPath,
          backFilePath: backPath,
          heightFt: Number(req.body?.heightFt) || 4.6,
        });
        res.status(201).json({ asset });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Asset upload failed.' });
      }
    }
  );

  router.patch('/character-assets/:id', (req, res) => {
    const updated = updateCharacterAsset(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Character asset not found.' });
      return;
    }
    res.json({ asset: updated });
  });

  // --- Tools Catalog ---
  router.get('/tools/catalog', (_req, res) => {
    res.json({ tools: TOOL_CATALOG });
  });

  // --- Agents CRUD & Runtime ---
  router.get('/agents', (req, res) => {
    const includeArchived = req.query.includeArchived === 'true';
    res.json({ agents: listAgents(includeArchived) });
  });

  router.post('/agents/interpret', async (req, res) => {
    try {
      const description = String(req.body?.description || '').trim();
      if (!description) {
        res.status(400).json({ error: 'Description is required.' });
        return;
      }
      const proposal = await interpretCustomAgentPrompt(description, config);
      res.json({ proposal });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Interpretation failed.' });
    }
  });

  router.post('/agents', (req, res) => {
    try {
      const body = req.body || {};
      if (!body.name || !body.role) {
        res.status(400).json({ error: 'Agent name and role are required.' });
        return;
      }
      const agent = createAgent({
        name: String(body.name),
        role: String(body.role),
        description: String(body.description || body.role),
        characterAssetId: String(body.characterAssetId || 'char_tactical'),
        systemInstructions: String(
          body.systemInstructions || `You are ${body.name}, ${body.role} in RoomTwin.`
        ),
        responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [],
        toolPermissions: Array.isArray(body.toolPermissions) ? body.toolPermissions : ['save_memory', 'read_memory'],
        dataPermissions: Array.isArray(body.dataPermissions) ? body.dataPermissions : ['room', 'memory_shared'],
        autonomyLevel: body.autonomyLevel || 2,
        autonomySettings: body.autonomySettings,
        roomPosition: body.roomPosition,
      });
      res.status(201).json({ agent });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create agent.' });
    }
  });

  router.get('/agents/:id', (req, res) => {
    const agent = getAgent(req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    res.json({
      agent,
      executions: listExecutions(20, agent.id),
      memories: listAgentMemories(agent.id, agent.id),
      toolExecutions: listToolExecutions(25, agent.id),
      messages: listChatMessages(agent.id, 50),
    });
  });

  router.patch('/agents/:id', (req, res) => {
    const updated = updateAgent(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    res.json({ agent: updated });
  });

  router.delete('/agents/:id', (req, res) => {
    const deleted = deleteAgent(req.params.id);
    res.json({ deleted });
  });

  router.get('/agents/:id/messages', (req, res) => {
    res.json({ messages: listChatMessages(req.params.id, 60) });
  });

  router.post('/agents/:id/chat', async (req, res) => {
    try {
      const message = String(req.body?.message || '').trim();
      if (!message) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }
      const result = await runAgentTurn(req.params.id, message, config);
      res.json({
        ...result,
        messages: listChatMessages(req.params.id, 60),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Agent chat failed.' });
    }
  });

  router.post('/agents/:id/ambient', (req, res) => {
    const agent = getAgent(req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    const body = req.body || {};
    const visualState = body.visualState as VisualState | undefined;
    const currentActivity = body.currentActivity ? String(body.currentActivity) : undefined;
    const roomPosition = body.roomPosition;

    const updated = updateAgent(agent.id, {
      ...(visualState ? { visualState } : {}),
      ...(currentActivity ? { currentActivity } : {}),
      ...(roomPosition ? { roomPosition } : {}),
    });

    if (visualState && body.location) {
      recordAmbientActivity({
        agentId: agent.id,
        activityType: visualState,
        location: String(body.location),
      });
    }

    res.json({ agent: updated });
  });

  // --- Agent Memories ---
  router.get('/agents/:id/memories', (req, res) => {
    res.json({ memories: listAgentMemories(req.params.id, req.params.id) });
  });

  router.post('/agents/:id/memories', (req, res) => {
    const content = String(req.body?.content || '').trim();
    if (!content) {
      res.status(400).json({ error: 'Memory content is required.' });
      return;
    }
    const item = addAgentMemory({
      agentId: req.params.id,
      memoryType: req.body?.memoryType || 'fact',
      content,
      sharedWithAgents: Array.isArray(req.body?.sharedWithAgents) ? req.body.sharedWithAgents : [],
    });
    res.status(201).json({ memory: item });
  });

  router.patch('/memories/:memId', (req, res) => {
    const updated = updateAgentMemory(req.params.memId, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Memory item not found.' });
      return;
    }
    res.json({ memory: updated });
  });

  router.delete('/memories/:memId', (req, res) => {
    res.json({ deleted: deleteAgentMemory(req.params.memId) });
  });

  // --- Tasks (Agent 01) ---
  router.get('/tasks', (_req, res) => {
    res.json({ tasks: getTasks() });
  });

  router.post('/tasks', (req, res) => {
    const body = req.body || {};
    if (!body.title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const task = createTask(body);
    res.status(201).json({ task });
  });

  router.patch('/tasks/:id', (req, res) => {
    const updated = updateTask(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ task: updated });
  });

  router.delete('/tasks/:id', (req, res) => {
    res.json({ deleted: deleteTask(req.params.id) });
  });

  router.get('/tasks/plan/daily', (_req, res) => {
    res.json({ plan: generateDailyPlan() });
  });

  router.get('/tasks/plan/weekly', (_req, res) => {
    res.json({ plan: generateWeeklyPlan() });
  });

  // --- Finance (Agent 02 - Read-only INR) ---
  router.get('/finance/dashboard', (req, res) => {
    const month = typeof req.query.month === 'string' && req.query.month !== 'all' ? req.query.month : undefined;
    res.json({ dashboard: getFinancialSummary(month) });
  });

  router.post('/finance/import', fileUpload.single('statement'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a CSV or digitally readable PDF statement.' });
        return;
      }
      const result = await importBankStatement({
        buffer: req.file.buffer,
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        accountReference: req.body?.accountReference ? String(req.body.accountReference) : undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Statement import failed.' });
    }
  });

  router.patch('/finance/transactions/:id', (req, res) => {
    const category = String(req.body?.category || '').trim();
    if (!category) {
      res.status(400).json({ error: 'Category is required.' });
      return;
    }
    const updated = updateTransactionCategory(req.params.id, category);
    if (!updated) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    res.json({ transaction: updated });
  });

  router.delete('/finance/transactions', (req, res) => {
    const sourceId = typeof req.query.sourceDocumentId === 'string' ? req.query.sourceDocumentId : undefined;
    const deleted = sourceId ? deleteTransactionsBySource(sourceId) : clearAllTransactions();
    res.json({ deleted });
  });

  // --- Knowledge Base (Agent 03) ---
  router.get('/knowledge/documents', (_req, res) => {
    res.json({ documents: listDocuments() });
  });

  router.post('/knowledge/upload', fileUpload.single('document'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a PDF or text document.' });
        return;
      }
      const tags = req.body?.tags
        ? String(req.body.tags)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : [];
      const document = await ingestDocumentFile({
        buffer: req.file.buffer,
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        tags,
      });
      res.status(201).json({ document });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Document ingestion failed.' });
    }
  });

  router.post('/knowledge/notes', (req, res) => {
    const title = String(req.body?.title || '').trim();
    const contentText = String(req.body?.contentText || '').trim();
    if (!title || !contentText) {
      res.status(400).json({ error: 'Note title and content are required.' });
      return;
    }
    const document = saveKnowledgeDocument({
      name: title,
      documentType: 'note',
      contentText,
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
    });
    res.status(201).json({ document });
  });

  router.get('/knowledge/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ query: '', totalMatches: 0, results: [] });
      return;
    }
    res.json(searchDocuments(q, 8));
  });

  router.delete('/knowledge/documents/:id', (req, res) => {
    res.json({ deleted: deleteDocument(req.params.id) });
  });

  // --- AI News & Briefings (Agent 04) ---
  router.get('/news', async (req, res) => {
    try {
      const refresh = req.query.refresh === 'true';
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : 'all';

      if (refresh) {
        const live = await fetchLiveAiNews({
          query: q,
          category: category as 'all',
          days: Number(req.query.days || 7),
          config,
        });
        res.json({
          ...live,
          briefings: listBriefings(6),
          preferences: getNewsPreferences(),
        });
        return;
      }

      const articles = listStoredNews({
        category,
        savedOnly: req.query.savedOnly === 'true',
      });
      res.json({
        articles,
        briefings: listBriefings(6),
        preferences: getNewsPreferences(),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'News fetch failed.' });
    }
  });

  router.post('/news/briefing', async (req, res) => {
    try {
      const type = req.body?.type === 'weekly' ? 'weekly' : 'daily';
      const briefing = await generateStructuredBriefing(type, config);
      res.json({ briefing, briefings: listBriefings(6) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Briefing generation failed.' });
    }
  });

  router.patch('/news/:id/save', (req, res) => {
    const article = setNewsArticleSaved(req.params.id, req.body?.saved !== false);
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    res.json({ article });
  });

  router.get('/news/preferences', (_req, res) => {
    res.json({ preferences: getNewsPreferences() });
  });

  router.patch('/news/preferences', (req, res) => {
    res.json({ preferences: updateNewsPreferences(req.body || {}) });
  });

  // --- Global Command Centre / Orchestrator ---
  router.get('/orchestrator/messages', (_req, res) => {
    res.json({ messages: listChatMessages('global_orchestrator', 60) });
  });

  router.post('/orchestrator/command', async (req, res) => {
    try {
      const command = String(req.body?.command || '').trim();
      if (!command) {
        res.status(400).json({ error: 'Command cannot be empty.' });
        return;
      }
      const result = await runOrchestratorCommand(command, config);
      res.json({
        ...result,
        messages: listChatMessages('global_orchestrator', 60),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Orchestrator failed.' });
    }
  });

  // --- Activity Feed, Executions, Audit & Approvals ---
  router.get('/activity', (_req, res) => {
    res.json({
      executions: listExecutions(40),
      toolExecutions: listToolExecutions(50),
      ambientActivities: listAmbientActivities(40),
      pendingApprovals: listPendingApprovals('pending'),
    });
  });

  router.post('/approvals/:id/resolve', async (req, res) => {
    const approval = getPendingApproval(req.params.id);
    if (!approval) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }
    if (approval.status !== 'pending') {
      res.status(400).json({ error: `Approval already ${approval.status}.` });
      return;
    }

    const approve = Boolean(req.body?.approve);
    const resolved = markApprovalResolved(approval.id, approve ? 'approved' : 'rejected');
    const agent = getAgent(approval.agentId);

    if (approve && agent) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(approval.payloadJson) as Record<string, unknown>;
      } catch {
        args = {};
      }
      const outcome = await executeAgentTool(approval.toolName, args, {
        agent,
        executionId: approval.executionId,
        config,
        bypassApproval: true,
      });
      updateAgent(agent.id, {
        operationalStatus: 'idle',
        currentActivity: `Approved & executed ${approval.toolName}`,
        currentTask: null,
      });
      appendChatMessage({
        channelId: agent.id,
        role: 'system',
        agentId: agent.id,
        content: `Approval granted for "${approval.toolName}": ${JSON.stringify(outcome.data || outcome.message)}`,
      });
      res.json({ approval: resolved, outcome });
      return;
    }

    if (agent) {
      updateAgent(agent.id, {
        operationalStatus: 'idle',
        currentActivity: `Action ${approval.toolName} rejected by user`,
        currentTask: null,
      });
    }
    res.json({ approval: resolved });
  });

  // --- Gemini-First AI Engine: Models, Settings, Usage & Quota Management ---
  router.get('/ai/models', async (req, res) => {
    try {
      const refresh = req.query.refresh === 'true';
      const discovery = await discoverGeminiModels(config, refresh);
      const resolved = {
        default: await resolveGeminiModel(config, { tier: 'default' }),
        fast: await resolveGeminiModel(config, { tier: 'fast' }),
        reasoning: await resolveGeminiModel(config, { tier: 'reasoning' }),
      };
      res.json({
        configured: Boolean(config.geminiApiKey),
        ...discovery,
        resolved,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to discover Gemini models.',
      });
    }
  });

  router.get('/ai/usage', (_req, res) => {
    res.json(getGeminiUsageSummary(config));
  });

  router.patch('/ai/settings', (req, res) => {
    const body = req.body || {};
    const updated = updateAIEngineSettings(config, {
      ...(body.defaultModel !== undefined ? { defaultModel: String(body.defaultModel) } : {}),
      ...(body.fastModel !== undefined ? { fastModel: String(body.fastModel) } : {}),
      ...(body.reasoningModel !== undefined
        ? { reasoningModel: String(body.reasoningModel) }
        : {}),
      ...(body.dailyRequestLimit !== undefined
        ? { dailyRequestLimit: Number(body.dailyRequestLimit) }
        : {}),
      ...(body.dailyTokenLimit !== undefined
        ? { dailyTokenLimit: Number(body.dailyTokenLimit) }
        : {}),
    });
    res.json({ settings: updated });
  });

  router.post('/ai/quota/resume', async (req, res) => {
    const { settings, queuedCount } = resumeGeminiQuota(config);
    const runQueued = Boolean(req.body?.runQueued);
    const resumedResults: Array<{ id: string; ok: boolean; error?: string }> = [];

    if (runQueued && queuedCount > 0) {
      const queued = listQueuedTasks('queued');
      for (const item of queued) {
        if (!item.agentId) {
          updateQueuedTaskStatus(item.id, 'cancelled');
          continue;
        }
        try {
          const out = await runAgentTurn(item.agentId, item.requestText, config);
          if (out.quotaPaused) {
            resumedResults.push({ id: item.id, ok: false, error: out.error });
            break;
          }
          updateQueuedTaskStatus(item.id, 'resumed');
          resumedResults.push({ id: item.id, ok: true });
        } catch (err) {
          resumedResults.push({
            id: item.id,
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to run queued task',
          });
        }
      }
    }

    res.json({ settings, queuedCount, resumedResults });
  });

  router.post('/ai/queue/:id/run', async (req, res) => {
    const queued = listQueuedTasks('queued').find((q) => q.id === req.params.id);
    if (!queued) {
      res.status(404).json({ error: 'Queued task not found.' });
      return;
    }
    if (!queued.agentId) {
      updateQueuedTaskStatus(queued.id, 'cancelled');
      res.status(400).json({ error: 'Queued task has no target agent.' });
      return;
    }
    const result = await runAgentTurn(queued.agentId, queued.requestText, config);
    if (!result.quotaPaused) {
      updateQueuedTaskStatus(queued.id, 'resumed');
    }
    res.json({ result });
  });

  router.delete('/ai/queue/:id', (req, res) => {
    updateQueuedTaskStatus(req.params.id, 'cancelled');
    res.json({ cancelled: true });
  });

  return router;
}
