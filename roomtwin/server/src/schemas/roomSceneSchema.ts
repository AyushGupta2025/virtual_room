import { z } from 'zod';

export const ObjectCategorySchema = z.enum([
  'furniture',
  'equipment',
  'architecture',
  'decor',
  'lighting',
]);

export const ObjectTypeSchema = z.enum([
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
]);

export const WallAttachmentSchema = z.enum([
  'none',
  'north_z0',
  'south_zMax',
  'west_x0',
  'east_xMax',
  'ceiling',
]);

export const RoomDimensionsSchema = z.object({
  length: z.number().min(4).max(60).default(18),
  width: z.number().min(4).max(60).default(12),
  height: z.number().min(6).max(24).default(10),
});

export const RoomObjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: ObjectCategorySchema.default('furniture'),
  type: ObjectTypeSchema.default('custom_voxel'),
  position: z.tuple([z.number(), z.number(), z.number()]),
  dimensions: z.tuple([
    z.number().positive(),
    z.number().positive(),
    z.number().positive(),
  ]),
  rotation: z.tuple([z.number(), z.number(), z.number()]).default([0, 0, 0]),
  color: z.string().default('#8b7355'),
  secondaryColor: z.string().optional(),
  material: z
    .enum(['wood', 'matte', 'metal', 'fabric', 'glass', 'emissive', 'voxel'])
    .default('voxel'),
  appearance: z.string().default('voxel'),
  interactive: z.boolean().default(true),
  simplified: z.boolean().default(true),
  confidence: z.number().min(0).max(1).default(0.8),
  wallAttachment: WallAttachmentSchema.default('none'),
  metadata: z.record(z.unknown()).optional(),
});

export const RoomArchitectureSchema = z.object({
  dimensions: RoomDimensionsSchema,
  wallColor: z.string().default('#f2f3ef'),
  accentWall: z
    .object({
      wall: WallAttachmentSchema.default('east_xMax'),
      color: z.string().default('#2d7a80'),
      secondaryColor: z.string().default('#9c957e'),
      pattern: z.enum(['damask_teal', 'solid', 'textured']).default('damask_teal'),
    })
    .default({
      wall: 'east_xMax',
      color: '#2d7a80',
      secondaryColor: '#9c957e',
      pattern: 'damask_teal',
    }),
  floor: z
    .object({
      color: z.string().default('#dcdcd4'),
      secondaryColor: z.string().default('#c6c7be'),
      style: z.enum(['marble', 'wood', 'tile']).default('marble'),
    })
    .default({
      color: '#dcdcd4',
      secondaryColor: '#c6c7be',
      style: 'marble',
    }),
  ceiling: z
    .object({
      color: z.string().default('#f4f6f8'),
      accentColor: z.string().default('#5fb3e4'),
      style: z.enum(['false_ceiling_blue_white', 'flat']).default('false_ceiling_blue_white'),
    })
    .default({
      color: '#f4f6f8',
      accentColor: '#5fb3e4',
      style: 'false_ceiling_blue_white',
    }),
  ambientLighting: z
    .array(
      z.object({
        color: z.string(),
        position: z.tuple([z.number(), z.number(), z.number()]),
        intensity: z.number().min(0).max(10).default(2.5),
      })
    )
    .default([]),
});

export const ExcludedClutterItemSchema = z.object({
  name: z.string(),
  reason: z.string(),
});

export const RoomSceneSchema = z.object({
  version: z.string().default('1.0'),
  roomName: z.string().default('My Room'),
  source: z.enum(['ai_reconstructed', 'demo_preset', 'manual']).default('ai_reconstructed'),
  architecture: RoomArchitectureSchema,
  objects: z.array(RoomObjectSchema),
  excludedClutter: z.array(ExcludedClutterItemSchema).default([]),
  providerInfo: z
    .object({
      provider: z.string(),
      model: z.string(),
      analyzedAt: z.string(),
      imageCount: z.number(),
    })
    .optional(),
  notes: z.array(z.string()).default([]),
});

export type RoomScene = z.infer<typeof RoomSceneSchema>;
export type RoomObject = z.infer<typeof RoomObjectSchema>;
export type RoomDimensions = z.infer<typeof RoomDimensionsSchema>;

const CLUTTER_KEYWORDS = [
  'mosquito',
  'medicine',
  'pill',
  'bottle',
  'charger',
  'cable',
  'wire',
  'garment',
  'shirt',
  'towel',
  'paper',
  'stationery',
  'pen',
  'pencil',
  'clutter',
  'wrapper',
  'plastic bag',
  'lotion',
  'cream',
  'perfume',
];

const ESSENTIAL_KEYWORDS = [
  'purifier',
  'conditioner',
  'ac',
  'laptop',
  'monitor',
  'bed',
  'wardrobe',
  'desk',
  'chair',
  'bookshelf',
  'shelf',
  'mirror',
  'chalkboard',
  'blackboard',
  'fan',
  'lamp',
  'door',
  'window',
  'curtain',
  'nightstand',
  'table',
  'router',
  'rug',
];

/**
 * Validates, declutters, deduplicates, and clamps AI-generated scene JSON
 * into the user's exact room dimensions (default 14x12x10 ft).
 */
export function normalizeAndValidateScene(
  rawJson: unknown,
  dimensions: RoomDimensions,
  meta: {
    source: 'ai_reconstructed' | 'demo_preset' | 'manual';
    provider: string;
    model: string;
    imageCount: number;
  }
): RoomScene {
  const parsed = RoomSceneSchema.parse(rawJson);

  const L = dimensions.length;
  const W = dimensions.width;
  const H = dimensions.height;

  const seenIds = new Set<string>();
  const extraExcluded: Array<{ name: string; reason: string }> = [...parsed.excludedClutter];

  const cleanObjects: RoomObject[] = [];

  for (const obj of parsed.objects) {
    const lowerName = obj.name.toLowerCase();
    const isEssential = ESSENTIAL_KEYWORDS.some((kw) => lowerName.includes(kw));
    const isClutter = !isEssential && CLUTTER_KEYWORDS.some((kw) => lowerName.includes(kw));

    if (isClutter) {
      extraExcluded.push({
        name: obj.name,
        reason: 'Automatically excluded by RoomTwin intelligent decluttering filter',
      });
      continue;
    }

    // Ensure unique ID
    let uniqueId = obj.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    let counter = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${obj.id}_${counter++}`;
    }
    seenIds.add(uniqueId);

    // Clamp dimensions so nothing exceeds room bounds
    const dx = Math.min(Math.max(obj.dimensions[0], 0.25), L);
    const dy = Math.min(Math.max(obj.dimensions[1], 0.1), H);
    const dz = Math.min(Math.max(obj.dimensions[2], 0.25), W);

    // Clamp bottom-center position within [0..L], [0..H-dy], [0..W]
    const px = Math.min(Math.max(obj.position[0], 0), L);
    const py = Math.min(Math.max(obj.position[1], 0), Math.max(0, H - 0.1));
    const pz = Math.min(Math.max(obj.position[2], 0), W);

    cleanObjects.push({
      ...obj,
      id: uniqueId,
      position: [Number(px.toFixed(2)), Number(py.toFixed(2)), Number(pz.toFixed(2))],
      dimensions: [Number(dx.toFixed(2)), Number(dy.toFixed(2)), Number(dz.toFixed(2))],
      simplified: true,
    });
  }

  return {
    ...parsed,
    source: meta.source,
    architecture: {
      ...parsed.architecture,
      dimensions: {
        length: L,
        width: W,
        height: H,
      },
    },
    objects: cleanObjects,
    excludedClutter: extraExcluded,
    providerInfo: {
      provider: meta.provider,
      model: meta.model,
      analyzedAt: new Date().toISOString(),
      imageCount: meta.imageCount,
    },
  };
}
