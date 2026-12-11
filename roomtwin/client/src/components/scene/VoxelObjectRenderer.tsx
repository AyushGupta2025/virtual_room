import { useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import { EditorMode, RoomObject, WallAttachment } from '../../types/scene';
import { VoxelBed } from './furniture/VoxelBed';
import { VoxelWardrobe } from './furniture/VoxelWardrobe';
import { VoxelDesk } from './furniture/VoxelDesk';
import { VoxelChair } from './furniture/VoxelChair';
import { VoxelBookshelf } from './furniture/VoxelBookshelf';
import {
  VoxelAirConditioner,
  VoxelAirPurifier,
  VoxelCeilingFan,
  VoxelLamp,
  VoxelLaptop,
  VoxelRouter,
  VoxelSwitchboard,
} from './furniture/VoxelAppliances';
import {
  VoxelChalkboard,
  VoxelDoor,
  VoxelFallback,
  VoxelMirror,
  VoxelNightstand,
  VoxelRug,
  VoxelWallArt,
  VoxelWindowCurtains,
} from './furniture/VoxelOpenings';

interface VoxelObjectRendererProps {
  object: RoomObject;
  isSelected: boolean;
  chairOccupied?: boolean;
  wardrobeOpen?: boolean;
  mode: EditorMode;
  lightsOn: boolean;
  hiddenWalls: Record<WallAttachment, boolean>;
  onSelect: (id: string) => void;
  onToggleLights: () => void;
  onToggleWardrobe?: () => void;
  onTransformEnd: (id: string, position: [number, number, number]) => void;
}

const DEG_TO_RAD = Math.PI / 180;

function renderVoxelComponent(
  object: RoomObject,
  lightsOn: boolean,
  chairOccupied: boolean,
  wardrobeOpen: boolean
) {
  switch (object.type) {
    case 'bed':
      return <VoxelBed object={object} />;
    case 'wardrobe':
      return <VoxelWardrobe object={object} isTopLeftOpen={wardrobeOpen} />;
    case 'desk':
      return <VoxelDesk object={object} />;
    case 'chair':
      return <VoxelChair object={object} isOccupied={chairOccupied} />;
    case 'bookshelf':
      return <VoxelBookshelf object={object} />;
    case 'nightstand':
      return <VoxelNightstand object={object} />;
    case 'air_purifier':
      return <VoxelAirPurifier object={object} />;
    case 'air_conditioner':
      return <VoxelAirConditioner object={object} />;
    case 'ceiling_fan':
      return <VoxelCeilingFan object={object} />;
    case 'laptop':
    case 'monitor':
      return <VoxelLaptop object={object} />;
    case 'router':
      return <VoxelRouter object={object} />;
    case 'switchboard':
      return <VoxelSwitchboard object={object} lightsOn={lightsOn} />;
    case 'lamp':
      return <VoxelLamp object={object} />;
    case 'window':
      return <VoxelWindowCurtains object={object} />;
    case 'door':
      return <VoxelDoor object={object} />;
    case 'mirror':
      return <VoxelMirror object={object} />;
    case 'chalkboard':
      return <VoxelChalkboard object={object} />;
    case 'wall_art':
      return <VoxelWallArt object={object} />;
    case 'rug':
      return <VoxelRug object={object} />;
    default:
      return <VoxelFallback object={object} />;
  }
}

export function VoxelObjectRenderer({
  object,
  isSelected,
  chairOccupied = false,
  wardrobeOpen = false,
  mode,
  lightsOn,
  hiddenWalls,
  onSelect,
  onToggleLights,
  onToggleWardrobe,
  onTransformEnd,
}: VoxelObjectRendererProps) {
  const groupRef = useRef<THREE.Group>(null);

  // Hide flat wall-mounted items when their parent wall is currently cutaway
  const attachment = object.wallAttachment || 'none';
  const isWallHidden =
    attachment !== 'none' &&
    attachment !== 'ceiling' &&
    Boolean(hiddenWalls[attachment]) &&
    ['mirror', 'chalkboard', 'wall_art', 'air_conditioner', 'window', 'door', 'lamp', 'switchboard'].includes(
      object.type
    );

  if (isWallHidden && !isSelected) {
    return null;
  }

  const [dx, dy, dz] = object.dimensions;
  const rx = (object.rotation[0] || 0) * DEG_TO_RAD;
  const ry = (object.rotation[1] || 0) * DEG_TO_RAD;
  const rz = (object.rotation[2] || 0) * DEG_TO_RAD;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (object.type === 'switchboard' && mode === 'normal') {
      onToggleLights();
    }
    if (object.type === 'wardrobe' && mode === 'normal') {
      onToggleWardrobe?.();
    }
    if (object.interactive) {
      onSelect(object.id);
    }
  };

  const content = (
    <group
      ref={groupRef}
      position={object.position}
      rotation={[rx, ry, rz]}
      onClick={handleClick}
      onPointerOver={(e) => {
        if (object.interactive) {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {renderVoxelComponent(object, lightsOn, chairOccupied, wardrobeOpen)}

      {/* Selection wireframe highlight box */}
      {isSelected && (
        <mesh position={[0, dy / 2, 0]}>
          <boxGeometry args={[dx + 0.14, dy + 0.14, dz + 0.14]} />
          <meshBasicMaterial
            color="#2dd4bf"
            wireframe
            transparent
            opacity={0.85}
          />
        </mesh>
      )}
    </group>
  );

  if (isSelected && mode === 'edit' && groupRef.current) {
    return (
      <>
        {content}
        <TransformControls
          object={groupRef.current}
          mode="translate"
          size={0.7}
          onMouseUp={() => {
            if (!groupRef.current) return;
            const p = groupRef.current.position;
            onTransformEnd(object.id, [
              Number(p.x.toFixed(2)),
              Number(Math.max(0, p.y).toFixed(2)),
              Number(p.z.toFixed(2)),
            ]);
          }}
        />
      </>
    );
  }

  return content;
}
