import crypto from 'node:crypto';
import { ServerConfig } from '../config/env.js';
import { callConfiguredLLM } from '../providers/llmChatProvider.js';
import { appendChatMessage, finishAgentExecution, startAgentExecution } from './activityLogger.js';
import { getAgent, listAgents } from './agentRegistry.js';
import { AgentRunResult, runAgentTurn } from './agentRuntime.js';

export interface OrchestratorStep {
  agentId: string;
  agentName: string;
  role: string;
  subRequest: string;
  reply: string;
  toolsUsed: string[];
  approvalIds: string[];
  error?: string;
}

export interface OrchestratorResponse {
  orchestratorRunId: string;
  request: string;
  participatingAgents: Array<{ id: string; name: string; role: string }>;
  steps: OrchestratorStep[];
  unifiedResponse: string;
  pendingApprovalIds: string[];
}

function classifyIntent(request: string) {
  const low = request.toLowerCase();

  const wantsTasks =
    /\b(task|tasks|todo|to-do|complete|finish|schedule|plan|deadline|assignment|revise|follow-up|followup|reminder)\b/.test(
      low
    );
  const wantsFinance =
    /\b(expense|expenses|income|spend|spending|bank|statement|transaction|transactions|cash\s*flow|budget|inr|rupee|november|october|december|january|month)\b/.test(
      low
    );
  const wantsResearch =
    /\b(note|notes|document|documents|pdf|knowledge|rag|langchain|summarize|comparison\s+document|save\s+a?\s*note|study\s+material)\b/.test(
      low
    );
  const wantsNews =
    /\b(ai\s+news|news|headline|headlines|happening\s+in\s+ai|openai|anthropic|deepmind|gemini|model\s+release|models\s+were\s+released|ai\s+agent\s+ecosystem|frameworks|research\s+spotlight|weekly\s+report|briefing)\b/.test(
      low
    );

  return { wantsTasks, wantsFinance, wantsResearch, wantsNews };
}

export async function runOrchestratorCommand(
  request: string,
  config: ServerConfig
): Promise<OrchestratorResponse> {
  const orchestratorRunId = `orch_${crypto.randomUUID().slice(0, 8)}`;

  appendChatMessage({
    channelId: 'global_orchestrator',
    role: 'user',
    agentId: null,
    content: request,
    metadata: { orchestratorRunId },
  });

  const activeAgents = listAgents(false).filter((a) => a.operationalStatus !== 'paused');
  const { wantsTasks, wantsFinance, wantsResearch, wantsNews } = classifyIntent(request);

  const steps: OrchestratorStep[] = [];
  const participatingMap = new Map<string, { id: string; name: string; role: string }>();
  const pendingApprovalIds: string[] = [];

  const recordStep = (res: AgentRunResult, subRequest: string) => {
    participatingMap.set(res.agent.id, {
      id: res.agent.id,
      name: res.agent.name,
      role: res.agent.role,
    });
    pendingApprovalIds.push(...res.approvalIds);
    steps.push({
      agentId: res.agent.id,
      agentName: res.agent.name,
      role: res.agent.role,
      subRequest,
      reply: res.reply,
      toolsUsed: res.toolsUsed,
      approvalIds: res.approvalIds,
      error: res.error,
    });
  };

  // Multi-agent Collaboration Case 1: Finance Analysis + Task Follow-up (without leaking raw bank statements)
  if (wantsFinance && wantsTasks) {
    const finAgent = getAgent('agent_finance');
    const taskAgent = getAgent('agent_tasks');
    const collabs = [finAgent?.id, taskAgent?.id].filter(Boolean) as string[];

    if (finAgent && finAgent.operationalStatus !== 'paused') {
      const finRes = await runAgentTurn(finAgent.id, request, config, {
        orchestratorRunId,
        collaboratingAgentIds: collabs,
        recordChat: false,
      });
      recordStep(finRes, request);

      if (taskAgent && taskAgent.operationalStatus !== 'paused') {
        // Controlled context sharing: pass ONLY high-level action prompt, never raw bank statement data!
        const followUpPrompt =
          `Based on the user's financial review summary, create follow-up review tasks (do not store raw transaction numbers): ` +
          `1) Review flagged/uncategorized transactions if any; 2) Audit top spending category from recent analysis.`;
        const taskRes = await runAgentTurn(taskAgent.id, followUpPrompt, config, {
          orchestratorRunId,
          collaboratingAgentIds: collabs,
          recordChat: false,
        });
        recordStep(taskRes, followUpPrompt);
      }
    }
  }
  // Multi-agent Collaboration Case 2: Live AI News/Framework Research + Knowledge Document Creation
  else if (wantsNews && wantsResearch) {
    const newsAgent = getAgent('agent_news');
    const researchAgent = getAgent('agent_research');
    const collabs = [newsAgent?.id, researchAgent?.id].filter(Boolean) as string[];

    if (newsAgent && newsAgent.operationalStatus !== 'paused') {
      const newsRes = await runAgentTurn(newsAgent.id, request, config, {
        orchestratorRunId,
        collaboratingAgentIds: collabs,
        recordChat: false,
      });
      recordStep(newsRes, request);

      if (researchAgent && researchAgent.operationalStatus !== 'paused') {
        const savePrompt = `Save a structured research comparison note in the Knowledge Base summarizing these live findings for "${request}":\n\n${newsRes.reply.slice(
          0,
          1600
        )}`;
        const resRes = await runAgentTurn(researchAgent.id, savePrompt, config, {
          orchestratorRunId,
          collaboratingAgentIds: collabs,
          recordChat: false,
        });
        recordStep(resRes, 'Save comparison document to Knowledge Base');
      }
    }
  }
  // Single-specialist routing
  else {
    let targetId = 'agent_tasks';
    if (wantsFinance) targetId = 'agent_finance';
    else if (wantsNews) targetId = 'agent_news';
    else if (wantsResearch) targetId = 'agent_research';
    else if (wantsTasks) targetId = 'agent_tasks';
    else {
      // Check if any custom agent's role/description matches keywords
      const custom = activeAgents.find(
        (a) =>
          !a.isSystemDefault &&
          `${a.name} ${a.role} ${a.description}`
            .toLowerCase()
            .split(/\s+/)
            .some((w) => w.length > 3 && request.toLowerCase().includes(w))
      );
      if (custom) {
        targetId = custom.id;
      } else {
        // Use Gemini reasoning tier for intelligent orchestration when configured
        const rosterSummary = activeAgents
          .map((a) => `- ${a.id}: ${a.name} (${a.role}) — ${a.description}`)
          .join('\n');
        const routeLlm = await callConfiguredLLM(
          config,
          [
            {
              role: 'system',
              content: `You are the RoomTwin Agent Orchestrator. Pick the single best agentId from the roster below for the user's request. Return ONLY JSON: {"agentId":"..."}.\n\nRoster:\n${rosterSummary}`,
            },
            { role: 'user', content: request },
          ],
          [],
          { taskType: 'orchestration', tier: 'reasoning' }
        ).catch(() => null);

        let llmPicked: string | null = null;
        if (routeLlm?.text) {
          try {
            const m = routeLlm.text.match(/\{[\s\S]*\}/);
            if (m) {
              const parsed = JSON.parse(m[0]) as { agentId?: string };
              if (parsed.agentId && activeAgents.some((a) => a.id === parsed.agentId)) {
                llmPicked = parsed.agentId;
              }
            }
          } catch {
            // fallback below
          }
        }
        targetId = llmPicked || 'agent_research';
      }
    }

    const target = getAgent(targetId) || activeAgents[0];
    if (target) {
      const res = await runAgentTurn(target.id, request, config, {
        orchestratorRunId,
        recordChat: false,
      });
      recordStep(res, request);
    }
  }

  const participatingAgents = Array.from(participatingMap.values());
  const unifiedResponse =
    steps.length === 0
      ? 'No active agents are available to handle this request.'
      : steps.length === 1
      ? `Handled by **${steps[0].agentName} (${steps[0].role})**:\n\n${steps[0].reply}`
      : `Collaborative Execution (${participatingAgents.map((a) => a.name).join(' + ')}):\n\n` +
        steps.map((s) => `### ${s.agentName} — ${s.role}\n${s.reply}`).join('\n\n---\n\n');

  // Record top-level orchestrator summary execution if multiple steps occurred
  if (steps.length > 1) {
    const summaryExec = startAgentExecution({
      agentId: steps[0].agentId,
      request: `[Orchestrator] ${request}`,
      orchestratorRunId,
      collaboratingAgentIds: participatingAgents.map((a) => a.id),
    });
    finishAgentExecution(summaryExec.id, {
      executionStatus: pendingApprovalIds.length > 0 ? 'waiting_for_approval' : 'completed',
      result: unifiedResponse.slice(0, 2000),
      toolsUsed: steps.flatMap((s) => s.toolsUsed),
      collaboratingAgentIds: participatingAgents.map((a) => a.id),
    });
  }

  appendChatMessage({
    channelId: 'global_orchestrator',
    role: 'assistant',
    agentId: participatingAgents[0]?.id || null,
    content: unifiedResponse,
    metadata: {
      orchestratorRunId,
      participatingAgents,
      steps: steps.map((s) => ({
        agentId: s.agentId,
        agentName: s.agentName,
        role: s.role,
        toolsUsed: s.toolsUsed,
        approvalIds: s.approvalIds,
      })),
      pendingApprovalIds,
    },
  });

  return {
    orchestratorRunId,
    request,
    participatingAgents,
    steps,
    unifiedResponse,
    pendingApprovalIds,
  };
}
