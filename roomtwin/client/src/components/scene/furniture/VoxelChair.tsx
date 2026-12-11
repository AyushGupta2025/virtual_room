import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomObject } from '../../../types/scene';
import { createChairMeshTexture, createPixelDitherTexture } from '../voxelTextures';

export function VoxelChair({
  object,
  isOccupied = false,
}: {
  object: RoomObject;
  isOccupied?: boolean;
}) {
  const [dx, dy, dz] = object.dimensions;
  const seatY = dy * 0.4;
  const meshColor = object.color || '#8a9199';
  const frameColor = object.secondaryColor || '#22252b';

  const meshTex = useMemo(() => createChairMeshTexture(meshColor), [meshColor]);
  const frameTex = useMemo(() => createPixelDitherTexture(frameColor, 2, 2), [frameColor]);
  const spineTex = useMemo(() => createPixelDitherTexture('#e2e8f0', 1, 2), []);

  const slideRef = useRef<THREE.Group>(null);
  const swivelRef = useRef<THREE.Group>(null);

  useFrame((_state, delta) => {
    const rate = Math.min(1, delta * 5.5);
    if (slideRef.current) {
      // Parent VoxelObjectRenderer has rotation.y = 180°, so local -Z moves world +Z (toward workdesk!)
      const targetZ = isOccupied ? -0.52 : 0;
      slideRef.current.position.z = THREE.MathUtils.lerp(
        slideRef.current.position.z,
        targetZ,
        rate
      );
    }
    if (swivelRef.current) {
      // Parent rotation.y = 180° faces away from desk; rotating upper swivel +180° faces toward laptops!
      const targetYaw = isOccupied ? Math.PI : 0;
      swivelRef.current.rotation.y = THREE.MathUtils.lerp(
        swivelRef.current.rotation.y,
        targetYaw,
        rate
      );
    }
  });

  return (
    <group ref={slideRef}>
      {/* 5-point voxel wheel base */}
      <mesh position={[0, 0.12, 0]} castShadow>
        <boxGeometry args={[dx * 0.82, 0.14, 0.18]} />
        <meshStandardMaterial map={frameTex} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.12, 0]} castShadow>
        <boxGeometry args={[0.18, 0.14, dz * 0.82]} />
        <meshStandardMaterial map={frameTex} roughness={0.85} />
      </mesh>

      {/* Rotatable upper chair assembly */}
      <group ref={swivelRef}>
        {/* Gas lift stem */}
        <mesh position={[0, seatY / 2, 0]} castShadow>
          <boxGeometry args={[0.2, seatY, 0.2]} />
          <meshStandardMaterial map={frameTex} roughness={0.75} />
        </mesh>

        {/* Seat cushion */}
        <mesh position={[0, seatY, 0]} castShadow receiveShadow>
          <boxGeometry args={[dx * 0.78, 0.24, dz * 0.75]} />
          <meshStandardMaterial map={meshTex} roughness={0.92} />
        </mesh>

        {/* Armrests */}
        {[-dx * 0.42, dx * 0.42].map((ax, i) => (
          <group key={i} position={[ax, seatY + 0.35, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <boxGeometry args={[0.12, 0.38, 0.12]} />
              <meshStandardMaterial map={frameTex} roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.05, 0.05]} castShadow>
              <boxGeometry args={[0.18, 0.1, 0.65]} />
              <meshStandardMaterial map={frameTex} roughness={0.85} />
            </mesh>
          </group>
        ))}

        {/* Ergonomic backrest */}
        <mesh position={[0, seatY + dy * 0.26, -dz * 0.34]} castShadow receiveShadow>
          <boxGeometry args={[dx * 0.68, dy * 0.42, 0.18]} />
          <meshStandardMaterial map={meshTex} roughness={0.92} />
        </mesh>
        {/* Backrest white/grey spine frame */}
        <mesh position={[0, seatY + dy * 0.22, -dz * 0.41]} castShadow>
          <boxGeometry args={[0.26, dy * 0.38, 0.1]} />
          <meshStandardMaterial map={spineTex} roughness={0.85} />
        </mesh>
        {/* Headrest */}
        <mesh position={[0, dy - 0.22, -dz * 0.32]} castShadow>
          <boxGeometry args={[dx * 0.45, 0.34, 0.18]} />
          <meshStandardMaterial map={meshTex} roughness={0.92} />
        </mesh>
      </group>
    </group>
  );
}
