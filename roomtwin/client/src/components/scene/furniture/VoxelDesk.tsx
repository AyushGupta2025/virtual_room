import { useMemo } from 'react';
import { RoomObject } from '../../../types/scene';
import {
  createDeskTopTexture,
  createDrawerFrontTexture,
  createKeyboardTexture,
  createPixelDitherTexture,
  createWoodGrainTexture,
} from '../voxelTextures';

export function VoxelDesk({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const topH = 0.16;
  const drawerW = Math.min(1.35, dx * 0.28);
  const legH = dy - topH;
  const glowColor = (object.metadata?.glowColor as string) || '#e633c6';
  const darkWood = object.secondaryColor || '#33221a';

  const topTex = useMemo(() => createDeskTopTexture(object.color, 3, 2), [object.color]);
  const woodTex = useMemo(() => createWoodGrainTexture(darkWood, 2, 2), [darkWood]);
  const drawerTex = useMemo(() => createDrawerFrontTexture('#e5e1d6'), []);
  const matTex = useMemo(() => createPixelDitherTexture('#181b20', 3, 2), []);
  const kbTex = useMemo(() => createKeyboardTexture('#eceef2'), []);

  return (
    <group>
      {/* Clean white tabletop */}
      <mesh position={[0, dy - topH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx, topH, dz]} />
        <meshStandardMaterial map={topTex} roughness={0.85} />
      </mesh>

      {/* Dark side frame panels */}
      <mesh position={[-dx / 2 + 0.08, legH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.14, legH, dz - 0.08]} />
        <meshStandardMaterial map={woodTex} roughness={0.88} />
      </mesh>

      {/* Back modesty panel */}
      <mesh position={[0, legH * 0.65, dz / 2 - 0.08]} castShadow receiveShadow>
        <boxGeometry args={[dx - 0.2, legH * 0.6, 0.1]} />
        <meshStandardMaterial map={woodTex} roughness={0.88} />
      </mesh>

      {/* 4-Drawer pedestal on the +X side (matching photos 4 & 7) */}
      <group position={[dx / 2 - drawerW / 2 - 0.04, legH / 2, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[drawerW, legH, dz - 0.08]} />
          <meshStandardMaterial map={woodTex} roughness={0.88} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const fy = -legH / 2 + (legH / 4) * (i + 0.5);
          return (
            <group key={i} position={[0, fy, -dz / 2 + 0.03]}>
              <mesh>
                <boxGeometry args={[drawerW - 0.14, legH / 4 - 0.08, 0.06]} />
                <meshStandardMaterial map={drawerTex} roughness={0.82} />
              </mesh>
              <mesh position={[0, 0, -0.04]}>
                <boxGeometry args={[0.09, 0.09, 0.05]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Purple/pink LED ambient strip beneath desk + subtle floor spill */}
      <mesh position={[-drawerW * 0.35, dy - topH - 0.06, dz / 2 - 0.15]}>
        <boxGeometry args={[dx - drawerW - 0.3, 0.09, 0.14]} />
        <meshStandardMaterial
          color={glowColor}
          emissive={glowColor}
          emissiveIntensity={2.8}
        />
      </mesh>
      <mesh position={[-drawerW * 0.35, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[dx - drawerW - 0.2, dz * 0.95]} />
        <meshBasicMaterial color={glowColor} transparent opacity={0.22} />
      </mesh>
      <pointLight
        position={[-drawerW * 0.35, dy * 0.5, 0]}
        color={glowColor}
        intensity={4.5}
        distance={6}
        decay={1.6}
      />

      {/* Dark desk pad + 8-bit mechanical keyboard + purple-lit mouse */}
      <mesh position={[-0.35, dy + 0.015, -0.15]} receiveShadow>
        <boxGeometry args={[2.3, 0.025, 1.05]} />
        <meshStandardMaterial map={matTex} roughness={0.94} />
      </mesh>
      <mesh position={[-0.2, dy + 0.05, -0.25]} castShadow>
        <boxGeometry args={[0.95, 0.06, 0.36]} />
        <meshStandardMaterial map={kbTex} roughness={0.75} />
      </mesh>
      <mesh position={[-1.05, dy + 0.05, -0.2]} castShadow>
        <boxGeometry args={[0.2, 0.06, 0.3]} />
        <meshStandardMaterial
          color="#262626"
          emissive={glowColor}
          emissiveIntensity={0.9}
        />
      </mesh>
    </group>
  );
}
