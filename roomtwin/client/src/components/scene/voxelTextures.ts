import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function getCached(key: string, factory: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const tex = factory();
  textureCache.set(key, tex);
  return tex;
}

function createPixelCanvas(
  width: number,
  height: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function finalizeVoxelTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function shiftHexColor(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(parseInt(clean.slice(0, 2), 16) + delta);
  const g = clamp(parseInt(clean.slice(2, 4), 16) + delta);
  const b = clamp(parseInt(clean.slice(4, 6), 16) + delta);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

/**
 * 8-bit pixel-art teal & antique-gold damask wallpaper texture matching the bedroom accent wall.
 */
export function createTealDamaskTexture(
  baseColor = '#2e7d82',
  motifColor = '#a49b80'
): THREE.CanvasTexture {
  return getCached(`damask:${baseColor}:${motifColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(32, 32);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 32, 32);

    const darkTeal = shiftHexColor(baseColor, -18);
    const lightTeal = shiftHexColor(baseColor, 18);
    for (let y = 0; y < 32; y += 2) {
      for (let x = 0; x < 32; x += 2) {
        if ((x * 7 + y * 13) % 11 === 0) {
          ctx.fillStyle = darkTeal;
          ctx.fillRect(x, y, 2, 2);
        } else if ((x * 5 + y * 3) % 13 === 0) {
          ctx.fillStyle = lightTeal;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    const drawMotif = (cx: number, cy: number) => {
      ctx.fillStyle = motifColor;
      const pts: Array<[number, number]> = [
        [0, -5], [-1, -4], [1, -4], [-2, -3], [2, -3],
        [-3, -2], [3, -2], [-2, -1], [0, -1], [2, -1],
        [-4, 0], [-1, 0], [1, 0], [4, 0],
        [-2, 1], [0, 1], [2, 1], [-3, 2], [3, 2],
        [-2, 3], [2, 3], [-1, 4], [1, 4], [0, 5],
      ];
      for (const [dx, dy] of pts) {
        ctx.fillRect((cx + dx + 32) % 32, (cy + dy + 32) % 32, 1, 1);
      }
    };

    drawMotif(8, 8);
    drawMotif(24, 24);
    drawMotif(24, 8);
    drawMotif(8, 24);

    return finalizeVoxelTexture(canvas, 4, 3);
  });
}

/**
 * Light marble-style tiled 8-bit pixel floor texture.
 */
export function createMarbleFloorTexture(
  baseColor = '#dcdcd2',
  veinColor = '#c2c4ba'
): THREE.CanvasTexture {
  return getCached(`marble:${baseColor}:${veinColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(32, 32);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 32, 32);

    ctx.fillStyle = shiftHexColor(baseColor, -18);
    ctx.fillRect(0, 0, 32, 1);
    ctx.fillRect(0, 0, 1, 32);
    ctx.fillRect(0, 16, 32, 1);
    ctx.fillRect(16, 0, 1, 32);

    ctx.fillStyle = veinColor;
    for (let i = 2; i < 15; i++) {
      ctx.fillRect(i, Math.floor(i * 0.7) + 2, 1, 1);
      ctx.fillRect(i + 16, Math.floor(15 - i * 0.6) + 16, 1, 1);
    }
    ctx.fillStyle = shiftHexColor(baseColor, 14);
    for (let i = 3; i < 14; i += 2) {
      ctx.fillRect(i + 15, i, 2, 1);
      ctx.fillRect(i, i + 15, 2, 1);
    }

    return finalizeVoxelTexture(canvas, 7, 6);
  });
}

/**
 * Dark-brown horizontally-banded 8-bit wood grain texture matching the sliding wardrobe.
 */
export function createWardrobeWoodTexture(
  base = '#3a2820',
  stripe = '#5c4234'
): THREE.CanvasTexture {
  return getCached(`wardrobe:${base}:${stripe}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 32);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 16, 32);

    const dark = shiftHexColor(base, -16);
    const mid = shiftHexColor(base, 14);
    for (let y = 0; y < 32; y += 4) {
      ctx.fillStyle = stripe;
      ctx.fillRect(0, y, 16, 2);
      ctx.fillStyle = dark;
      ctx.fillRect(0, y + 3, 16, 1);
    }
    ctx.fillStyle = mid;
    ctx.fillRect(4, 0, 1, 32);
    ctx.fillRect(11, 0, 1, 32);

    return finalizeVoxelTexture(canvas, 2, 2);
  });
}

/**
 * 8-bit dark brown & cream floral curtain texture.
 */
export function createCurtainTexture(
  base = '#3d2a21',
  band = '#ded4bf'
): THREE.CanvasTexture {
  return getCached(`curtain:${base}:${band}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 32);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 16, 32);

    const shadow = shiftHexColor(base, -16);
    const highlight = shiftHexColor(base, 16);
    for (let x = 0; x < 16; x += 4) {
      ctx.fillStyle = shadow;
      ctx.fillRect(x, 0, 1, 32);
      ctx.fillStyle = highlight;
      ctx.fillRect(x + 2, 0, 1, 32);
    }

    ctx.fillStyle = band;
    ctx.fillRect(0, 4, 16, 1);
    ctx.fillRect(0, 11, 16, 1);
    for (let x = 1; x < 16; x += 4) {
      ctx.fillRect(x, 6, 2, 2);
      ctx.fillRect(x + 1, 8, 2, 2);
    }

    return finalizeVoxelTexture(canvas, 3, 1);
  });
}

/**
 * 8-bit pixel-art chalkboard texture with chalk equations.
 */
export function createChalkboardTexture(): THREE.CanvasTexture {
  return getCached('chalkboard', () => {
    const [canvas, ctx] = createPixelCanvas(32, 48);
    ctx.fillStyle = '#14191c';
    ctx.fillRect(0, 0, 32, 48);

    // Pixel wood/slate border
    ctx.fillStyle = '#2d353b';
    ctx.fillRect(0, 0, 32, 2);
    ctx.fillRect(0, 46, 32, 2);
    ctx.fillRect(0, 0, 2, 48);
    ctx.fillRect(30, 0, 2, 48);

    ctx.fillStyle = '#242d33';
    ctx.fillRect(2, 2, 28, 44);
    ctx.fillStyle = '#1b2226';
    ctx.fillRect(3, 4, 26, 40);

    ctx.fillStyle = '#d8e2ea';
    const rows = [7, 12, 18, 25, 32, 38];
    rows.forEach((y, idx) => {
      ctx.fillRect(4, y, 10 + ((idx * 5) % 12), 1);
      ctx.fillRect(6, y + 2, 16 - ((idx * 3) % 8), 1);
    });
    ctx.fillStyle = '#94d2bd';
    ctx.fillRect(19, 15, 1, 1);
    ctx.fillRect(20, 13, 1, 2);
    ctx.fillRect(21, 12, 2, 1);
    ctx.fillRect(23, 13, 1, 2);
    ctx.fillRect(24, 15, 1, 1);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * Woven bedside rug 8-bit pixel pattern.
 */
export function createRugTexture(
  primary = '#8f2727',
  accent = '#e2d5b8'
): THREE.CanvasTexture {
  return getCached(`rug:${primary}:${accent}`, () => {
    const [canvas, ctx] = createPixelCanvas(24, 16);
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 24, 16);

    // Subtle woven pixel texture
    const dark = shiftHexColor(primary, -18);
    for (let y = 0; y < 16; y += 2) {
      for (let x = (y / 2) % 2; x < 24; x += 2) {
        ctx.fillStyle = dark;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    ctx.fillStyle = accent;
    ctx.fillRect(1, 1, 22, 1);
    ctx.fillRect(1, 14, 22, 1);
    ctx.fillRect(1, 1, 1, 14);
    ctx.fillRect(22, 1, 1, 14);

    ctx.fillStyle = '#1f2937';
    ctx.fillRect(5, 5, 4, 6);
    ctx.fillRect(15, 5, 4, 6);
    ctx.fillStyle = accent;
    ctx.fillRect(6, 7, 2, 2);
    ctx.fillRect(16, 7, 2, 2);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 5x7 8-bit bitmap pixel glyph table for authentic retro signage.
 */
const PIXEL_FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

/**
 * Crisp 8-bit bitmap nameplate texture for door/gate signage (e.g. "WASHROOM").
 */
export function createGateSignTexture(label = 'WASHROOM'): THREE.CanvasTexture {
  const upper = label.toUpperCase();
  return getCached(`gatesign:${upper}`, () => {
    const textW = Math.max(upper.length * 6 - 1, 10);
    const width = textW + 8;
    const height = 15;
    const [canvas, ctx] = createPixelCanvas(width, height);

    ctx.fillStyle = '#1c1512';
    ctx.fillRect(0, 0, width, height);

    // 1-pixel retro border
    ctx.fillStyle = '#d6c3a5';
    ctx.fillRect(1, 1, width - 2, 1);
    ctx.fillRect(1, height - 2, width - 2, 1);
    ctx.fillRect(1, 1, 1, height - 2);
    ctx.fillRect(width - 2, 1, 1, height - 2);

    ctx.fillStyle = '#f8f1e5';
    for (let i = 0; i < upper.length; i++) {
      const glyph = PIXEL_FONT_5X7[upper[i]] || PIXEL_FONT_5X7[' '];
      const ox = 4 + i * 6;
      const oy = 4;
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === '1') {
            ctx.fillRect(ox + col, oy + row, 1, 1);
          }
        }
      }
    }

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit Steelbird-inspired red & silver SB emblem for the helmet forehead.
 */
export function createHelmetLogoTexture(): THREE.CanvasTexture {
  return getCached('helmetLogo', () => {
    const [canvas, ctx] = createPixelCanvas(16, 12);
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, 16, 12);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(2, 2, 5, 2);
    ctx.fillRect(2, 4, 2, 2);
    ctx.fillRect(2, 5, 5, 2);
    ctx.fillRect(5, 7, 2, 2);
    ctx.fillRect(2, 8, 5, 2);

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(8, 2, 6, 8);
    ctx.fillStyle = '#111317';
    ctx.fillRect(9, 3, 4, 2);
    ctx.fillRect(9, 6, 3, 3);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * Subtle 8-bit pixel plaster/wall texture with light pixel speckling and baseboard line.
 */
export function createPixelPlasterTexture(
  baseColor = '#f1f2ee',
  repeatX = 6,
  repeatY = 4
): THREE.CanvasTexture {
  return getCached(`plaster:${baseColor}:${repeatX}:${repeatY}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 16);

    const shade = shiftHexColor(baseColor, -10);
    const light = shiftHexColor(baseColor, 8);
    for (let y = 0; y < 16; y += 2) {
      for (let x = 0; x < 16; x += 2) {
        if ((x * 3 + y * 7) % 13 === 0) {
          ctx.fillStyle = shade;
          ctx.fillRect(x, y, 1, 1);
        } else if ((x * 5 + y * 11) % 17 === 0) {
          ctx.fillStyle = light;
          ctx.fillRect(x + 1, y, 1, 1);
        }
      }
    }

    return finalizeVoxelTexture(canvas, repeatX, repeatY);
  });
}

/**
 * 8-bit pixel wood plank grain for bed, desk, nightstand, and wooden frames.
 */
export function createWoodGrainTexture(
  baseColor = '#35221a',
  repeatX = 2,
  repeatY = 2
): THREE.CanvasTexture {
  return getCached(`wood:${baseColor}:${repeatX}:${repeatY}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 16);

    const dark = shiftHexColor(baseColor, -14);
    const light = shiftHexColor(baseColor, 16);

    for (let y = 0; y < 16; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? dark : light;
      ctx.fillRect(0, y, 16, 1);
    }
    ctx.fillStyle = dark;
    ctx.fillRect(3, 0, 1, 16);
    ctx.fillRect(11, 0, 1, 16);
    ctx.fillStyle = light;
    ctx.fillRect(6, 3, 4, 1);
    ctx.fillRect(1, 11, 5, 1);

    return finalizeVoxelTexture(canvas, repeatX, repeatY);
  });
}

/**
 * 8-bit quilted/woven pixel fabric texture for bedding, blankets, and pillows.
 */
export function createQuiltBlanketTexture(
  baseColor = '#5e2f87',
  repeatX = 3,
  repeatY = 3
): THREE.CanvasTexture {
  return getCached(`quilt:${baseColor}:${repeatX}:${repeatY}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 16);

    const dark = shiftHexColor(baseColor, -18);
    const light = shiftHexColor(baseColor, 16);

    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (x % 8 === 0 || y % 8 === 0) {
          ctx.fillStyle = dark;
          ctx.fillRect(x, y, 1, 1);
        } else if ((x + y) % 4 === 0) {
          ctx.fillStyle = light;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    return finalizeVoxelTexture(canvas, repeatX, repeatY);
  });
}

/**
 * 8-bit pixel tabletop / painted furniture panel texture.
 */
export function createDeskTopTexture(
  baseColor = '#f2f3f5',
  repeatX = 3,
  repeatY = 2
): THREE.CanvasTexture {
  return getCached(`deskTop:${baseColor}:${repeatX}:${repeatY}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 16);

    const speck = shiftHexColor(baseColor, -12);
    const edge = shiftHexColor(baseColor, -20);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 0, 1, 16);

    ctx.fillStyle = speck;
    ctx.fillRect(4, 4, 1, 1);
    ctx.fillRect(11, 7, 1, 1);
    ctx.fillRect(7, 12, 1, 1);
    ctx.fillRect(13, 3, 1, 1);

    return finalizeVoxelTexture(canvas, repeatX, repeatY);
  });
}

/**
 * 8-bit pixel drawer front panel with crisp retro bevel border.
 */
export function createDrawerFrontTexture(baseColor = '#e5e1d6'): THREE.CanvasTexture {
  return getCached(`drawer:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 10);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 10);

    const light = shiftHexColor(baseColor, 16);
    const dark = shiftHexColor(baseColor, -24);

    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 0, 1, 10);

    ctx.fillStyle = dark;
    ctx.fillRect(0, 9, 16, 1);
    ctx.fillRect(15, 0, 1, 10);
    ctx.fillRect(2, 2, 12, 6);

    ctx.fillStyle = baseColor;
    ctx.fillRect(3, 3, 10, 4);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit pixel mechanical keyboard keycap grid texture.
 */
export function createKeyboardTexture(baseColor = '#eceef2'): THREE.CanvasTexture {
  return getCached(`keyboard:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(24, 10);
    ctx.fillStyle = '#272c36';
    ctx.fillRect(0, 0, 24, 10);

    ctx.fillStyle = baseColor;
    for (let row = 1; row < 8; row += 2) {
      for (let col = 1; col < 23; col += 2) {
        ctx.fillRect(col, row, 1, 1);
      }
    }
    // Spacebar & retro accent keycaps (ESC + Enter)
    ctx.fillRect(7, 7, 9, 1);
    ctx.fillStyle = '#e633c6';
    ctx.fillRect(1, 1, 2, 1);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(20, 4, 2, 2);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit pixel retro code-editor / terminal laptop display texture.
 */
export function createLaptopScreenTexture(accentColor = '#38bdf8'): THREE.CanvasTexture {
  return getCached(`laptopScreen:${accentColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(24, 16);
    ctx.fillStyle = '#0b101b';
    ctx.fillRect(0, 0, 24, 16);

    // Top window titlebar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 24, 2);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(1, 0, 1, 1);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(3, 0, 1, 1);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(5, 0, 1, 1);

    // Left file tree sidebar
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 2, 5, 14);
    ctx.fillStyle = '#475569';
    ctx.fillRect(1, 4, 3, 1);
    ctx.fillRect(1, 6, 2, 1);
    ctx.fillRect(1, 8, 3, 1);
    ctx.fillRect(1, 10, 2, 1);

    // Pixel code lines
    ctx.fillStyle = accentColor;
    ctx.fillRect(7, 4, 8, 1);
    ctx.fillRect(9, 8, 10, 1);
    ctx.fillRect(7, 12, 6, 1);

    ctx.fillStyle = '#a855f7';
    ctx.fillRect(7, 6, 5, 1);
    ctx.fillRect(9, 10, 4, 1);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(13, 6, 7, 1);
    ctx.fillRect(14, 10, 6, 1);
    ctx.fillRect(14, 12, 5, 1);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit breathable pixel mesh texture for the ergonomic office chair.
 */
export function createChairMeshTexture(baseColor = '#8a9199'): THREE.CanvasTexture {
  return getCached(`chairMesh:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(8, 8);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 8, 8);

    const hole = shiftHexColor(baseColor, -34);
    ctx.fillStyle = hole;
    for (let y = 0; y < 8; y += 2) {
      for (let x = y % 4 === 0 ? 0 : 1; x < 8; x += 2) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    return finalizeVoxelTexture(canvas, 4, 4);
  });
}

/**
 * 8-bit pixel book spine texture with retro gold/cream bands.
 */
export function createBookSpineTexture(baseColor: string): THREE.CanvasTexture {
  return getCached(`bookSpine:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(8, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 8, 16);

    const shade = shiftHexColor(baseColor, -18);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 1, 16);
    ctx.fillRect(7, 0, 1, 16);

    ctx.fillStyle = '#e2d5b8';
    ctx.fillRect(1, 2, 6, 1);
    ctx.fillRect(1, 13, 6, 1);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit pixel wall-art paintings (landscape / certificate / framed portrait).
 */
export function createWallArtTexture(
  variant: 'landscape' | 'certificate' | 'photo',
  frameColor = '#6e5842',
  innerColor = '#d9d4c7'
): THREE.CanvasTexture {
  return getCached(`wallArt:${variant}:${frameColor}:${innerColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(20, 20);
    // Outer pixel frame
    ctx.fillStyle = frameColor;
    ctx.fillRect(0, 0, 20, 20);
    ctx.fillStyle = shiftHexColor(frameColor, -18);
    ctx.fillRect(1, 1, 18, 18);
    ctx.fillStyle = innerColor;
    ctx.fillRect(2, 2, 16, 16);

    if (variant === 'landscape') {
      // 8-bit sky, sun, mountain, and trees
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(3, 3, 14, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(13, 4, 2, 2);
      // Mountains
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(3, 10, 14, 7);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(4, 9, 5, 2);
      ctx.fillRect(10, 8, 6, 3);
      ctx.fillStyle = '#365314';
      ctx.fillRect(5, 12, 2, 4);
      ctx.fillRect(13, 13, 2, 3);
    } else if (variant === 'certificate') {
      // 8-bit parchment lines & gold seal
      ctx.fillStyle = '#f8f4e8';
      ctx.fillRect(3, 3, 14, 14);
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 5, 8, 1);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(5, 8, 10, 1);
      ctx.fillRect(5, 10, 10, 1);
      ctx.fillRect(5, 12, 7, 1);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(13, 12, 3, 3);
    } else {
      // 8-bit framed silhouette photo
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(3, 3, 14, 14);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(3, 3, 14, 9);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 6, 4, 4);
      ctx.fillRect(6, 11, 8, 6);
    }

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit pixel ornate mirror frame & diagonal pixel glass glint.
 */
export function createMirrorFrameTexture(baseColor = '#8e8a7f'): THREE.CanvasTexture {
  return getCached(`mirrorFrame:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 16);

    const light = shiftHexColor(baseColor, 26);
    const dark = shiftHexColor(baseColor, -26);
    for (let i = 0; i < 16; i += 2) {
      ctx.fillStyle = light;
      ctx.fillRect(i, 0, 1, 16);
      ctx.fillStyle = dark;
      ctx.fillRect((i + 1) % 16, 0, 1, 16);
    }

    return finalizeVoxelTexture(canvas, 3, 1);
  });
}

export function createMirrorGlassTexture(baseColor = '#cfe3eb'): THREE.CanvasTexture {
  return getCached(`mirrorGlass:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 16);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 16);

    ctx.fillStyle = '#f8fafc';
    for (let i = 2; i < 12; i++) {
      ctx.fillRect(i, 13 - i, 2, 1);
    }
    for (let i = 6; i < 14; i++) {
      ctx.fillRect(i, 17 - i, 1, 1);
    }

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit pixel air-conditioner louver & purifier vent textures.
 */
export function createACUnitTexture(baseColor = '#f4f6f8'): THREE.CanvasTexture {
  return getCached(`acUnit:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(24, 12);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 24, 12);

    const seam = shiftHexColor(baseColor, -24);
    ctx.fillStyle = seam;
    ctx.fillRect(1, 2, 22, 1);
    ctx.fillRect(1, 9, 22, 1);
    ctx.fillRect(1, 10, 22, 1);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

export function createPurifierVentTexture(baseColor = '#cbd5e1'): THREE.CanvasTexture {
  return getCached(`purifierVent:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(12, 12);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 12, 12);

    ctx.fillStyle = '#334155';
    for (let y = 1; y < 11; y += 2) {
      for (let x = 1; x < 11; x += 2) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    return finalizeVoxelTexture(canvas, 2, 2);
  });
}

/**
 * 8-bit pixel paneled door leaf texture.
 */
export function createDoorPanelTexture(
  leafColor = '#3b2820',
  frameColor = '#241812'
): THREE.CanvasTexture {
  return getCached(`doorPanel:${leafColor}:${frameColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 32);
    ctx.fillStyle = leafColor;
    ctx.fillRect(0, 0, 16, 32);

    const highlight = shiftHexColor(leafColor, 14);
    ctx.fillStyle = frameColor;
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 31, 16, 1);
    ctx.fillRect(0, 0, 1, 32);
    ctx.fillRect(15, 0, 1, 32);

    // Subtle vertical wood grain pixels
    ctx.fillStyle = highlight;
    ctx.fillRect(3, 2, 1, 28);
    ctx.fillRect(8, 2, 1, 28);
    ctx.fillRect(12, 2, 1, 28);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * Realistic 8-bit pixel-art jacket texture (collar/lapels, zipper/buttons, pockets, plaid/puffer quilting).
 */
export function createJacketTexture(
  style: 'black_coat' | 'navy_blazer' | 'brown_plaid' | 'black_puffer_yellow' | 'grey_zip',
  baseColor: string
): THREE.CanvasTexture {
  return getCached(`jacket:${style}:${baseColor}`, () => {
    const [canvas, ctx] = createPixelCanvas(16, 28);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 16, 28);

    const dark = shiftHexColor(baseColor, -22);
    const light = shiftHexColor(baseColor, 20);

    // Outer pixel border shading along jacket edges
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, 1, 28);
    ctx.fillRect(15, 0, 1, 28);
    ctx.fillRect(0, 27, 16, 1);

    // Style-specific fabric weave / quilting
    if (style === 'brown_plaid') {
      ctx.fillStyle = light;
      for (let y = 3; y < 26; y += 3) ctx.fillRect(1, y, 14, 1);
      for (let x = 2; x < 14; x += 3) ctx.fillRect(x, 2, 1, 24);
      // Red inner collar peeking at top
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(6, 0, 4, 4);
    } else if (style === 'black_puffer_yellow') {
      // Horizontal puffer seams
      ctx.fillStyle = light;
      for (let y = 4; y < 22; y += 4) ctx.fillRect(1, y, 14, 1);
      // Bright yellow hoodie/shirt hem peeking below
      ctx.fillStyle = '#eab308';
      ctx.fillRect(2, 22, 12, 4);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(3, 26, 10, 2);
    } else if (style === 'grey_zip') {
      ctx.fillStyle = '#374151';
      ctx.fillRect(1, 10, 14, 4);
      ctx.fillStyle = light;
      ctx.fillRect(2, 5, 12, 1);
    } else {
      // Subtle vertical lapel & drape shading
      ctx.fillStyle = light;
      ctx.fillRect(3, 2, 1, 24);
      ctx.fillRect(12, 2, 1, 24);
    }

    // Center collar / V-neck inner shirt + zipper/buttons
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(6, 0, 4, 3);
    ctx.fillStyle = style === 'navy_blazer' ? '#e2e8f0' : '#475569';
    ctx.fillRect(7, 1, 2, 2);
    // Center zipper or button placket
    ctx.fillStyle = style === 'grey_zip' || style === 'black_coat' ? '#94a3b8' : dark;
    ctx.fillRect(7, 4, 2, 18);

    // Side pocket flaps
    ctx.fillStyle = dark;
    ctx.fillRect(2, 16, 4, 2);
    ctx.fillRect(10, 16, 4, 2);
    ctx.fillStyle = light;
    ctx.fillRect(2, 15, 4, 1);
    ctx.fillRect(10, 15, 4, 1);

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * 8-bit pixel-art hanging coats, jackets, and plaid blazer matching the open top-left wardrobe photo.
 */
export function createWardrobeClothesTexture(): THREE.CanvasTexture {
  return getCached('wardrobeClothes', () => {
    const [canvas, ctx] = createPixelCanvas(48, 36);
    // Light grey interior cabinet back
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, 0, 48, 36);
    ctx.fillStyle = '#828996';
    ctx.fillRect(0, 0, 48, 4);

    // Chrome hanging rod near top
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(0, 4, 48, 1);

    // Row of hanging coats & jackets matching reference photo palette
    const garments: Array<{ x: number; w: number; h: number; color: string; trim?: string; accent?: string }> = [
      { x: 1, w: 5, h: 29, color: '#14171c', trim: '#2c323b' },
      { x: 6, w: 4, h: 27, color: '#1e293b', trim: '#334155' },
      { x: 10, w: 6, h: 28, color: '#6e5038', trim: '#8c694a', accent: '#b91c1c' }, // brown plaid + red collar hint
      { x: 16, w: 5, h: 26, color: '#1d3557', trim: '#2b4c7e' },
      { x: 21, w: 5, h: 25, color: '#111318', trim: '#272b36' },
      { x: 26, w: 5, h: 28, color: '#0f1116', trim: '#222630', accent: '#eab308' }, // black coat + yellow shirt peeking below
      { x: 31, w: 5, h: 29, color: '#1e293b', trim: '#334155' },
      { x: 36, w: 5, h: 27, color: '#6b7280', trim: '#4b5563' }, // grey patterned jacket
      { x: 41, w: 6, h: 29, color: '#14171c', trim: '#2c323b' },
    ];

    for (const g of garments) {
      // Hanger wire
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(g.x + Math.floor(g.w / 2), 4, 1, 2);

      // Optional bright inner shirt peeking under coat
      if (g.accent === '#eab308') {
        ctx.fillStyle = '#eab308';
        ctx.fillRect(g.x + 1, 6 + g.h - 4, g.w - 2, 5);
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(g.x + 1, 6 + g.h, g.w - 2, 1);
      }

      // Garment silhouette
      ctx.fillStyle = g.color;
      ctx.fillRect(g.x, 6, g.w, g.h - (g.accent === '#eab308' ? 4 : 0));

      // Vertical pleat / pixel shading
      ctx.fillStyle = g.trim || '#334155';
      ctx.fillRect(g.x + 1, 7, 1, g.h - 3);
      if (g.color === '#6e5038') {
        // Brown plaid checks
        for (let py = 8; py < 30; py += 3) {
          ctx.fillRect(g.x + 2, py, 3, 1);
        }
      }
      if (g.accent === '#b91c1c') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(g.x + 1, 6, 3, 2);
      }
    }

    return finalizeVoxelTexture(canvas, 1, 1);
  });
}

/**
 * General-purpose 8-bit pixel dither texture for crisp retro surfaces.
 */
export function createPixelDitherTexture(
  baseColor: string,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  return getCached(`dither:${baseColor}:${repeatX}:${repeatY}`, () => {
    const [canvas, ctx] = createPixelCanvas(8, 8);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 8, 8);

    const alt = shiftHexColor(baseColor, -10);
    ctx.fillStyle = alt;
    for (let y = 0; y < 8; y += 2) {
      for (let x = y % 4 === 0 ? 0 : 1; x < 8; x += 2) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    return finalizeVoxelTexture(canvas, repeatX, repeatY);
  });
}
