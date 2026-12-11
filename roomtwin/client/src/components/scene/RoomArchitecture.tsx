import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CutawayMode, RoomArchitecture as RoomArchType, WallAttachment } from '../../types/scene';
import {
  createMarbleFloorTexture,
  createPixelDitherTexture,
  createPixelPlasterTexture,
  createTealDamaskTexture,
} from './voxelTextures';

interface RoomArchitectureProps {
  architecture: RoomArchType;
  cutawayMode: CutawayMode;
  showCeiling: boolean;
  lightsOn: boolean;
  onWallVisibilityChange?: (hiddenWalls: Record<WallAttachment, boolean>) => void;
}

const WALL_THICKNESS = 0.25;
const CUTAWAY_HEIGHT = 0.55;

export function RoomArchitecture({
  architecture,
  cutawayMode,
  showCeiling,
  lightsOn,
  onWallVisibilityChange,
}: RoomArchitectureProps) {
  const { length: L, width: W, height: H } = architecture.dimensions;

  const westRef = useRef<THREE.Mesh>(null);
  const eastRef = useRef<THREE.Mesh>(null);
  const northRef = useRef<THREE.Mesh>(null);
  const southRef = useRef<THREE.Mesh>(null);
  const prevHiddenRef = useRef<string>('');

  const marbleTexture = useMemo(
    () => createMarbleFloorTexture(architecture.floor.color, architecture.floor.secondaryColor),
    [architecture.floor.color, architecture.floor.secondaryColor]
  );

  const damaskTexture = useMemo(
    () =>
      createTealDamaskTexture(
        architecture.accentWall.color,
        architecture.accentWall.secondaryColor || '#a49b80'
      ),
    [architecture.accentWall.color, architecture.accentWall.secondaryColor]
  );

  const wallPlasterTexture = useMemo(
    () => createPixelPlasterTexture(architecture.wallColor, 6, 4),
    [architecture.wallColor]
  );

  const accentSolidTexture = useMemo(
    () => createPixelPlasterTexture(architecture.accentWall.color, 6, 4),
    [architecture.accentWall.color]
  );

  const floorSolidTexture = useMemo(
    () => createPixelDitherTexture(architecture.floor.color, 7, 6),
    [architecture.floor.color]
  );

  const plinthTexture = useMemo(() => createPixelDitherTexture('#1d2430', 8, 2), []);
  const ceilingTexture = useMemo(
    () => createPixelPlasterTexture(architecture.ceiling.color, 6, 6),
    [architecture.ceiling.color]
  );
  const ceilingAccentTexture = useMemo(
    () => createPixelDitherTexture(architecture.ceiling.accentColor, 4, 1),
    [architecture.ceiling.accentColor]
  );

  const getWallMaterialProps = (wallId: WallAttachment) => {
    const isAccent = architecture.accentWall.wall === wallId;
    if (isAccent && architecture.accentWall.pattern === 'damask_teal') {
      return {
        map: damaskTexture,
        color: '#ffffff',
        roughness: 0.94,
      };
    }
    if (isAccent) {
      return {
        map: accentSolidTexture,
        color: '#ffffff',
        roughness: 0.94,
      };
    }
    return {
      map: wallPlasterTexture,
      color: '#ffffff',
      roughness: 0.95,
    };
  };

  useFrame(({ camera }) => {
    const hidden: Record<WallAttachment, boolean> = {
      none: false,
      ceiling: !showCeiling,
      west_x0: false,
      east_xMax: false,
      north_z0: false,
      south_zMax: false,
    };

    if (cutawayMode === 'auto') {
      hidden.west_x0 = camera.position.x < 0.8;
      hidden.east_xMax = camera.position.x > L - 0.8;
      hidden.north_z0 = camera.position.z < 0.8;
      hidden.south_zMax = camera.position.z > W - 0.8;
    } else if (cutawayMode === 'open_front') {
      hidden.south_zMax = true;
      hidden.west_x0 = false;
      hidden.east_xMax = false;
      hidden.north_z0 = false;
    }

    const updateWallMesh = (mesh: THREE.Mesh | null, isCut: boolean) => {
      if (!mesh) return;
      const targetScaleY = isCut ? CUTAWAY_HEIGHT / H : 1;
      mesh.scale.y = THREE.MathUtils.lerp(mesh.scale.y, targetScaleY, 0.2);
      mesh.position.y = (H * mesh.scale.y) / 2;
    };

    updateWallMesh(westRef.current, hidden.west_x0);
    updateWallMesh(eastRef.current, hidden.east_xMax);
    updateWallMesh(northRef.current, hidden.north_z0);
    updateWallMesh(southRef.current, hidden.south_zMax);

    const sig = `${hidden.west_x0}-${hidden.east_xMax}-${hidden.north_z0}-${hidden.south_zMax}-${hidden.ceiling}`;
    if (sig !== prevHiddenRef.current) {
      prevHiddenRef.current = sig;
      onWallVisibilityChange?.(hidden);
    }
  });

  const westProps = getWallMaterialProps('west_x0');
  const eastProps = getWallMaterialProps('east_xMax');
  const northProps = getWallMaterialProps('north_z0');
  const southProps = getWallMaterialProps('south_zMax');

  return (
    <group>
      {/* Diorama voxel plinth beneath the room */}
      <mesh position={[L / 2, -0.26, W / 2]} receiveShadow>
        <boxGeometry args={[L + 0.8, 0.4, W + 0.8]} />
        <meshStandardMaterial map={plinthTexture} roughness={0.95} />
      </mesh>

      {/* Marble-style floor (Y = 0) */}
      <mesh position={[L / 2, -0.03, W / 2]} receiveShadow>
        <boxGeometry args={[L, 0.06, W]} />
        <meshStandardMaterial
          map={architecture.floor.style === 'marble' ? marbleTexture : floorSolidTexture}
          color="#ffffff"
          roughness={0.85}
          metalness={0.0}
        />
      </mesh>

      {/* West Wall (X = 0) */}
      <mesh
        ref={westRef}
        position={[-WALL_THICKNESS / 2, H / 2, W / 2]}
        receiveShadow
        castShadow
      >
        <boxGeometry args={[WALL_THICKNESS, H, W + WALL_THICKNESS * 2]} />
        <meshStandardMaterial {...westProps} />
      </mesh>

      {/* East Wall (X = L) — Teal Damask Accent Wall by default */}
      <mesh
        ref={eastRef}
        position={[L + WALL_THICKNESS / 2, H / 2, W / 2]}
        receiveShadow
        castShadow
      >
        <boxGeometry args={[WALL_THICKNESS, H, W + WALL_THICKNESS * 2]} />
        <meshStandardMaterial {...eastProps} />
      </mesh>

      {/* North Wall (Z = 0) — Wardrobe & Inner Door wall */}
      <mesh
        ref={northRef}
        position={[L / 2, H / 2, -WALL_THICKNESS / 2]}
        receiveShadow
        castShadow
      >
        <boxGeometry args={[L, H, WALL_THICKNESS]} />
        <meshStandardMaterial {...northProps} />
      </mesh>

      {/* South Wall (Z = W) — Work Desk, Mirror & Chalkboard wall */}
      <mesh
        ref={southRef}
        position={[L / 2, H / 2, W + WALL_THICKNESS / 2]}
        receiveShadow
        castShadow
      >
        <boxGeometry args={[L, H, WALL_THICKNESS]} />
        <meshStandardMaterial {...southProps} />
      </mesh>

      {/* Protruding naked white wall beside the washroom gate (deeper than 1.1 ft bookshelves) */}
      <mesh position={[0.88, (H - 0.2) / 2, 2.8]} castShadow receiveShadow>
        <boxGeometry args={[1.76, H - 0.2, 1.55]} />
        <meshStandardMaterial map={wallPlasterTexture} roughness={0.95} />
      </mesh>

      {/* Blue-and-White False Ceiling (shown in full or subtle cutaway rim) */}
      {architecture.ceiling.style === 'false_ceiling_blue_white' && (
        <group>
          {/* Always-visible slim ceiling crown molding showing the signature sky-blue border */}
          <mesh position={[L / 2, H - 0.14, 0.18]}>
            <boxGeometry args={[L - 0.4, 0.22, 0.22]} />
            <meshStandardMaterial map={ceilingAccentTexture} roughness={0.88} />
          </mesh>
          <mesh position={[L - 0.18, H - 0.14, W / 2]}>
            <boxGeometry args={[0.22, 0.22, W - 0.4]} />
            <meshStandardMaterial map={ceilingAccentTexture} roughness={0.88} />
          </mesh>
          <mesh position={[0.18, H - 0.14, W / 2]}>
            <boxGeometry args={[0.22, 0.22, W - 0.4]} />
            <meshStandardMaterial map={ceilingAccentTexture} roughness={0.88} />
          </mesh>

          {showCeiling && (
            <group>
              {/* Main white upper ceiling slab */}
              <mesh position={[L / 2, H + 0.08, W / 2]} receiveShadow>
                <boxGeometry args={[L + 0.4, 0.16, W + 0.4]} />
                <meshStandardMaterial map={ceilingTexture} roughness={0.9} />
              </mesh>
              {/* Stepped blue false-ceiling recessed tray beams */}
              <mesh position={[L * 0.48, H - 0.25, W * 0.35]}>
                <boxGeometry args={[L * 0.52, 0.35, 1.4]} />
                <meshStandardMaterial map={ceilingAccentTexture} roughness={0.88} />
              </mesh>
              <mesh position={[L * 0.52, H - 0.25, W * 0.65]}>
                <boxGeometry args={[L * 0.48, 0.35, 1.4]} />
                <meshStandardMaterial map={ceilingAccentTexture} roughness={0.88} />
              </mesh>
              {/* Recessed 8-bit square pixel LED downlights */}
              {[
                [3.2, 2.5],
                [10.5, 2.5],
                [3.2, 9.5],
                [10.5, 9.5],
              ].map(([lx, lz], i) => (
                <mesh key={i} position={[lx, H - 0.03, lz]}>
                  <boxGeometry args={[0.56, 0.06, 0.56]} />
                  <meshStandardMaterial
                    color={lightsOn ? '#ffefb5' : '#64748b'}
                    emissive="#ffd166"
                    emissiveIntensity={lightsOn ? 1.2 : 0}
                  />
                </mesh>
              ))}
            </group>
          )}
        </group>
      )}

      {/* Subtle Purple/Pink Ambient Workstation Lights */}
      {architecture.ambientLighting.map((light, idx) => (
        <pointLight
          key={idx}
          position={light.position}
          color={light.color}
          intensity={light.intensity}
          distance={7.5}
          decay={1.8}
        />
      ))}
    </group>
  );
}
