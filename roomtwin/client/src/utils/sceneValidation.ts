import { z } from 'zod';
import { RoomObject, RoomScene } from '../types/scene';

const RoomSceneClientSchema = z.object({
  version: z.string(),
  roomName: z.string(),
  source: z.enum(['ai_reconstructed', 'demo_preset', 'manual']),
  architecture: z.object({
    dimensions: z.object({
      length: z.number().positive(),
      width: z.number().positive(),
      height: z.number().positive(),
    }),
    wallColor: z.string(),
    accentWall: z.object({
      wall: z.enum(['none', 'north_z0', 'south_zMax', 'west_x0', 'east_xMax', 'ceiling']),
      color: z.string(),
      secondaryColor: z.string().optional(),
      pattern: z.enum(['damask_teal', 'solid', 'textured']),
    }),
    floor: z.object({
      color: z.string(),
      secondaryColor: z.string(),
      style: z.enum(['marble', 'wood', 'tile']),
    }),
    ceiling: z.object({
      color: z.string(),
      accentColor: z.string(),
      style: z.enum(['false_ceiling_blue_white', 'flat']),
    }),
    ambientLighting: z.array(
      z.object({
        color: z.string(),
        position: z.tuple([z.number(), z.number(), z.number()]),
        intensity: z.number(),
      })
    ),
  }),
  objects: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      category: z.enum(['furniture', 'equipment', 'architecture', 'decor', 'lighting']),
      type: z.enum([
        'bed',
        'wardrobe',
        'desk',
        'chair',
        'bookshelf',
        'nightstand',
        'laptop',
        'monitor',
        'air_purifier',
        'air_conditioner',
        'ceiling_fan',
        'window',
        'door',
        'mirror',
        'chalkboard',
        'lamp',
        'wall_art',
        'rug',
        'router',
        'switchboard',
        'custom_voxel',
      ]),
      position: z.tuple([z.number(), z.number(), z.number()]),
      dimensions: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
      rotation: z.tuple([z.number(), z.number(), z.number()]),
      color: z.string(),
      secondaryColor: z.string().optional(),
      material: z.enum(['wood', 'matte', 'metal', 'fabric', 'glass', 'emissive', 'voxel']),
      appearance: z.string(),
      interactive: z.boolean(),
      simplified: z.boolean(),
      confidence: z.number().min(0).max(1),
      wallAttachment: z
        .enum(['none', 'north_z0', 'south_zMax', 'west_x0', 'east_xMax', 'ceiling'])
        .optional(),
      metadata: z.record(z.unknown()).optional(),
    })
  ),
  excludedClutter: z.array(z.object({ name: z.string(), reason: z.string() })),
  notes: z.array(z.string()),
});

export function validateSceneClient(candidate: unknown): RoomScene {
  return RoomSceneClientSchema.parse(candidate) as RoomScene;
}

export function clampObjectToRoom(
  obj: RoomObject,
  dims: { length: number; width: number; height: number }
): RoomObject {
  return {
    ...obj,
    position: [
      Number(Math.min(Math.max(obj.position[0], 0), dims.length).toFixed(2)),
      Number(Math.min(Math.max(obj.position[1], 0), dims.height - 0.1).toFixed(2)),
      Number(Math.min(Math.max(obj.position[2], 0), dims.width).toFixed(2)),
    ],
  };
}
