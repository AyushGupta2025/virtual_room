import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AgentProfile, CharacterAsset, OperationalStatus, VisualState } from '../../types/agents';
import { AgentMotionState } from '../../engine/ambientActivityEngine';
import { getVoxelCharacterGeometry } from '../../engine/voxelCharacterBuilder';

const STATUS_DOT_COLOR: Record<OperationalStatus, string | null> = {
  idle: null,
  thinking: '#fbbf24',
  working: '#2dd4bf',
  waiting_for_approval: '#f97316',
  waiting_for_input: '#38bdf8',
  completed: '#22c55e',
  paused: '#64748b',
  error: '#ef4444',
};

const SYMBOL_GLYPHS_5X7: Record<string, string[]> = {
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '@': ['01110', '10001', '10111', '10101', '10111', '10000', '01110'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '%': ['11001', '11010', '00100', '00100', '01011', '10011', '00000'],
  '^': ['00100', '01010', '10001', '00000', '00000', '00000', '00000'],
  '*': ['00000', '10101', '01110', '11111', '01110', '10101', '00000'],
};

const SYMBOL_CHARS = ['!', '@', '#', '%', '^', '*'];
const SYMBOL_COLORS = ['#1e293b', '#dc2626', '#7c3aed', '#0284c7', '#d97706'];

type KeyedSpriteBase = {
  width: number;
  height: number;
  baseImageData: ImageData;
};

const spriteCache = new Map<string, Promise<KeyedSpriteBase>>();

function loadKeyedSprite(url: string, workSize = 96): Promise<KeyedSpriteBase> {
  const existing = spriteCache.get(url);
  if (existing) return existing;

  const promise = new Promise<KeyedSpriteBase>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const workW = workSize;
      const workH = workSize;
      const workCanvas = document.createElement('canvas');
      workCanvas.width = workW;
      workCanvas.height = workH;
      const wctx = workCanvas.getContext('2d')!;
      wctx.imageSmoothingEnabled = false;
      wctx.drawImage(img, 0, 0, workW, workH);

      const imgData = wctx.getImageData(0, 0, workW, workH);
      const data = imgData.data;
      const visited = new Uint8Array(workW * workH);

      const isBgWhite = (idx: number) => {
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const a = data[p + 3];
        if (a < 25) return true;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        return r > 224 && g > 224 && b > 224 && max - min < 30;
      };

      const queue: number[] = [];
      for (let x = 0; x < workW; x++) queue.push(x, (workH - 1) * workW + x);
      for (let y = 1; y < workH - 1; y++) queue.push(y * workW, y * workW + (workW - 1));

      let head = 0;
      while (head < queue.length) {
        const idx = queue[head++];
        if (visited[idx]) continue;
        visited[idx] = 1;
        if (!isBgWhite(idx)) continue;
        data[idx * 4 + 3] = 0;
        const x = idx % workW;
        const y = Math.floor(idx / workW);
        if (x > 0) queue.push(idx - 1);
        if (x < workW - 1) queue.push(idx + 1);
        if (y > 0) queue.push(idx - workW);
        if (y < workH - 1) queue.push(idx + workW);
      }

      let minX = workW;
      let maxX = -1;
      let minY = workH;
      let maxY = -1;
      for (let y = 0; y < workH; y++) {
        for (let x = 0; x < workW; x++) {
          if (data[(y * workW + x) * 4 + 3] > 60) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      wctx.putImageData(imgData, 0, 0);

      const cw = Math.max(16, maxX - minX + 1);
      const ch = Math.max(16, maxY - minY + 1);
      const outCanvas = document.createElement('canvas');
      outCanvas.width = cw;
      outCanvas.height = ch;
      const octx = outCanvas.getContext('2d')!;
      octx.imageSmoothingEnabled = false;
      if (maxX >= minX && maxY >= minY) {
        octx.drawImage(workCanvas, minX, minY, cw, ch, 0, 0, cw, ch);
      }

      resolve({
        width: cw,
        height: ch,
        baseImageData: octx.getImageData(0, 0, cw, ch),
      });
    };
    img.onerror = () => reject(new Error(`Failed to load sprite: ${url}`));
    img.src = url;
  });

  spriteCache.set(url, promise);
  return promise;
}

function ThinkingCloudSprite({
  charHeight,
  fastMode,
}: {
  charHeight: number;
  fastMode: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [cloudData, setCloudData] = useState<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
    baseImageData: ImageData;
    aspect: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    loadKeyedSprite('/api/room-props/thinking-cloud')
      .then((base) => {
        if (!active) return;
        const canvas = document.createElement('canvas');
        canvas.width = base.width;
        canvas.height = base.height;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.putImageData(base.baseImageData, 0, 0);

        const texture = new THREE.CanvasTexture(canvas);
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;

        setCloudData({
          canvas,
          ctx,
          texture,
          baseImageData: base.baseImageData,
          aspect: base.width / Math.max(1, base.height),
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Randomly appear & disappear 8-bit !@#%^* symbols inside the cloud body
  useEffect(() => {
    if (!cloudData) return;
    const { canvas, ctx, texture, baseImageData } = cloudData;
    const w = canvas.width;
    const h = canvas.height;

    const slots = [
      { x: Math.round(w * 0.28), y: Math.round(h * 0.3) },
      { x: Math.round(w * 0.44), y: Math.round(h * 0.27) },
      { x: Math.round(w * 0.6), y: Math.round(h * 0.31) },
      { x: Math.round(w * 0.36), y: Math.round(h * 0.46) },
      { x: Math.round(w * 0.54), y: Math.round(h * 0.45) },
      { x: Math.round(w * 0.7), y: Math.round(h * 0.4) },
    ];

    const renderSymbols = () => {
      ctx.putImageData(baseImageData, 0, 0);

      // Pick 2 to 4 random slots & random symbols each tick so they appear/disappear organically
      const shuffled = [...slots].sort(() => Math.random() - 0.5);
      const count = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        const slot = shuffled[i];
        const ch = SYMBOL_CHARS[Math.floor(Math.random() * SYMBOL_CHARS.length)];
        const glyph = SYMBOL_GLYPHS_5X7[ch];
        const color = SYMBOL_COLORS[Math.floor(Math.random() * SYMBOL_COLORS.length)];
        ctx.fillStyle = color;
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < 5; c++) {
            if (glyph[r][c] === '1') {
              ctx.fillRect(slot.x + c, slot.y + r, 1, 1);
            }
          }
        }
      }
      texture.needsUpdate = true;
    };

    renderSymbols();
    const interval = window.setInterval(renderSymbols, fastMode ? 170 : 240);
    return () => {
      window.clearInterval(interval);
    };
  }, [cloudData, fastMode]);

  useEffect(() => {
    return () => {
      cloudData?.texture.dispose();
    };
  }, [cloudData]);

  useFrame(({ camera, clock }) => {
    if (!groupRef.current) return;
    groupRef.current.lookAt(camera.position);
    const t = clock.getElapsedTime();
    groupRef.current.position.y = charHeight + 0.68 + Math.sin(t * 2.8) * 0.05;
  });

  if (!cloudData) return null;

  const cloudH = 1.15;
  const cloudW = cloudH * cloudData.aspect;

  return (
    <group ref={groupRef} position={[0.35, charHeight + 0.68, 0]}>
      <mesh>
        <planeGeometry args={[cloudW, cloudH]} />
        <meshBasicMaterial
          map={cloudData.texture}
          transparent
          alphaTest={0.5}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function SleepingZzzSprite({ charHeight }: { charHeight: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const [zzzData, setZzzData] = useState<{
    texture: THREE.CanvasTexture;
    aspect: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    loadKeyedSprite('/api/room-props/zzz', 96)
      .then((base) => {
        if (!active) return;
        const canvas = document.createElement('canvas');
        canvas.width = base.width;
        canvas.height = base.height;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.putImageData(base.baseImageData, 0, 0);

        const texture = new THREE.CanvasTexture(canvas);
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;

        setZzzData({
          texture,
          aspect: base.width / Math.max(1, base.height),
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      zzzData?.texture.dispose();
    };
  }, [zzzData]);

  useFrame(({ camera, clock }) => {
    if (!groupRef.current) return;
    groupRef.current.lookAt(camera.position);
    const t = clock.getElapsedTime();
    // Float gently above the sleeping character's +X head (head is ~charHeight * 0.72 along +X)
    groupRef.current.position.y = 0.95 + Math.sin(t * 2.1) * 0.08;
  });

  if (!zzzData) return null;

  const zzzH = 0.72;
  const zzzW = zzzH * zzzData.aspect;

  return (
    <group ref={groupRef} position={[charHeight * 0.72, 0.95, 0]}>
      <mesh>
        <planeGeometry args={[zzzW, zzzH]} />
        <meshBasicMaterial
          map={zzzData.texture}
          transparent
          alphaTest={0.5}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

interface AgentCharacterMeshProps {
  agent: AgentProfile;
  asset: CharacterAsset | undefined;
  motionRef: React.MutableRefObject<Map<string, AgentMotionState>>;
  isSelected: boolean;
  onSelectAgent: (agentId: string) => void;
}

export function AgentCharacterMesh({
  agent,
  asset,
  motionRef,
  isSelected,
  onSelectAgent,
}: AgentCharacterMeshProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const badgeRef = useRef<THREE.Mesh>(null);
  const bookRef = useRef<THREE.Group>(null);
  const [voxelGeo, setVoxelGeo] = useState<THREE.BufferGeometry | null>(null);
  const [activeVisual, setActiveVisual] = useState<VisualState>(agent.visualState);
  const [isAtLaptop, setIsAtLaptop] = useState(false);
  const lastVisRef = useRef<VisualState>(agent.visualState);
  const lastLaptopRef = useRef(false);

  const assetId = asset?.id || agent.characterAssetId;
  const rawHeight = asset?.animationConfig?.heightFt || 2.8;
  const charHeight = Math.min(3.1, Math.max(1.8, rawHeight));

  useEffect(() => {
    let active = true;
    getVoxelCharacterGeometry(assetId, charHeight)
      .then((geo) => {
        if (active) setVoxelGeo(geo);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [assetId, charHeight]);

  useFrame(({ clock }, delta) => {
    if (!rootRef.current || !bodyRef.current) return;

    const motion = motionRef.current.get(agent.id);
    const pos = motion
      ? motion.position
      : [agent.roomPosition.x, agent.roomPosition.y, agent.roomPosition.z];
    const facingDeg = motion ? motion.facingDeg : agent.roomPosition.facingDeg;
    const vis = motion ? motion.visualState : agent.visualState;
    const anchorId = motion ? motion.targetAnchorId : agent.roomPosition.preferredAnchor;

    const atLaptopNow =
      (motion ? motion.path.length === 0 : true) &&
      (vis === 'typing' ||
        (vis === 'sitting' &&
          (anchorId === 'desk_workstation_1' || anchorId === 'desk_workstation_2')));

    if (vis !== lastVisRef.current) {
      lastVisRef.current = vis;
      setActiveVisual(vis);
    }
    if (atLaptopNow !== lastLaptopRef.current) {
      lastLaptopRef.current = atLaptopNow;
      setIsAtLaptop(atLaptopNow);
    }

    rootRef.current.position.set(pos[0], pos[1], pos[2]);
    // Use YXZ order so yaw (rotation.y) is applied before pitch (rotation.x),
    // ensuring sleeping (facingDeg = -90, leanX = -PI/2) lays head at +X and feet at -X.
    bodyRef.current.rotation.order = 'YXZ';

    const t = clock.getElapsedTime();
    const lerpRate = Math.min(1, delta * 9);
    const placingBook =
      vis === 'reading' &&
      Boolean(motion?.path.length === 0) &&
      Boolean(motion?.activityEndsAt && motion.activityEndsAt - Date.now() < 1400);

    let idleYawOffset = 0;
    if (vis === 'inspecting' || vis === 'relaxing') {
      idleYawOffset = Math.sin(t * 0.75 + pos[0]) * 0.22;
    }

    const targetYaw = (facingDeg * Math.PI) / 180 + idleYawOffset;
    const currYaw = bodyRef.current.rotation.y;
    const diff = Math.atan2(Math.sin(targetYaw - currYaw), Math.cos(targetYaw - currYaw));
    bodyRef.current.rotation.y = currYaw + diff * Math.min(1, delta * 8);

    let targetBobY = 0;
    let targetTiltZ = 0;
    let targetLeanX = 0;
    let targetScaleY = 1;

    if (vis === 'walking') {
      targetBobY = Math.abs(Math.sin(t * 7.8)) * 0.08;
      targetTiltZ = Math.sin(t * 7.8) * 0.045;
      targetLeanX = 0.06;
    } else if (vis === 'typing') {
      targetBobY = Math.abs(Math.sin(t * 11)) * 0.02;
      targetLeanX = 0.14;
      targetScaleY = 0.86;
    } else if (vis === 'sitting') {
      targetScaleY = 0.84;
      targetBobY = Math.sin(t * 1.9) * 0.015;
    } else if (vis === 'reading') {
      targetTiltZ = placingBook ? 0 : Math.sin(t * 1.4) * 0.03;
      targetLeanX = placingBook ? 0.22 : 0.07;
      targetBobY = placingBook ? 0 : Math.sin(t * 1.8) * 0.018;
    } else if (vis === 'exercising') {
      const cycle = (Math.sin(t * 4.8) + 1) * 0.5;
      targetBobY = cycle * 0.14;
      targetLeanX = 0.16 * (1 - cycle);
      targetScaleY = 0.84 + cycle * 0.16;
    } else if (vis === 'stretching') {
      targetScaleY = 1.02 + Math.sin(t * 2.4) * 0.06;
      targetTiltZ = Math.sin(t * 2.0) * 0.08;
    } else if (vis === 'sleeping') {
      targetLeanX = -Math.PI / 2;
      targetBobY = 0.24 + Math.sin(t * 1.4) * 0.015;
      targetScaleY = 0.96;
    } else if (vis === 'inspecting') {
      targetTiltZ = Math.sin(t * 1.3) * 0.03;
      targetBobY = Math.sin(t * 1.9) * 0.015;
    } else if (vis === 'interacting') {
      targetBobY = Math.abs(Math.sin(t * 4.5)) * 0.04;
    } else {
      targetBobY = Math.sin(t * 1.8) * 0.018;
    }

    bodyRef.current.position.y = THREE.MathUtils.lerp(bodyRef.current.position.y, targetBobY, lerpRate);
    bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, targetLeanX, lerpRate);
    bodyRef.current.rotation.z = THREE.MathUtils.lerp(bodyRef.current.rotation.z, targetTiltZ, lerpRate);
    bodyRef.current.scale.y = THREE.MathUtils.lerp(bodyRef.current.scale.y, targetScaleY, lerpRate);

    if (bookRef.current) {
      const targetBookZ = placingBook ? 0.72 : 0.42;
      const targetBookRotX = placingBook ? -0.04 : -0.35 + Math.sin(t * 1.6) * 0.05;
      bookRef.current.position.y = charHeight * (placingBook ? 0.54 : 0.48) + Math.sin(t * 2) * 0.015;
      bookRef.current.position.z = THREE.MathUtils.lerp(bookRef.current.position.z, targetBookZ, lerpRate);
      bookRef.current.rotation.x = THREE.MathUtils.lerp(bookRef.current.rotation.x, targetBookRotX, lerpRate);
    }

    if (badgeRef.current) {
      badgeRef.current.position.y = charHeight + 0.35 + Math.sin(t * 4) * 0.05;
      badgeRef.current.rotation.y = t * 1.8;
    }
  });

  const statusColor = STATUS_DOT_COLOR[agent.operationalStatus];
  const showThinkingCloud =
    isAtLaptop ||
    agent.operationalStatus === 'thinking' ||
    agent.operationalStatus === 'working';

  return (
    <group
      ref={rootRef}
      position={[agent.roomPosition.x, agent.roomPosition.y, agent.roomPosition.z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelectAgent(agent.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {activeVisual !== 'sleeping' && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.42, 8]} />
          <meshBasicMaterial color="#090d14" transparent opacity={0.4} />
        </mesh>
      )}

      {isSelected && (
        <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.48, 0.62, 8]} />
          <meshBasicMaterial color="#2dd4bf" />
        </mesh>
      )}

      {/* True 3D Extruded Voxel Character Mesh */}
      <group ref={bodyRef}>
        {voxelGeo ? (
          <mesh geometry={voxelGeo} castShadow receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.86} metalness={0.02} />
          </mesh>
        ) : (
          <mesh position={[0, charHeight / 2, 0]} castShadow>
            <boxGeometry args={[0.7, charHeight, 0.45]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.9} />
          </mesh>
        )}

        {activeVisual === 'reading' && (
          <group ref={bookRef} position={[0, charHeight * 0.48, 0.42]}>
            <mesh castShadow>
              <boxGeometry args={[0.48, 0.05, 0.34]} />
              <meshStandardMaterial color="#1d4ed8" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.035, 0]}>
              <boxGeometry args={[0.42, 0.04, 0.28]} />
              <meshStandardMaterial color="#f5f0e1" roughness={0.95} />
            </mesh>
          </group>
        )}
      </group>

      {/* User-supplied 8-bit thinking cloud with animated random !@#%^* symbols when at laptop/thinking */}
      {showThinkingCloud && (
        <ThinkingCloudSprite
          charHeight={charHeight}
          fastMode={agent.operationalStatus === 'thinking' || agent.operationalStatus === 'working'}
        />
      )}

      {/* User-supplied 8-bit Zzz sprite floating above the sleeping head */}
      {activeVisual === 'sleeping' && <SleepingZzzSprite charHeight={charHeight} />}

      {/* Active backend operational status diamond (shown when not occluded by cloud) */}
      {statusColor && !showThinkingCloud && (
        <mesh ref={badgeRef} position={[0, charHeight + 0.35, 0]}>
          <boxGeometry args={[0.22, 0.22, 0.22]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
      )}
    </group>
  );
}
