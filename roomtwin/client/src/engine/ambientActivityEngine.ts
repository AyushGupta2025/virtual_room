import { AgentProfile, VisualState } from '../types/agents';
import {
  findRoomPath,
  FurnitureAnchor,
  getAnchorById,
  NavGrid,
} from './characterNavigation';

export interface AgentMotionState {
  agentId: string;
  position: [number, number, number];
  facingDeg: number;
  visualState: VisualState;
  activityLabel: string;
  targetAnchorId: string | null;
  path: Array<[number, number, number]>;
  finalPose: [number, number, number] | null;
  finalFacingDeg: number;
  nextActivityVisual: VisualState;
  nextActivityLabel: string;
  activityEndsAt: number;
  recentAnchors: string[];
  manualOverrideUntil: number;
  interactingWithAgentId: string | null;
}

export type RoomBehaviorCommand =
  | { type: 'sit_at_desk'; agentId?: string }
  | { type: 'come_here'; agentId?: string }
  | { type: 'go_read'; agentId?: string }
  | { type: 'open_wardrobe'; agentId?: string }
  | { type: 'return_workstations' }
  | { type: 'pause_ambient' }
  | { type: 'resume_ambient' };

const ACTIVITY_DESCRIPTIONS: Record<VisualState, string[]> = {
  walking: ['Strolling across the room', 'Checking out the room'],
  sitting: ['Sitting at the workstation chair', 'Taking a breather'],
  sleeping: ['Taking a quick power nap', 'Resting on the bed'],
  reading: ['Browsing books on the shelf', 'Reading notes & references'],
  typing: ['Working at the workstation', 'Typing notes at the desk'],
  exercising: ['Doing floor exercises', 'Quick fitness set on the floor'],
  stretching: ['Stretching arms & back', 'Posture stretch break'],
  inspecting: ['Inspecting room details', 'Opening top-left wardrobe'],
  interacting: ['Chatting casually with teammate', 'Sharing a quick wave'],
  relaxing: ['Relaxing in the room', 'Taking in the view'],
};

function pickLabel(state: VisualState, anchorLabel?: string): string {
  if (anchorLabel === 'Top-Left Wardrobe') {
    return 'Opening top-left wardrobe';
  }
  const list = ACTIVITY_DESCRIPTIONS[state] || ['Active in room'];
  const base = list[Math.floor(Math.random() * list.length)];
  return anchorLabel ? `${base} (${anchorLabel})` : base;
}

/**
 * Duration rules:
 * - Sitting on the workstation chair while idle = 1 minute (60,000 ms).
 * - Other activities vary naturally.
 */
function durationForState(state: VisualState, anchorId?: string): number {
  if (anchorId === 'desk_workstation_1') {
    return 60_000;
  }
  switch (state) {
    case 'sleeping':
      return 22_000 + Math.random() * 12_000;
    case 'reading':
    case 'typing':
    case 'relaxing':
      return 14_000 + Math.random() * 10_000;
    case 'exercising':
    case 'stretching':
      return 9_000 + Math.random() * 6_000;
    case 'inspecting':
      return 12_000 + Math.random() * 8_000;
    default:
      return 11_000 + Math.random() * 9_000;
  }
}

export function createInitialMotionState(agent: AgentProfile, index = 0): AgentMotionState {
  return {
    agentId: agent.id,
    position: [agent.roomPosition.x, agent.roomPosition.y, agent.roomPosition.z],
    facingDeg: agent.roomPosition.facingDeg || 0,
    visualState: agent.visualState || 'relaxing',
    activityLabel: agent.currentActivity || 'In room',
    targetAnchorId: agent.roomPosition.preferredAnchor || null,
    path: [],
    finalPose: null,
    finalFacingDeg: agent.roomPosition.facingDeg || 0,
    nextActivityVisual: agent.visualState || 'relaxing',
    nextActivityLabel: agent.currentActivity || 'In room',
    activityEndsAt:
      agent.roomPosition.preferredAnchor === 'desk_workstation_1'
        ? Date.now() + 60_000
        : Date.now() + 2500 + index * 3200,
    recentAnchors: [],
    manualOverrideUntil: 0,
    interactingWithAgentId: null,
  };
}

export function assignAnchorMove(
  state: AgentMotionState,
  anchor: FurnitureAnchor,
  visual: VisualState,
  label: string,
  navGrid: NavGrid,
  anchors: FurnitureAnchor[],
  durationMs: number
): void {
  const prevAnchor = state.targetAnchorId ? getAnchorById(state.targetAnchorId, anchors) : undefined;
  const isElevated = state.position[1] > 0.25 && prevAnchor;

  // Step cleanly onto the dismount floor spot BEFORE starting any walk so characters NEVER drop inside the bed/chair!
  if (isElevated) {
    state.position = [...prevAnchor.approachPoint];
  } else {
    state.position = [state.position[0], 0, state.position[2]];
  }

  const startFloor: [number, number, number] = [state.position[0], 0, state.position[2]];
  const distToApproach = Math.hypot(
    startFloor[0] - anchor.approachPoint[0],
    startFloor[2] - anchor.approachPoint[2]
  );

  if (distToApproach < 0.35) {
    state.path = [];
    state.position = [...anchor.posePoint];
    state.facingDeg = anchor.facingDeg;
    state.visualState = visual;
    state.activityLabel = label;
    state.finalPose = null;
  } else {
    state.path = findRoomPath(startFloor, anchor.approachPoint, navGrid);
    state.visualState = 'walking';
    state.activityLabel = `Walking to ${anchor.label}`;
    state.finalPose = [...anchor.posePoint];
    state.finalFacingDeg = anchor.facingDeg;
    state.nextActivityVisual = visual;
    state.nextActivityLabel = label;
  }

  state.targetAnchorId = anchor.id;
  state.activityEndsAt = Date.now() + durationMs;
  state.recentAnchors = [anchor.id, ...state.recentAnchors.filter((a) => a !== anchor.id)].slice(
    0,
    3
  );
}

const ROLE_ANCHOR_AFFINITY: Array<{ match: RegExp; anchors: string[] }> = [
  {
    match: /task|plan/i,
    anchors: ['desk_workstation_1', 'wardrobe_inspect', 'desk_chalkboard', 'floor_center_2'],
  },
  {
    match: /finance|money|budget/i,
    anchors: ['desk_workstation_2', 'rug_relax', 'teal_wall_switches', 'bed_sit'],
  },
  {
    match: /research|knowledge|doc/i,
    anchors: ['bookshelf_reading', 'bookshelf_skincare', 'desk_chalkboard', 'window_lookout'],
  },
  {
    match: /news|ai|market|intel/i,
    anchors: ['floor_center_1', 'bed_sleep', 'rug_relax', 'window_lookout', 'desk_workstation_2'],
  },
];

/**
 * Selects a free anchor with role affinity, minimum spatial separation (>= 2.8 ft),
 * and exclusive bed locking so characters never cluster or collide on furniture.
 */
export function chooseNextAmbientAnchor(
  agent: AgentProfile,
  motion: AgentMotionState,
  allMotions: Map<string, AgentMotionState>,
  anchors: FurnitureAnchor[]
): { anchor: FurnitureAnchor; visual: VisualState } | null {
  const occupied = new Set<string>();
  const otherPositions: Array<[number, number]> = [];
  for (const [id, m] of allMotions.entries()) {
    if (id !== agent.id) {
      if (m.targetAnchorId) {
        occupied.add(m.targetAnchorId);
        if (m.targetAnchorId === 'bed_sleep' || m.targetAnchorId === 'bed_sit') {
          occupied.add('bed_sleep');
          occupied.add('bed_sit');
        }
      }
      otherPositions.push([m.position[0], m.position[2]]);
    }
  }

  const freeAnchors = anchors.filter((a) => !occupied.has(a.id));
  if (freeAnchors.length === 0) return null;

  const wellSeparated = freeAnchors.filter((a) =>
    otherPositions.every(
      ([ox, oz]) => Math.hypot(a.posePoint[0] - ox, a.posePoint[2] - oz) >= 2.8
    )
  );
  const candidateAnchors = wellSeparated.length > 0 ? wellSeparated : freeAnchors;

  const roleAffinity =
    ROLE_ANCHOR_AFFINITY.find((r) => r.match.test(agent.role))?.anchors || [];
  const preferred = new Set(agent.autonomySettings.preferredActivities || []);
  const scored: Array<{ anchor: FurnitureAnchor; visual: VisualState; weight: number }> = [];

  for (const anchor of candidateAnchors) {
    for (const vis of anchor.supportedStates) {
      let weight = 1.0;
      if (preferred.has(vis)) weight += 2.0;
      if (anchor.id === agent.autonomySettings.workLocationAnchor) weight += 1.8;
      if (roleAffinity.includes(anchor.id)) weight += 2.6;
      // Allow Reyna (Finance) to occasionally read a book at the bookshelf, but not very often
      if (/finance|money|budget/i.test(agent.role) && anchor.id === 'bookshelf_reading') {
        weight = vis === 'reading' ? 0.55 : 0.15;
      }
      if (motion.recentAnchors.includes(anchor.id)) weight *= 0.14;
      if (vis === motion.visualState) weight *= 0.25;
      scored.push({ anchor, visual: vis, weight });
    }
  }

  const totalWeight = scored.reduce((s, item) => s + item.weight, 0);
  if (totalWeight <= 0) return null;
  let r = Math.random() * totalWeight;
  for (const item of scored) {
    r -= item.weight;
    if (r <= 0) return { anchor: item.anchor, visual: item.visual };
  }
  return { anchor: scored[0].anchor, visual: scored[0].visual };
}

export function parseRoomBehaviorCommand(
  raw: string,
  targetAgentId?: string
): RoomBehaviorCommand | null {
  const low = raw.toLowerCase().trim();
  if (/\bpause\s+ambient\b/.test(low)) return { type: 'pause_ambient' };
  if (/\bresume\s+ambient\b/.test(low)) return { type: 'resume_ambient' };
  if (/\ball\s+agents?\s+(return|go)\s+to\s+(their\s+)?workstations?\b/.test(low)) {
    return { type: 'return_workstations' };
  }
  if (/\b(open\s+(the\s+)?wardrobe|check\s+(the\s+)?wardrobe|go\s+to\s+(the\s+)?wardrobe)\b/.test(low)) {
    return { type: 'open_wardrobe', agentId: targetAgentId };
  }
  if (/\b(sit\s+at\s+(the\s+)?desk|go\s+to\s+(the\s+)?desk|sit\s+on\s+(the\s+)?chair)\b/.test(low)) {
    return { type: 'sit_at_desk', agentId: targetAgentId };
  }
  if (/\b(stop\s+sleeping|come\s+here|stand\s+up|wake\s+up)\b/.test(low)) {
    return { type: 'come_here', agentId: targetAgentId };
  }
  if (/\b(go\s+read|read\s+something|go\s+to\s+(the\s+)?bookshelf)\b/.test(low)) {
    return { type: 'go_read', agentId: targetAgentId };
  }
  return null;
}

export function stepAgentMotions(
  agents: AgentProfile[],
  motions: Map<string, AgentMotionState>,
  navGrid: NavGrid,
  anchors: FurnitureAnchor[],
  deltaSec: number,
  globalAmbientPaused: boolean,
  onActivityTransition?: (agentId: string, visual: VisualState, label: string, anchorId: string) => void
): void {
  const now = Date.now();
  const activeAgents = agents.filter((a) => !a.isArchived);

  for (let idx = 0; idx < activeAgents.length; idx++) {
    const agent = activeAgents[idx];
    let m = motions.get(agent.id);
    if (!m) {
      m = createInitialMotionState(agent, idx);
      motions.set(agent.id, m);
    }

    const isBusyWork =
      agent.operationalStatus === 'thinking' ||
      agent.operationalStatus === 'working' ||
      agent.operationalStatus === 'waiting_for_approval' ||
      agent.operationalStatus === 'waiting_for_input';

    // Priority 2: User-assigned real AI work interrupts ambient activities and keeps agent seated/working until finished!
    if (isBusyWork) {
      const workAnchor =
        getAnchorById(agent.autonomySettings.workLocationAnchor, anchors) ||
        getAnchorById('desk_workstation_1', anchors)!;
      const workVis: VisualState =
        workAnchor.id.includes('bookshelf') || workAnchor.id.includes('chalkboard')
          ? 'reading'
          : 'typing';

      m.activityEndsAt = now + 5000; // Stay at workstation until work finishes!
      if (m.targetAnchorId !== workAnchor.id && !agent.roomPosition.locked) {
        assignAnchorMove(
          m,
          workAnchor,
          workVis,
          agent.currentTask ? `Working: ${agent.currentTask.slice(0, 42)}` : `Working at ${workAnchor.label}`,
          navGrid,
          anchors,
          60_000
        );
      } else if (m.path.length === 0 && m.visualState !== workVis) {
        m.visualState = workVis;
        m.activityLabel = agent.currentActivity;
      }
    }

    // Advance smoothly along smoothed A* waypoints (agents cross each other cleanly without clustering)
    if (m.path.length > 0 && !agent.roomPosition.locked) {
      const wp = m.path[0];
      const dx = wp[0] - m.position[0];
      const dz = wp[2] - m.position[2];
      const dist = Math.hypot(dx, dz);
      const isFinalLeg = m.path.length === 1;
      const baseSpeed = 2.45;
      const easeSpeed =
        isFinalLeg && dist < 0.8 ? Math.max(1.05, baseSpeed * (dist / 0.8)) : baseSpeed;
      const step = easeSpeed * Math.min(deltaSec, 0.05);

      if (dist > 0.02) {
        const targetYaw = (Math.atan2(dx, dz) * 180) / Math.PI;
        const yawDiff = Math.atan2(
          Math.sin(((targetYaw - m.facingDeg) * Math.PI) / 180),
          Math.cos(((targetYaw - m.facingDeg) * Math.PI) / 180)
        );
        m.facingDeg += ((yawDiff * 180) / Math.PI) * Math.min(1, deltaSec * 8);
      }

      if (dist <= step) {
        m.position = [wp[0], 0, wp[2]];
        m.path.shift();
        if (m.path.length === 0) {
          if (m.finalPose) {
            m.position = [...m.finalPose];
            m.finalPose = null;
          }
          m.facingDeg = m.finalFacingDeg;
          m.visualState = m.nextActivityVisual;
          m.activityLabel = m.nextActivityLabel;
          onActivityTransition?.(
            agent.id,
            m.visualState,
            m.activityLabel,
            m.targetAnchorId || 'room'
          );
        }
      } else {
        let nextX = m.position[0] + (dx / dist) * step;
        let nextZ = m.position[2] + (dz / dist) * step;

        // Hard floor safety guard: never allow any walking coordinate to step inside the bed box
        if (navGrid.bedBounds) {
          const pad = 0.55;
          const { minX, maxX, minZ, maxZ } = navGrid.bedBounds;
          if (
            nextX > minX - pad &&
            nextX < maxX + pad &&
            nextZ > minZ - pad &&
            nextZ < maxZ + pad
          ) {
            // Re-route cleanly around bed from current safe position
            const dest = m.path[m.path.length - 1];
            m.path = findRoomPath([m.position[0], 0, m.position[2]], dest, navGrid);
            nextX = m.position[0];
            nextZ = m.position[2];
          }
        }

        m.position = [nextX, 0, nextZ];
      }
    } else if (
      !isBusyWork &&
      !globalAmbientPaused &&
      agent.autonomySettings.ambientEnabled &&
      agent.operationalStatus !== 'paused' &&
      !agent.roomPosition.locked &&
      now > m.manualOverrideUntil &&
      now > m.activityEndsAt
    ) {
      const pick = chooseNextAmbientAnchor(agent, m, motions, anchors);
      if (pick) {
        m.interactingWithAgentId = null;
        const dur = durationForState(pick.visual, pick.anchor.id);
        const label = pickLabel(pick.visual, pick.anchor.label);
        assignAnchorMove(m, pick.anchor, pick.visual, label, navGrid, anchors, dur);
        onActivityTransition?.(agent.id, m.visualState, m.activityLabel, pick.anchor.id);
      } else {
        m.activityEndsAt = now + 6000;
      }
    }
  }
}
