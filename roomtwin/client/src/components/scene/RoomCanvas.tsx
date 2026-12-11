import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  CameraPreferences,
  CameraPreset,
  CutawayMode,
  EditorMode,
  RoomScene,
  WallAttachment,
} from '../../types/scene';
import { AgentProfile, CharacterAsset, VisualState } from '../../types/agents';
import { RoomBehaviorCommand } from '../../engine/ambientActivityEngine';
import { RoomArchitecture } from './RoomArchitecture';
import { RoomAgentsLayer } from './RoomAgentsLayer';
import { VoxelObjectRenderer } from './VoxelObjectRenderer';
import { Retro8BitPostProcess } from './Retro8BitPostProcess';

interface RoomCanvasProps {
  scene: RoomScene;
  mode: EditorMode;
  lightsOn: boolean;
  selectedObjectId: string | null;
  agents: AgentProfile[];
  characterAssets: CharacterAsset[];
  selectedAgentId: string | null;
  globalAmbientPaused: boolean;
  behaviorCommand: { cmd: RoomBehaviorCommand; seq: number } | null;
  cameraPrefs: CameraPreferences;
  cameraCommand: { preset: CameraPreset; seq: number } | null;
  onSelectObject: (id: string | null) => void;
  onSelectAgent: (id: string | null) => void;
  onAgentVisualTransition: (
    agentId: string,
    visualState: VisualState,
    currentActivity: string,
    location: string,
    position: [number, number, number],
    facingDeg: number
  ) => void;
  onToggleLights: () => void;
  onObjectPositionChange: (id: string, position: [number, number, number]) => void;
  onCameraPrefsChange: (prefs: Partial<CameraPreferences>) => void;
}

function getPresetPose(
  preset: CameraPreset,
  L: number,
  W: number,
  H: number
): { position: [number, number, number]; target: [number, number, number] } {
  const cx = L / 2;
  const cy = H * 0.45;
  const cz = W / 2;
  const deskX = L * 0.48;

  switch (preset) {
    case 'top':
      return { position: [cx, H + 22, cz + 0.5], target: [cx, 0, cz] };
    case 'desk':
      return { position: [deskX - 3.0, 6.6, 3.0], target: [deskX, 3.2, W - 0.5] };
    case 'bed':
      return { position: [L - 10.5, 7.4, 9.2], target: [L - 2.6, 2.2, 5.2] };
    case 'shelves':
      return { position: [11.2, 6.2, 8.2], target: [0.5, 4.4, 7.8] };
    case 'isometric':
    default:
      return { position: [3.0, 19.5, W + 15.5], target: [cx, cy, cz] };
  }
}

interface CameraRigProps {
  dimensions: { length: number; width: number; height: number };
  cameraPrefs: CameraPreferences;
  cameraCommand: { preset: CameraPreset; seq: number } | null;
  onCameraPrefsChange: (prefs: Partial<CameraPreferences>) => void;
}

function CameraRig({
  dimensions,
  cameraPrefs,
  cameraCommand,
  onCameraPrefsChange,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      camera.position.set(...cameraPrefs.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...cameraPrefs.target);
        controlsRef.current.update();
      }
      initializedRef.current = true;
    }
  }, [camera, cameraPrefs.position, cameraPrefs.target]);

  useEffect(() => {
    if (!cameraCommand) return;
    const pose = getPresetPose(
      cameraCommand.preset,
      dimensions.length,
      dimensions.width,
      dimensions.height
    );
    camera.position.set(...pose.position);
    if (controlsRef.current) {
      controlsRef.current.target.set(...pose.target);
      controlsRef.current.update();
    }
    onCameraPrefsChange({ position: pose.position, target: pose.target });
  }, [cameraCommand, camera, dimensions.length, dimensions.width, dimensions.height, onCameraPrefsChange]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={46}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onEnd={() => {
        if (!controlsRef.current) return;
        const p = camera.position;
        const t = controlsRef.current.target;
        onCameraPrefsChange({
          position: [
            Number(p.x.toFixed(2)),
            Number(p.y.toFixed(2)),
            Number(p.z.toFixed(2)),
          ],
          target: [
            Number(t.x.toFixed(2)),
            Number(t.y.toFixed(2)),
            Number(t.z.toFixed(2)),
          ],
        });
      }}
    />
  );
}

export function RoomCanvas({
  scene,
  mode,
  lightsOn,
  selectedObjectId,
  agents,
  characterAssets,
  selectedAgentId,
  globalAmbientPaused,
  behaviorCommand,
  cameraPrefs,
  cameraCommand,
  onSelectObject,
  onSelectAgent,
  onAgentVisualTransition,
  onToggleLights,
  onObjectPositionChange,
  onCameraPrefsChange,
}: RoomCanvasProps) {
  const [hiddenWalls, setHiddenWalls] = useState<Record<WallAttachment, boolean>>({
    none: false,
    ceiling: false,
    west_x0: false,
    east_xMax: false,
    north_z0: false,
    south_zMax: true,
  });
  const [chairOccupied, setChairOccupied] = useState(false);
  const [agentWardrobeOpen, setAgentWardrobeOpen] = useState(false);
  const [manualWardrobeOpen, setManualWardrobeOpen] = useState(false);

  const handleWallVisibility = useCallback((next: Record<WallAttachment, boolean>) => {
    setHiddenWalls(next);
  }, []);

  const { length: L, width: W, height: H } = scene.architecture.dimensions;

  return (
    <div className="relative h-full w-full bg-gradient-to-b from-[#0d1118] via-[#121822] to-[#0b0f14]">
      <Canvas
        shadows="basic"
        flat
        dpr={1}
        camera={{
          fov: 38,
          near: 0.1,
          far: 150,
          position: cameraPrefs.position,
        }}
        gl={{
          antialias: false,
          toneMapping: THREE.NoToneMapping,
          toneMappingExposure: 1.0,
        }}
        onPointerMissed={() => {
          onSelectObject(null);
          onSelectAgent(null);
        }}
      >
        <color attach="background" args={['#0e131b']} />
        <fog attach="fog" args={['#0e131b', 38, 80]} />

        {/* Warm yellow room lighting (controlled by room switchboard) */}
        <ambientLight intensity={lightsOn ? 0.72 : 0.18} color={lightsOn ? '#ffe4a8' : '#94a3b8'} />
        <hemisphereLight args={[lightsOn ? '#ffdf9a' : '#475569', '#3a3026', lightsOn ? 0.45 : 0.1]} />
        <directionalLight
          position={[L * 0.65, H + 12, W + 8]}
          intensity={lightsOn ? 1.25 : 0.18}
          color={lightsOn ? '#ffe6ad' : '#cbd5e1'}
          castShadow
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
          shadow-camera-near={1}
          shadow-camera-far={45}
          shadow-bias={-0.001}
        />
        <directionalLight position={[-10, 10, -8]} intensity={lightsOn ? 0.38 : 0.08} color={lightsOn ? '#ffd98e' : '#cbd5e1'} />

        <RoomArchitecture
          architecture={scene.architecture}
          cutawayMode={cameraPrefs.cutawayMode as CutawayMode}
          showCeiling={cameraPrefs.showCeiling}
          lightsOn={lightsOn}
          onWallVisibilityChange={handleWallVisibility}
        />

        {scene.objects.map((obj) => (
          <VoxelObjectRenderer
            key={obj.id}
            object={obj}
            isSelected={obj.id === selectedObjectId}
            chairOccupied={obj.type === 'chair' ? chairOccupied : false}
            wardrobeOpen={obj.type === 'wardrobe' ? agentWardrobeOpen || manualWardrobeOpen : false}
            mode={mode}
            lightsOn={lightsOn}
            hiddenWalls={hiddenWalls}
            onSelect={(id) => onSelectObject(id)}
            onToggleLights={onToggleLights}
            onToggleWardrobe={() => setManualWardrobeOpen((v) => !v)}
            onTransformEnd={onObjectPositionChange}
          />
        ))}

        <RoomAgentsLayer
          scene={scene}
          agents={agents}
          assets={characterAssets}
          selectedAgentId={selectedAgentId}
          globalAmbientPaused={globalAmbientPaused}
          behaviorCommand={behaviorCommand}
          onSelectAgent={(id) => onSelectAgent(id)}
          onChairOccupiedChange={setChairOccupied}
          onWardrobeOpenChange={setAgentWardrobeOpen}
          onAgentVisualTransition={onAgentVisualTransition}
        />

        <CameraRig
          dimensions={scene.architecture.dimensions}
          cameraPrefs={cameraPrefs}
          cameraCommand={cameraCommand}
          onCameraPrefsChange={onCameraPrefsChange}
        />

        <Retro8BitPostProcess pixelSize={3} colorLevels={10} />
      </Canvas>
    </div>
  );
}
