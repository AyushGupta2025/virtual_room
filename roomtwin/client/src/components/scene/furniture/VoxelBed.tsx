import { useMemo } from 'react';
import { RoomObject } from '../../../types/scene';
import { createQuiltBlanketTexture, createWoodGrainTexture } from '../voxelTextures';

export function VoxelBed({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const frameH = dy * 0.52;
  const mattressH = dy * 0.34;
  const headboardH = dy * 1.15;
  const blanketColor = object.secondaryColor || '#5e2f87';

  const woodTex = useMemo(() => createWoodGrainTexture(object.color, 3, 1), [object.color]);
  const sheetTex = useMemo(() => createQuiltBlanketTexture('#b4b8be', 4, 3), []);
  const blanketTex = useMemo(() => createQuiltBlanketTexture(blanketColor, 3, 3), [blanketColor]);
  const throwTex = useMemo(() => createQuiltBlanketTexture('#c9502d', 2, 2), []);
  const pillowTex = useMemo(() => createQuiltBlanketTexture('#d9dde2', 2, 2), []);

  return (
    <group>
      {/* Dark wooden bed box frame */}
      <mesh position={[0, frameH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx, frameH, dz]} />
        <meshStandardMaterial map={woodTex} roughness={0.9} />
      </mesh>

      {/* Low wooden headboard on +X side (facing Teal Accent Wall) */}
      <mesh position={[dx / 2 - 0.14, headboardH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.28, headboardH, dz]} />
        <meshStandardMaterial map={woodTex} roughness={0.88} />
      </mesh>

      {/* Clean minimal bedsheet / mattress */}
      <mesh position={[-0.08, frameH + mattressH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx - 0.28, mattressH, dz - 0.14]} />
        <meshStandardMaterial map={sheetTex} roughness={0.95} />
      </mesh>

      {/* Neat geometric folded voxel blanket (simplified purple + terracotta accent) */}
      <mesh position={[-dx * 0.16, frameH + mattressH + 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx * 0.56, 0.16, dz - 0.1]} />
        <meshStandardMaterial map={blanketTex} roughness={0.94} />
      </mesh>
      <mesh position={[-dx * 0.24, frameH + mattressH + 0.17, -dz * 0.1]} castShadow receiveShadow>
        <boxGeometry args={[dx * 0.34, 0.06, dz * 0.45]} />
        <meshStandardMaterial map={throwTex} roughness={0.94} />
      </mesh>

      {/* Two neat pillows against headboard */}
      {[-dz * 0.23, dz * 0.23].map((pz, i) => (
        <mesh
          key={i}
          position={[dx / 2 - 0.8, frameH + mattressH + 0.16, pz]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.95, 0.28, dz * 0.36]} />
          <meshStandardMaterial map={pillowTex} roughness={0.94} />
        </mesh>
      ))}
    </group>
  );
}
