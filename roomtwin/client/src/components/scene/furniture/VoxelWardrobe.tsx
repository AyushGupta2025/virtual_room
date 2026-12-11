import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomObject } from '../../../types/scene';
import {
  createJacketTexture,
  createPixelDitherTexture,
  createWardrobeWoodTexture,
} from '../voxelTextures';

interface HangingJacketSpec {
  xFrac: number;
  widthFrac: number;
  heightFrac: number;
  depth: number;
  color: string;
  sleeveColor: string;
  style: 'black_coat' | 'navy_blazer' | 'brown_plaid' | 'black_puffer_yellow' | 'grey_zip';
}

const WARDROBE_JACKETS: HangingJacketSpec[] = [
  { xFrac: -0.4, widthFrac: 0.125, heightFrac: 0.74, depth: 0.56, color: '#171a21', sleeveColor: '#111419', style: 'black_coat' },
  { xFrac: -0.27, widthFrac: 0.12, heightFrac: 0.71, depth: 0.52, color: '#1e3252', sleeveColor: '#16253d', style: 'navy_blazer' },
  { xFrac: -0.14, widthFrac: 0.13, heightFrac: 0.73, depth: 0.56, color: '#6e5038', sleeveColor: '#583f2b', style: 'brown_plaid' },
  { xFrac: -0.01, widthFrac: 0.125, heightFrac: 0.69, depth: 0.54, color: '#14171f', sleeveColor: '#0e1016', style: 'black_puffer_yellow' },
  { xFrac: 0.12, widthFrac: 0.12, heightFrac: 0.72, depth: 0.52, color: '#1c2d4a', sleeveColor: '#152238', style: 'navy_blazer' },
  { xFrac: 0.25, widthFrac: 0.125, heightFrac: 0.7, depth: 0.54, color: '#5c6470', sleeveColor: '#484f59', style: 'grey_zip' },
  { xFrac: 0.38, widthFrac: 0.125, heightFrac: 0.74, depth: 0.56, color: '#161920', sleeveColor: '#101217', style: 'black_coat' },
];

function VoxelHangingJacket({
  spec,
  sectionW,
  upperH,
}: {
  spec: HangingJacketSpec;
  sectionW: number;
  upperH: number;
}) {
  const jacketTex = useMemo(
    () => createJacketTexture(spec.style, spec.color),
    [spec.style, spec.color]
  );
  const sleeveTex = useMemo(
    () => createPixelDitherTexture(spec.sleeveColor, 1, 2),
    [spec.sleeveColor]
  );

  const jW = sectionW * spec.widthFrac;
  const jH = upperH * spec.heightFrac;
  const rodY = upperH * 0.36;
  const topY = rodY - 0.22;
  const centerY = topY - jH / 2;

  return (
    <group position={[sectionW * spec.xFrac, 0, -0.22]}>
      {/* Metal hanger hook + angled wooden/wire hanger shoulders */}
      <mesh position={[0, rodY - 0.04, 0]}>
        <boxGeometry args={[0.05, 0.14, 0.05]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
      </mesh>
      <mesh position={[0, topY + 0.06, 0]}>
        <boxGeometry args={[jW * 0.78, 0.07, 0.12]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.55} />
      </mesh>

      {/* Main structured jacket torso (zipper, collar, pockets, plaid/puffer pixel art) */}
      <mesh position={[0, centerY, 0]} castShadow receiveShadow>
        <boxGeometry args={[jW * 0.72, jH, spec.depth * 0.72]} />
        <meshStandardMaterial map={jacketTex} roughness={0.9} />
      </mesh>

      {/* Left & Right hanging sleeves for unmistakable 3D jacket silhouette */}
      <mesh position={[-jW * 0.42, centerY + jH * 0.04, 0.01]} castShadow>
        <boxGeometry args={[jW * 0.22, jH * 0.84, spec.depth * 0.62]} />
        <meshStandardMaterial map={sleeveTex} roughness={0.92} />
      </mesh>
      <mesh position={[jW * 0.42, centerY + jH * 0.04, 0.01]} castShadow>
        <boxGeometry args={[jW * 0.22, jH * 0.84, spec.depth * 0.62]} />
        <meshStandardMaterial map={sleeveTex} roughness={0.92} />
      </mesh>

      {/* Raised jacket collar wings around hanger */}
      <mesh position={[0, topY - 0.02, 0.02]}>
        <boxGeometry args={[jW * 0.48, 0.16, spec.depth * 0.6]} />
        <meshStandardMaterial map={sleeveTex} roughness={0.9} />
      </mesh>
    </group>
  );
}

export function VoxelWardrobe({
  object,
  isTopLeftOpen = false,
}: {
  object: RoomObject;
  isTopLeftOpen?: boolean;
}) {
  const [dx, dy, dz] = object.dimensions;
  const woodTex = useMemo(
    () => createWardrobeWoodTexture(object.color, object.secondaryColor || '#5e4334'),
    [object.color, object.secondaryColor]
  );
  const handleTex = useMemo(() => createPixelDitherTexture('#cbd5e1', 1, 2), []);
  const interiorTex = useMemo(() => createPixelDitherTexture('#b9bcc2', 3, 2), []);
  const doorInnerTex = useMemo(() => createPixelDitherTexture('#bfc2c7', 1, 2), []);

  const outerPad = 0.16;
  const centerStileW = 0.28;
  const sectionW = (dx - outerPad * 2 - centerStileW) / 2;
  const doorW = (sectionW - 0.06) / 2;
  const upperH = dy * 0.62;
  const upperY = dy * 0.16;

  // Compact openable bay on the far-left of sections[0] so open doors don't cover too much room space
  const openBayW = sectionW * 0.5;
  const openBayCenterLocalX = -sectionW / 2 + openBayW / 2;
  const openDoorW = (openBayW - 0.06) / 2;
  const closedBayW = sectionW - openBayW - 0.04;
  const closedBayCenterLocalX = sectionW / 2 - closedBayW / 2;

  const sections = [
    -centerStileW / 2 - sectionW / 2,
    centerStileW / 2 + sectionW / 2,
  ];

  const leftDoorPivotRef = useRef<THREE.Group>(null);
  const rightDoorPivotRef = useRef<THREE.Group>(null);
  const interiorGroupRef = useRef<THREE.Group>(null);

  useFrame((_state, delta) => {
    const rate = Math.min(1, delta * 6);
    const targetOpen = isTopLeftOpen ? 1.56 : 0;
    if (leftDoorPivotRef.current) {
      leftDoorPivotRef.current.rotation.y = THREE.MathUtils.lerp(
        leftDoorPivotRef.current.rotation.y,
        -targetOpen,
        rate
      );
    }
    if (rightDoorPivotRef.current) {
      rightDoorPivotRef.current.rotation.y = THREE.MathUtils.lerp(
        rightDoorPivotRef.current.rotation.y,
        targetOpen,
        rate
      );
    }
    if (interiorGroupRef.current && rightDoorPivotRef.current) {
      // Hide closet interior completely once doors are shut so clothes never bleed through closed wood doors
      interiorGroupRef.current.visible = rightDoorPivotRef.current.rotation.y > 0.04;
    }
  });

  return (
    <group>
      {/* Main dark wood carcass */}
      <mesh position={[0, dy / 2, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[dx, dy, dz - 0.2]} />
        <meshStandardMaterial map={woodTex} roughness={0.85} />
      </mesh>

      {/* Center structural divider stile */}
      <mesh position={[0, dy / 2, dz / 2 - 0.02]} castShadow>
        <boxGeometry args={[centerStileW, dy - 0.1, 0.1]} />
        <meshStandardMaterial map={woodTex} roughness={0.85} />
      </mesh>

      {/* Realistic 8-bit Top-Left Wardrobe Closet Interior (Compact far-left bay) */}
      <group
        ref={interiorGroupRef}
        visible={isTopLeftOpen}
        position={[sections[0] + openBayCenterLocalX, dy / 2 + upperY, dz / 2 - 0.14]}
      >
        {/* Interior light-grey cabinet walls, floor & back */}
        <mesh position={[0, 0, -0.4]} receiveShadow>
          <boxGeometry args={[openBayW - 0.08, upperH - 0.08, 0.85]} />
          <meshStandardMaterial map={interiorTex} roughness={0.92} side={THREE.BackSide} />
        </mesh>
        {/* Bottom wooden shelf divider inside closet */}
        <mesh position={[0, -upperH * 0.46, -0.25]}>
          <boxGeometry args={[openBayW - 0.1, 0.1, 0.65]} />
          <meshStandardMaterial map={woodTex} roughness={0.88} />
        </mesh>
        {/* Silver horizontal hanging rod */}
        <mesh position={[0, upperH * 0.36, -0.22]}>
          <boxGeometry args={[openBayW - 0.14, 0.06, 0.06]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.5} />
        </mesh>

        {/* Detailed 3D 8-bit hanging jackets & coats */}
        {WARDROBE_JACKETS.map((spec, idx) => (
          <VoxelHangingJacket
            key={idx}
            spec={spec}
            sectionW={openBayW}
            upperH={upperH}
          />
        ))}

        {/* Interior ceiling puck light when open */}
        {isTopLeftOpen && (
          <>
            <mesh position={[0, upperH * 0.44, -0.1]}>
              <boxGeometry args={[0.32, 0.06, 0.32]} />
              <meshStandardMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={1.5} />
            </mesh>
            <pointLight
              position={[0, upperH * 0.3, 0.25]}
              color="#fef3c7"
              intensity={2.4}
              distance={5.5}
            />
          </>
        )}
      </group>

      {sections.map((sx, sIdx) => (
        <group key={sIdx} position={[sx, dy / 2, dz / 2 - 0.03]}>
          {[-1, 1].map((side, dIdx) => {
            const doorX = side * (doorW / 2 + 0.02);
            const handleX = -side * (doorW * 0.34);

            if (sIdx === 0) {
              // Far-left compact openable bay (two smaller swinging doors) + closed right bay
              const hingeX = openBayCenterLocalX + side * (openDoorW + 0.02);
              const offsetFromHingeX = -side * (openDoorW / 2);
              const openHandleX = -side * (openDoorW * 0.34);
              const pivotRef = side === -1 ? leftDoorPivotRef : rightDoorPivotRef;

              return (
                <group key={dIdx}>
                  <group ref={pivotRef} position={[hingeX, upperY, 0]}>
                    <mesh position={[offsetFromHingeX, 0, 0]} castShadow>
                      <boxGeometry args={[openDoorW, upperH, 0.08]} />
                      <meshStandardMaterial map={woodTex} roughness={0.82} />
                    </mesh>
                    {/* Light-grey interior door panel + hinges */}
                    <mesh position={[offsetFromHingeX, 0, -0.042]}>
                      <planeGeometry args={[openDoorW - 0.08, upperH - 0.08]} />
                      <meshStandardMaterial map={doorInnerTex} roughness={0.88} side={THREE.BackSide} />
                    </mesh>
                    {[-upperH * 0.32, upperH * 0.32].map((hy, hi) => (
                      <mesh key={hi} position={[-side * 0.06, hy, -0.05]}>
                        <boxGeometry args={[0.1, 0.18, 0.04]} />
                        <meshStandardMaterial color="#64748b" roughness={0.5} />
                      </mesh>
                    ))}
                    <mesh position={[offsetFromHingeX + openHandleX, -upperH * 0.12, 0.06]}>
                      <boxGeometry args={[0.06, 0.45, 0.04]} />
                      <meshStandardMaterial map={handleTex} roughness={0.55} />
                    </mesh>
                  </group>

                  {/* Closed right-half upper door panel on sections[0] (rendered once on dIdx === 0) */}
                  {dIdx === 0 && (
                    <group position={[closedBayCenterLocalX, upperY, 0]}>
                      <mesh castShadow>
                        <boxGeometry args={[closedBayW, upperH, 0.08]} />
                        <meshStandardMaterial map={woodTex} roughness={0.82} />
                      </mesh>
                      <mesh position={[-closedBayW * 0.34, -upperH * 0.12, 0.06]}>
                        <boxGeometry args={[0.06, 0.45, 0.04]} />
                        <meshStandardMaterial map={handleTex} roughness={0.55} />
                      </mesh>
                    </group>
                  )}

                  <mesh position={[doorX, -dy * 0.33, 0]} castShadow>
                    <boxGeometry args={[doorW, dy * 0.3, 0.08]} />
                    <meshStandardMaterial map={woodTex} roughness={0.82} />
                  </mesh>
                </group>
              );
            }

            return (
              <group key={dIdx} position={[doorX, 0, 0]}>
                <mesh position={[0, upperY, 0]} castShadow>
                  <boxGeometry args={[doorW, upperH, 0.08]} />
                  <meshStandardMaterial map={woodTex} roughness={0.82} />
                </mesh>
                <mesh position={[0, -dy * 0.33, 0]} castShadow>
                  <boxGeometry args={[doorW, dy * 0.3, 0.08]} />
                  <meshStandardMaterial map={woodTex} roughness={0.82} />
                </mesh>
                <mesh position={[handleX, dy * 0.08, 0.06]}>
                  <boxGeometry args={[0.06, 0.45, 0.04]} />
                  <meshStandardMaterial map={handleTex} roughness={0.55} />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}
    </group>
  );
}
