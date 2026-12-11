import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomObject } from '../../../types/scene';
import {
  createACUnitTexture,
  createDeskTopTexture,
  createKeyboardTexture,
  createLaptopScreenTexture,
  createPixelDitherTexture,
  createPurifierVentTexture,
} from '../voxelTextures';

export function VoxelAirPurifier({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const bodyTex = useMemo(
    () => createDeskTopTexture(object.color || '#f5f6f8', 1, 2),
    [object.color]
  );
  const ventTex = useMemo(() => createPurifierVentTexture('#cbd5e1'), []);
  const topTex = useMemo(
    () => createPurifierVentTexture(object.secondaryColor || '#334155'),
    [object.secondaryColor]
  );
  return (
    <group>
      {/* Sleek white cylindrical-voxel tower body */}
      <mesh position={[0, dy * 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx, dy * 0.96, dz]} />
        <meshStandardMaterial map={bodyTex} roughness={0.8} />
      </mesh>
      {/* Top dark fan grille */}
      <mesh position={[0, dy * 0.96, 0]}>
        <boxGeometry args={[dx * 0.78, 0.06, dz * 0.78]} />
        <meshStandardMaterial map={topTex} roughness={0.85} />
      </mesh>
      {/* Subtle intake vent band */}
      <mesh position={[-dx / 2 - 0.01, dy * 0.38, 0]}>
        <boxGeometry args={[0.02, dy * 0.42, dz * 0.68]} />
        <meshStandardMaterial map={ventTex} roughness={0.85} />
      </mesh>
      {/* Clean-air indicator LED */}
      <mesh position={[-dx / 2 - 0.015, dy * 0.82, 0]}>
        <boxGeometry args={[0.03, 0.06, 0.14]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

export function VoxelAirConditioner({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const acTex = useMemo(() => createACUnitTexture(object.color || '#f4f6f8'), [object.color]);
  const louverTex = useMemo(
    () => createPixelDitherTexture(object.secondaryColor || '#cbd5e1', 2, 1),
    [object.secondaryColor]
  );
  return (
    <group>
      <mesh position={[0, dy / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx, dy, dz]} />
        <meshStandardMaterial map={acTex} roughness={0.78} />
      </mesh>
      {/* Lower air deflector vent */}
      <mesh position={[dx / 2 - 0.04, dy * 0.18, 0]}>
        <boxGeometry args={[0.1, 0.14, dz * 0.88]} />
        <meshStandardMaterial map={louverTex} roughness={0.85} />
      </mesh>
      {/* Digital temperature LED readout */}
      <mesh position={[dx / 2 + 0.01, dy * 0.68, dz * 0.34]}>
        <boxGeometry args={[0.02, 0.14, 0.28]} />
        <meshStandardMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={0.9} />
      </mesh>
    </group>
  );
}

export function VoxelCeilingFan({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const bladesRef = useRef<THREE.Group>(null);
  const bladeTex = useMemo(
    () => createPixelDitherTexture(object.color || '#9ca3af', 2, 1),
    [object.color]
  );
  const hubTex = useMemo(
    () => createPixelDitherTexture(object.secondaryColor || '#27303f', 1, 1),
    [object.secondaryColor]
  );

  useFrame((_state, delta) => {
    if (bladesRef.current) {
      bladesRef.current.rotation.y += delta * 2.4;
    }
  });

  const bladeLen = Math.max(dx, dz) * 0.44;

  return (
    <group>
      {/* Ceiling canopy & downrod */}
      <mesh position={[0, dy - 0.12, 0]}>
        <boxGeometry args={[0.35, 0.2, 0.35]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
      </mesh>
      <mesh position={[0, dy * 0.55, 0]}>
        <boxGeometry args={[0.12, dy * 0.75, 0.12]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.75} />
      </mesh>
      {/* Motor hub + 3 spinning blades (8-bit octagonal block hub) */}
      <group ref={bladesRef} position={[0, 0.18, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.35, 0.35, 0.24, 6]} />
          <meshStandardMaterial map={hubTex} roughness={0.8} flatShading />
        </mesh>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((angle, i) => (
          <group key={i} rotation={[0, angle, 0]}>
            <mesh position={[bladeLen / 2 + 0.28, 0, 0]} castShadow>
              <boxGeometry args={[bladeLen, 0.05, 0.34]} />
              <meshStandardMaterial map={bladeTex} roughness={0.8} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

export function VoxelLaptop({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const screenColor = object.secondaryColor || '#38bdf8';
  const chassisTex = useMemo(
    () => createPixelDitherTexture(object.color || '#1e2430', 1, 1),
    [object.color]
  );
  const deckTex = useMemo(() => createKeyboardTexture('#94a3b8'), []);
  const screenTex = useMemo(() => createLaptopScreenTexture(screenColor), [screenColor]);

  return (
    <group>
      {/* Base keyboard deck */}
      <mesh position={[0, 0.05, 0]} castShadow>
        <boxGeometry args={[dx, 0.08, dz]} />
        <meshStandardMaterial map={deckTex} roughness={0.8} />
      </mesh>
      {/* Angled display lid */}
      <group position={[0, 0.08, dz * 0.44]} rotation={[-0.22, 0, 0]}>
        <mesh position={[0, dy * 0.45, 0]} castShadow>
          <boxGeometry args={[dx, dy * 0.85, 0.06]} />
          <meshStandardMaterial map={chassisTex} roughness={0.78} />
        </mesh>
        <mesh position={[0, dy * 0.45, -0.035]}>
          <boxGeometry args={[dx * 0.88, dy * 0.72, 0.02]} />
          <meshStandardMaterial
            map={screenTex}
            emissiveMap={screenTex}
            emissive="#ffffff"
            emissiveIntensity={0.85}
            roughness={0.6}
          />
        </mesh>
      </group>
    </group>
  );
}

export function VoxelRouter({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const bodyTex = useMemo(
    () => createPixelDitherTexture(object.color || '#1b1d22', 1, 1),
    [object.color]
  );
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow>
        <boxGeometry args={[dx, 0.18, dz]} />
        <meshStandardMaterial map={bodyTex} roughness={0.82} />
      </mesh>
      {[-dz * 0.28, dz * 0.28].map((az, i) => (
        <mesh key={i} position={[-dx * 0.25, dy * 0.55, az]}>
          <boxGeometry args={[0.05, dy * 0.8, 0.05]} />
          <meshStandardMaterial map={bodyTex} roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[dx / 2 + 0.01, 0.1, 0]}>
        <boxGeometry args={[0.02, 0.05, dz * 0.4]} />
        <meshStandardMaterial
          color={object.secondaryColor || '#38bdf8'}
          emissive={object.secondaryColor || '#38bdf8'}
          emissiveIntensity={1.5}
        />
      </mesh>
    </group>
  );
}

export function VoxelLamp({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const isSconce = object.appearance === 'wall_sconce';
  const bodyTex = useMemo(
    () =>
      createPixelDitherTexture(
        object.color || (isSconce ? '#23262d' : '#b43a3a'),
        1,
        1
      ),
    [object.color, isSconce]
  );

  if (isSconce) {
    return (
      <group>
        <mesh position={[0, dy * 0.5, 0]} castShadow>
          <boxGeometry args={[dx, dy, dz]} />
          <meshStandardMaterial map={bodyTex} roughness={0.82} />
        </mesh>
        <mesh position={[-dx * 0.2, dy * 0.45, 0]}>
          <boxGeometry args={[dx * 0.65, dy * 0.55, dz * 0.65]} />
          <meshStandardMaterial
            color="#fffbeb"
            emissive={object.secondaryColor || '#fde68a'}
            emissiveIntensity={1.4}
          />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[dx * 0.7, 0.12, dz * 0.7]} />
        <meshStandardMaterial map={bodyTex} roughness={0.82} />
      </mesh>
      <mesh position={[0, dy * 0.45, 0]} rotation={[0, 0, -0.25]} castShadow>
        <boxGeometry args={[0.08, dy * 0.75, 0.08]} />
        <meshStandardMaterial map={bodyTex} roughness={0.82} />
      </mesh>
      <mesh position={[-0.12, dy * 0.82, 0]} castShadow>
        <boxGeometry args={[dx * 0.55, 0.25, dz * 0.55]} />
        <meshStandardMaterial
          map={bodyTex}
          emissive={object.secondaryColor || '#fef08a'}
          emissiveIntensity={0.45}
        />
      </mesh>
    </group>
  );
}

export function VoxelSwitchboard({
  object,
  lightsOn,
}: {
  object: RoomObject;
  lightsOn: boolean;
}) {
  const [dx, dy, dz] = object.dimensions;
  const indicatorColor = lightsOn ? '#22c55e' : '#ef4444';
  const plateTex = useMemo(
    () => createDeskTopTexture(object.color || '#f4f4f5', 1, 1),
    [object.color]
  );

  return (
    <group>
      {/* White wall switchboard plate */}
      <mesh position={[0, dy / 2, 0]} castShadow>
        <boxGeometry args={[dx, dy, dz]} />
        <meshStandardMaterial map={plateTex} roughness={0.78} />
      </mesh>

      {/* Row of 4 rocker switches facing -X into the room */}
      {[-0.3, -0.1, 0.1, 0.3].map((sz, i) => (
        <mesh
          key={i}
          position={[-dx / 2 - 0.015, dy * 0.5, sz * dz]}
          rotation={[0, 0, lightsOn ? 0.22 : -0.22]}
        >
          <boxGeometry args={[0.04, dy * 0.28, dz * 0.12]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
        </mesh>
      ))}

      {/* Power status indicator dot */}
      <mesh position={[-dx / 2 - 0.02, dy * 0.78, 0]}>
        <boxGeometry args={[0.03, 0.06, 0.12]} />
        <meshStandardMaterial
          color={indicatorColor}
          emissive={indicatorColor}
          emissiveIntensity={1.6}
        />
      </mesh>
    </group>
  );
}
