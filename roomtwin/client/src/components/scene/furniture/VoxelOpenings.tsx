import { useMemo } from 'react';
import { RoomObject } from '../../../types/scene';
import {
  createChalkboardTexture,
  createCurtainTexture,
  createDeskTopTexture,
  createDoorPanelTexture,
  createGateSignTexture,
  createMirrorFrameTexture,
  createMirrorGlassTexture,
  createPixelDitherTexture,
  createPixelPlasterTexture,
  createRugTexture,
  createWallArtTexture,
  createWoodGrainTexture,
} from '../voxelTextures';

export function VoxelWindowCurtains({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const curtainTex = useMemo(
    () => createCurtainTexture(object.color, object.secondaryColor || '#ded4bf'),
    [object.color, object.secondaryColor]
  );
  const rodTex = useMemo(() => createWoodGrainTexture('#8c6239', 1, 2), []);

  return (
    <group>
      {/* Wooden curtain rod */}
      <mesh position={[dx * 0.45, dy - 0.18, 0]} castShadow>
        <boxGeometry args={[0.14, 0.14, dz + 0.4]} />
        <meshStandardMaterial map={rodTex} roughness={0.85} />
      </mesh>
      {/* Simplified voxel pleated curtains */}
      <mesh position={[dx * 0.35, (dy - 0.25) / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx * 0.75, dy - 0.25, dz]} />
        <meshStandardMaterial map={curtainTex} roughness={0.95} />
      </mesh>
    </group>
  );
}

export function VoxelDoor({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const isSideWall =
    object.wallAttachment === 'west_x0' ||
    object.wallAttachment === 'east_xMax' ||
    dx < dz;
  const isWestWall = object.wallAttachment === 'west_x0';
  const sideDir = isWestWall ? 1 : -1;
  const frameColor = object.secondaryColor || '#241812';
  const leafColor = object.color || '#3b2820';

  const gateLabel =
    (typeof object.metadata?.gateLabel === 'string' && object.metadata.gateLabel) ||
    (object.name.toLowerCase().includes('washroom') ? 'WASHROOM' : '');

  const signTex = useMemo(
    () => (gateLabel ? createGateSignTexture(gateLabel) : null),
    [gateLabel]
  );
  const doorTex = useMemo(
    () => createDoorPanelTexture(leafColor, frameColor),
    [leafColor, frameColor]
  );
  const frameTex = useMemo(() => createWoodGrainTexture(frameColor, 1, 2), [frameColor]);
  const bumpWallTex = useMemo(() => createPixelPlasterTexture('#f1f2ee', 2, 4), []);
  const transomTex = useMemo(() => createMirrorGlassTexture('#475569'), []);

  if (isSideWall) {
    const hasOutwardBump = dx > 0.55;
    const doorThick = hasOutwardBump ? 0.28 : dx;
    const doorCenterX = hasOutwardBump ? sideDir * (dx / 2 - doorThick / 2) : 0;
    const faceX = doorCenterX + sideDir * (doorThick / 2 + 0.025);

    return (
      <group>
        {/* Architectural wall bump-out when door protrudes outward from wall */}
        {hasOutwardBump && (
          <mesh
            position={[
              -sideDir * (doorThick / 2),
              (dy + 1.4) / 2,
              0,
            ]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[dx - doorThick, dy + 1.4, dz + 0.24]} />
            <meshStandardMaterial map={bumpWallTex} roughness={0.94} />
          </mesh>
        )}

        {/* Outer frame */}
        <mesh position={[doorCenterX, dy / 2, 0]} castShadow>
          <boxGeometry args={[doorThick, dy, dz]} />
          <meshStandardMaterial map={frameTex} roughness={0.85} />
        </mesh>
        {/* Glass transom top */}
        <mesh position={[doorCenterX, dy * 0.86, 0]}>
          <boxGeometry args={[doorThick + 0.04, dy * 0.18, dz * 0.82]} />
          <meshStandardMaterial map={transomTex} roughness={0.5} />
        </mesh>
        {/* Door leaf */}
        <mesh position={[doorCenterX, dy * 0.37, 0]}>
          <boxGeometry args={[doorThick + 0.04, dy * 0.72, dz * 0.86]} />
          <meshStandardMaterial map={doorTex} roughness={0.82} />
        </mesh>
        {/* Horizontal metallic inlay lines */}
        {[0.24, 0.42, 0.58].map((hy, idx) => (
          <mesh key={idx} position={[faceX, dy * hy, 0]}>
            <boxGeometry args={[0.02, 0.03, dz * 0.72]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.6} />
          </mesh>
        ))}
        <mesh position={[faceX, dy * 0.37, sideDir * dz * 0.16]}>
          <boxGeometry args={[0.02, dy * 0.7, 0.03]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.6} />
        </mesh>
        {signTex && (
          <mesh
            position={[doorCenterX + sideDir * (doorThick / 2 + 0.04), dy * 0.52, 0]}
            rotation={[0, isWestWall ? Math.PI / 2 : -Math.PI / 2, 0]}
          >
            <planeGeometry args={[dz * 0.76, 0.44]} />
            <meshBasicMaterial map={signTex} />
          </mesh>
        )}
        {/* Silver handle */}
        <mesh position={[doorCenterX + sideDir * (doorThick / 2 + 0.03), dy * 0.36, -sideDir * dz * 0.28]}>
          <boxGeometry args={[0.06, 0.28, 0.08]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, dy / 2, 0]} castShadow>
        <boxGeometry args={[dx, dy, dz]} />
        <meshStandardMaterial map={frameTex} roughness={0.85} />
      </mesh>
      <mesh position={[0, dy * 0.86, 0]}>
        <boxGeometry args={[dx * 0.82, dy * 0.18, dz + 0.04]} />
        <meshStandardMaterial map={transomTex} roughness={0.5} />
      </mesh>
      <mesh position={[0, dy * 0.37, 0]}>
        <boxGeometry args={[dx * 0.86, dy * 0.72, dz + 0.04]} />
        <meshStandardMaterial map={doorTex} roughness={0.82} />
      </mesh>
      {/* Horizontal metallic inlay lines + vertical trim matching washroom door photo */}
      {[0.24, 0.42, 0.58].map((hy, idx) => (
        <mesh key={idx} position={[0, dy * hy, dz / 2 + 0.025]}>
          <boxGeometry args={[dx * 0.72, 0.03, 0.02]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[dx * 0.16, dy * 0.37, dz / 2 + 0.025]}>
        <boxGeometry args={[0.03, dy * 0.7, 0.02]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.6} />
      </mesh>
      {signTex && (
        <mesh position={[0, dy * 0.52, dz / 2 + 0.04]}>
          <planeGeometry args={[dx * 0.76, 0.44]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
      )}
      <mesh position={[dx * 0.28, dy * 0.36, dz / 2 + 0.03]}>
        <boxGeometry args={[0.08, 0.28, 0.06]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
      </mesh>
    </group>
  );
}

export function VoxelMirror({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const radius = Math.min(dx, dy) / 2;
  const frameTex = useMemo(
    () => createMirrorFrameTexture(object.color || '#8e8a7f'),
    [object.color]
  );
  const glassTex = useMemo(
    () => createMirrorGlassTexture(object.secondaryColor || '#cfe3eb'),
    [object.secondaryColor]
  );

  return (
    <group position={[0, dy / 2, 0]}>
      {/* Ornate metallic sculpted ring frame (pixel-faceted octagonal ring) */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[radius, radius, dz, 10]} />
        <meshStandardMaterial map={frameTex} roughness={0.72} flatShading />
      </mesh>
      {/* Reflective 8-bit pixel mirror glass center */}
      <mesh position={[0, 0, -dz * 0.35]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius * 0.56, radius * 0.56, 0.08, 10]} />
        <meshStandardMaterial map={glassTex} roughness={0.45} flatShading />
      </mesh>
    </group>
  );
}

export function VoxelChalkboard({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const chalkTex = useMemo(() => createChalkboardTexture(), []);

  return (
    <group>
      <mesh position={[0, dy / 2, 0]} castShadow>
        <boxGeometry args={[dx, dy, dz]} />
        <meshStandardMaterial map={chalkTex} roughness={0.94} />
      </mesh>
    </group>
  );
}

export function VoxelWallArt({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const isSideWall = dx < dz;
  const lowerName = object.name.toLowerCase();
  const variant = lowerName.includes('landscape')
    ? 'landscape'
    : lowerName.includes('certificate')
    ? 'certificate'
    : 'photo';

  const frameTex = useMemo(
    () => createWoodGrainTexture(object.color || '#6e5842', 1, 1),
    [object.color]
  );
  const artTex = useMemo(
    () =>
      createWallArtTexture(
        variant,
        object.color || '#6e5842',
        object.secondaryColor || '#b8aa88'
      ),
    [variant, object.color, object.secondaryColor]
  );

  return (
    <group>
      <mesh position={[0, dy / 2, 0]} castShadow>
        <boxGeometry args={[dx, dy, dz]} />
        <meshStandardMaterial map={frameTex} roughness={0.88} />
      </mesh>
      <mesh position={[0, dy / 2, 0]}>
        <boxGeometry
          args={
            isSideWall
              ? [dx + 0.02, dy * 0.8, dz * 0.82]
              : [dx * 0.82, dy * 0.8, dz + 0.02]
          }
        />
        <meshStandardMaterial map={artTex} roughness={0.9} />
      </mesh>
    </group>
  );
}

export function VoxelNightstand({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const woodTex = useMemo(() => createWoodGrainTexture(object.color, 1, 1), [object.color]);
  const topTex = useMemo(
    () => createDeskTopTexture(object.secondaryColor || '#f0eee8', 1, 1),
    [object.secondaryColor]
  );

  return (
    <group>
      {/* Dark legs & lower shelf */}
      <mesh position={[0, dy * 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx * 0.9, dy * 0.5, dz * 0.9]} />
        <meshStandardMaterial map={woodTex} roughness={0.88} />
      </mesh>
      {/* 4 corner posts */}
      {[
        [-dx * 0.42, -dz * 0.42],
        [dx * 0.42, -dz * 0.42],
        [-dx * 0.42, dz * 0.42],
        [dx * 0.42, dz * 0.42],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, dy / 2, lz]} castShadow>
          <boxGeometry args={[0.14, dy, 0.14]} />
          <meshStandardMaterial map={woodTex} roughness={0.88} />
        </mesh>
      ))}
      {/* Clean white tabletop */}
      <mesh position={[0, dy - 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[dx, 0.16, dz]} />
        <meshStandardMaterial map={topTex} roughness={0.82} />
      </mesh>
    </group>
  );
}

export function VoxelRug({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const rugTex = useMemo(
    () => createRugTexture(object.color, object.secondaryColor || '#e2d5b8'),
    [object.color, object.secondaryColor]
  );

  return (
    <mesh position={[0, dy / 2, 0]} receiveShadow>
      <boxGeometry args={[dx, dy, dz]} />
      <meshStandardMaterial map={rugTex} roughness={0.96} />
    </mesh>
  );
}

export function VoxelFallback({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const fallbackTex = useMemo(
    () => createPixelDitherTexture(object.color || '#64748b', 2, 2),
    [object.color]
  );
  return (
    <mesh position={[0, dy / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={[dx, dy, dz]} />
      <meshStandardMaterial map={fallbackTex} roughness={0.88} />
    </mesh>
  );
}
