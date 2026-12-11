import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoomScene } from '../../types/scene';
import { AgentProfile, CharacterAsset, VisualState } from '../../types/agents';
import {
  AgentMotionState,
  assignAnchorMove,
  createInitialMotionState,
  RoomBehaviorCommand,
  stepAgentMotions,
} from '../../engine/ambientActivityEngine';
import {
  buildNavGrid,
  getAnchorById,
  getAnchorsForScene,
} from '../../engine/characterNavigation';
import { AgentCharacterMesh } from './AgentCharacterMesh';

interface RoomAgentsLayerProps {
  scene: RoomScene;
  agents: AgentProfile[];
  assets: CharacterAsset[];
  selectedAgentId: string | null;
  globalAmbientPaused: boolean;
  behaviorCommand: { cmd: RoomBehaviorCommand; seq: number } | null;
  onSelectAgent: (agentId: string) => void;
  onChairOccupiedChange?: (occupied: boolean) => void;
  onWardrobeOpenChange?: (open: boolean) => void;
  onAgentVisualTransition: (
    agentId: string,
    visualState: VisualState,
    currentActivity: string,
    location: string,
    position: [number, number, number],
    facingDeg: number
  ) => void;
}

export function RoomAgentsLayer({
  scene,
  agents,
  assets,
  selectedAgentId,
  globalAmbientPaused,
  behaviorCommand,
  onSelectAgent,
  onChairOccupiedChange,
  onWardrobeOpenChange,
  onAgentVisualTransition,
}: RoomAgentsLayerProps) {
  const motionRef = useRef<Map<string, AgentMotionState>>(new Map());
  const chairOccupiedRef = useRef(false);
  const wardrobeOpenRef = useRef(false);
  const navGrid = useMemo(() => buildNavGrid(scene), [scene]);
  const anchors = useMemo(() => getAnchorsForScene(scene), [scene]);

  // Reset any in-flight paths when room geometry/navGrid updates so stale paths never clip
  useEffect(() => {
    for (const m of motionRef.current.values()) {
      if (m.path.length > 0) {
        m.path = [];
        m.activityEndsAt = Date.now() + 500;
      }
    }
  }, [navGrid]);

  // Keep motion map synchronized with dynamic agent additions / position resets / locks
  useEffect(() => {
    const map = motionRef.current;
    const validIds = new Set(agents.map((a) => a.id));
    for (const id of map.keys()) {
      if (!validIds.has(id)) map.delete(id);
    }
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const existing = map.get(a.id);
      if (!existing) {
        map.set(a.id, createInitialMotionState(a, i));
      } else if (a.roomPosition.locked) {
        existing.position = [a.roomPosition.x, a.roomPosition.y, a.roomPosition.z];
        existing.facingDeg = a.roomPosition.facingDeg;
        existing.path = [];
      }
    }

    // If any two unlocked agents are clustered (< 2.2 ft), immediately spread them
    const activeUnlocked = agents.filter((a) => !a.isArchived && !a.roomPosition.locked);
    for (let i = 0; i < activeUnlocked.length; i++) {
      const mA = map.get(activeUnlocked[i].id);
      if (!mA) continue;
      for (let j = i + 1; j < activeUnlocked.length; j++) {
        const mB = map.get(activeUnlocked[j].id);
        if (!mB || mB.path.length > 0) continue;
        const dist = Math.hypot(
          mA.position[0] - mB.position[0],
          mA.position[2] - mB.position[2]
        );
        if (dist < 2.2) {
          mB.activityEndsAt = Date.now() + 300;
        }
      }
    }
  }, [agents]);

  // Execute manual room behavior commands
  useEffect(() => {
    if (!behaviorCommand || scene.objects.length === 0) return;
    const { cmd } = behaviorCommand;
    const map = motionRef.current;
    const now = Date.now();

    if (cmd.type === 'return_workstations') {
      agents.forEach((a) => {
        if (a.isArchived || a.roomPosition.locked) return;
        const m = map.get(a.id);
        const anchor =
          getAnchorById(a.autonomySettings.workLocationAnchor, anchors) ||
          getAnchorById('desk_workstation_1', anchors)!;
        if (m) {
          const dur = anchor.id === 'desk_workstation_1' ? 60_000 : 25_000;
          assignAnchorMove(
            m,
            anchor,
            'typing',
            `Returning to ${anchor.label}`,
            navGrid,
            anchors,
            dur
          );
          m.manualOverrideUntil = now + dur;
        }
      });
      return;
    }

    if (cmd.type === 'pause_ambient' || cmd.type === 'resume_ambient') return;

    const targetId = cmd.agentId || selectedAgentId || agents[0]?.id;
    const targetAgent = agents.find((a) => a.id === targetId);
    const m = targetId ? map.get(targetId) : undefined;
    if (!targetAgent || !m) return;

    if (cmd.type === 'sit_at_desk') {
      const anchor = getAnchorById('desk_workstation_1', anchors)!;
      assignAnchorMove(m, anchor, 'sitting', 'Sitting at workstation desk', navGrid, anchors, 60_000);
      m.manualOverrideUntil = now + 60_000;
      onAgentVisualTransition(targetAgent.id, m.visualState, m.activityLabel, anchor.id, m.position, m.facingDeg);
    } else if (cmd.type === 'come_here') {
      const anchor = getAnchorById('floor_center_2', anchors)!;
      assignAnchorMove(m, anchor, 'relaxing', 'Standing at center floor', navGrid, anchors, 18_000);
      m.manualOverrideUntil = now + 18_000;
      onAgentVisualTransition(targetAgent.id, m.visualState, m.activityLabel, anchor.id, m.position, m.facingDeg);
    } else if (cmd.type === 'go_read') {
      const anchor = getAnchorById('bookshelf_reading', anchors)!;
      assignAnchorMove(m, anchor, 'reading', 'Reading at the bookshelf', navGrid, anchors, 24_000);
      m.manualOverrideUntil = now + 24_000;
      onAgentVisualTransition(targetAgent.id, m.visualState, m.activityLabel, anchor.id, m.position, m.facingDeg);
    } else if (cmd.type === 'open_wardrobe') {
      const anchor = getAnchorById('wardrobe_inspect', anchors)!;
      assignAnchorMove(
        m,
        anchor,
        'inspecting',
        'Opening top-left wardrobe',
        navGrid,
        anchors,
        18_000
      );
      m.manualOverrideUntil = now + 18_000;
      onAgentVisualTransition(targetAgent.id, m.visualState, m.activityLabel, anchor.id, m.position, m.facingDeg);
    }
  }, [behaviorCommand, agents, selectedAgentId, navGrid, anchors, scene.objects.length, onAgentVisualTransition]);

  useFrame((_state, delta) => {
    // Never pathfind until room furniture objects are loaded into the scene
    if (scene.objects.length === 0) return;

    stepAgentMotions(
      agents,
      motionRef.current,
      navGrid,
      anchors,
      delta,
      globalAmbientPaused,
      (agentId, visualState, activity, location) => {
        const m = motionRef.current.get(agentId);
        if (!m) return;
        onAgentVisualTransition(
          agentId,
          visualState,
          activity,
          location,
          [
            Number(m.position[0].toFixed(2)),
            Number(m.position[1].toFixed(2)),
            Number(m.position[2].toFixed(2)),
          ],
          Math.round(m.facingDeg)
        );
      }
    );

    let chairOccupied = false;
    let wardrobeOpen = false;
    for (const m of motionRef.current.values()) {
      if (
        m.targetAnchorId === 'desk_workstation_1' &&
        m.path.length === 0 &&
        (m.visualState === 'sitting' || m.visualState === 'typing')
      ) {
        chairOccupied = true;
      }
      if (
        m.targetAnchorId === 'wardrobe_inspect' &&
        m.path.length === 0 &&
        m.visualState === 'inspecting'
      ) {
        wardrobeOpen = true;
      }
    }

    if (chairOccupied !== chairOccupiedRef.current) {
      chairOccupiedRef.current = chairOccupied;
      onChairOccupiedChange?.(chairOccupied);
    }
    if (wardrobeOpen !== wardrobeOpenRef.current) {
      wardrobeOpenRef.current = wardrobeOpen;
      onWardrobeOpenChange?.(wardrobeOpen);
    }
  });

  const assetMap = useMemo(() => {
    const m = new Map<string, CharacterAsset>();
    assets.forEach((a) => m.set(a.id, a));
    return m;
  }, [assets]);

  return (
    <group>
      {agents
        .filter((a) => !a.isArchived)
        .map((agent) => (
          <AgentCharacterMesh
            key={agent.id}
            agent={agent}
            asset={assetMap.get(agent.characterAssetId)}
            motionRef={motionRef}
            isSelected={agent.id === selectedAgentId}
            onSelectAgent={onSelectAgent}
          />
        ))}
    </group>
  );
}
