import { useMemo } from 'react';
import { RoomObject } from '../../../types/scene';
import {
  createBookSpineTexture,
  createDeskTopTexture,
  createHelmetLogoTexture,
  createPixelDitherTexture,
} from '../voxelTextures';

interface BookSpec {
  offsetZ: number;
  w: number;
  h: number;
  d: number;
  color: string;
  tiltZ?: number;
}

const UPPER_SHELF_BOOKS: BookSpec[] = [
  { offsetZ: -0.4, w: 0.11, h: 0.82, d: 0.62, color: '#1e293b' },
  { offsetZ: -0.32, w: 0.09, h: 0.76, d: 0.58, color: '#991b1b' },
  { offsetZ: -0.24, w: 0.12, h: 0.85, d: 0.64, color: '#1d4ed8' },
  { offsetZ: -0.14, w: 0.08, h: 0.72, d: 0.56, color: '#d97706' },
  { offsetZ: -0.06, w: 0.11, h: 0.8, d: 0.6, color: '#0f766e' },
  { offsetZ: 0.04, w: 0.09, h: 0.74, d: 0.58, color: '#e2e8f0' },
  { offsetZ: 0.13, w: 0.12, h: 0.84, d: 0.62, color: '#6d28d9' },
  { offsetZ: 0.23, w: 0.1, h: 0.77, d: 0.58, color: '#b45309' },
  { offsetZ: 0.34, w: 0.1, h: 0.75, d: 0.58, color: '#334155', tiltZ: -0.18 },
];

const MID_SHELF_BOOKS: BookSpec[] = [
  { offsetZ: -0.36, w: 0.12, h: 0.8, d: 0.6, color: '#15803d' },
  { offsetZ: -0.26, w: 0.1, h: 0.74, d: 0.58, color: '#2563eb' },
  { offsetZ: -0.17, w: 0.11, h: 0.82, d: 0.62, color: '#dc2626' },
  { offsetZ: -0.06, w: 0.1, h: 0.7, d: 0.55, color: '#facc15', tiltZ: -0.15 },
];

function RealisticBook({
  book,
  shelfY,
  dz,
  dx,
}: {
  book: BookSpec;
  shelfY: number;
  dz: number;
  dx: number;
}) {
  const bookD = Math.min(dx * 0.65, book.d);
  const spineTex = useMemo(() => createBookSpineTexture(book.color), [book.color]);
  const pageTex = useMemo(() => createPixelDitherTexture('#f5f0e1', 1, 1), []);
  return (
    <group
      position={[0.08, shelfY + book.h / 2, book.offsetZ * dz]}
      rotation={[book.tiltZ || 0, 0, 0]}
    >
      {/* Colored book cover / spine */}
      <mesh castShadow>
        <boxGeometry args={[bookD, book.h, book.w]} />
        <meshStandardMaterial map={spineTex} roughness={0.9} />
      </mesh>
      {/* Cream inner paper pages visible on top & front edge */}
      <mesh position={[0.02, 0.015, 0]}>
        <boxGeometry args={[bookD - 0.04, book.h - 0.02, book.w * 0.74]} />
        <meshStandardMaterial map={pageTex} roughness={0.95} />
      </mesh>
    </group>
  );
}

function BeautyProductsShelfContent({
  shelfIdx,
  shelfY,
  dx,
  dz,
}: {
  shelfIdx: number;
  shelfY: number;
  dx: number;
  dz: number;
}) {
  if (shelfIdx === 4) {
    // Top compartment: moisturizer bottle with pump, cream tub, green cleanser tube
    return (
      <group position={[0.06, shelfY, 0]}>
        {/* Blue/white moisturizer pump bottle */}
        <mesh position={[0, 0.26, -dz * 0.24]} castShadow>
          <boxGeometry args={[0.24, 0.52, 0.22]} />
          <meshStandardMaterial color="#2563eb" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.56, -dz * 0.24]}>
          <boxGeometry args={[0.1, 0.1, 0.1]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>
        {/* White moisturizer jar */}
        <mesh position={[0.05, 0.13, dz * 0.04]} castShadow>
          <boxGeometry args={[0.24, 0.26, 0.24]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.35} />
        </mesh>
        <mesh position={[0.05, 0.28, dz * 0.04]}>
          <boxGeometry args={[0.22, 0.06, 0.22]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.4} />
        </mesh>
        {/* Green face wash tube */}
        <mesh position={[-0.02, 0.2, dz * 0.28]} castShadow>
          <boxGeometry args={[0.16, 0.4, 0.16]} />
          <meshStandardMaterial color="#84cc16" roughness={0.45} />
        </mesh>
      </group>
    );
  }

  if (shelfIdx === 3) {
    // Serum dropper bottle, tall lotion, cream skincare box
    return (
      <group position={[0.06, shelfY, 0]}>
        {/* Red/rose serum dropper bottle */}
        <mesh position={[0.04, 0.19, -dz * 0.24]} castShadow>
          <boxGeometry args={[0.16, 0.38, 0.16]} />
          <meshStandardMaterial color="#be123c" roughness={0.28} />
        </mesh>
        <mesh position={[0.04, 0.42, -dz * 0.24]}>
          <boxGeometry args={[0.08, 0.1, 0.08]} />
          <meshStandardMaterial color="#18181b" roughness={0.4} />
        </mesh>
        {/* Amber glass serum package/box */}
        <mesh position={[0, 0.2, dz * 0.02]} castShadow>
          <boxGeometry args={[0.22, 0.4, 0.22]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.65} />
        </mesh>
        <mesh position={[0.04, 0.22, dz * 0.26]} castShadow>
          <boxGeometry args={[0.18, 0.44, 0.18]} />
          <meshStandardMaterial color="#a3e635" roughness={0.4} />
        </mesh>
      </group>
    );
  }

  if (shelfIdx === 2) {
    // Pastel serum pack, matte white pouch, teal mist bottle
    return (
      <group position={[0.05, shelfY, 0]}>
        <mesh position={[0.02, 0.15, -dz * 0.18]} castShadow>
          <boxGeometry args={[dx * 0.45, 0.3, 0.38]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.7} />
        </mesh>
        <mesh position={[0.06, 0.22, dz * 0.2]} castShadow>
          <boxGeometry args={[0.18, 0.44, 0.18]} />
          <meshStandardMaterial color="#ec4899" roughness={0.35} />
        </mesh>
        <mesh position={[0.06, 0.46, dz * 0.2]}>
          <boxGeometry args={[0.1, 0.08, 0.1]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.3} />
        </mesh>
      </group>
    );
  }

  if (shelfIdx === 1) {
    // Lower organizer box & dark grooming bottle
    return (
      <group position={[0.05, shelfY, 0]}>
        <mesh position={[0, 0.16, -dz * 0.12]} castShadow>
          <boxGeometry args={[dx * 0.48, 0.32, 0.45]} />
          <meshStandardMaterial color="#27272a" roughness={0.65} />
        </mesh>
        <mesh position={[0.05, 0.24, dz * 0.24]} castShadow>
          <boxGeometry args={[0.2, 0.48, 0.2]} />
          <meshStandardMaterial color="#0d9488" roughness={0.35} />
        </mesh>
      </group>
    );
  }

  return null;
}

export function VoxelBookshelf({ object }: { object: RoomObject }) {
  const [dx, dy, dz] = object.dimensions;
  const shelfLevels = 5;
  const wallT = 0.08;
  const hasTelescope = Boolean(object.metadata?.hasTelescopeTop);
  const hasHelmet = Boolean(object.metadata?.hasHelmetTop);
  const shelfStyle = (object.metadata?.shelfStyle as string) || 'books';
  const helmetLogoTex = useMemo(
    () => (hasHelmet ? createHelmetLogoTexture() : null),
    [hasHelmet]
  );
  const shelfTex = useMemo(() => createDeskTopTexture(object.color, 2, 2), [object.color]);
  const backTex = useMemo(
    () => createDeskTopTexture(object.secondaryColor || '#d0cfc8', 2, 2),
    [object.secondaryColor]
  );
  const helmetTex = useMemo(() => createPixelDitherTexture('#0b0d10', 1, 1), []);
  const telescopeTex = useMemo(() => createPixelDitherTexture('#2563eb', 2, 1), []);

  return (
    <group>
      {/* Back panel (on -X side facing wall) */}
      <mesh position={[-dx / 2 + wallT / 2, dy / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[wallT, dy, dz]} />
        <meshStandardMaterial map={backTex} roughness={0.9} />
      </mesh>

      {/* Left & Right side uprights */}
      {[-dz / 2 + wallT / 2, dz / 2 - wallT / 2].map((sz, i) => (
        <mesh key={i} position={[0, dy / 2, sz]} castShadow receiveShadow>
          <boxGeometry args={[dx, dy, wallT]} />
          <meshStandardMaterial map={shelfTex} roughness={0.88} />
        </mesh>
      ))}

      {/* Horizontal shelves + style-specific contents */}
      {Array.from({ length: shelfLevels + 1 }).map((_, idx) => {
        const sy = (dy / shelfLevels) * idx + (idx === 0 ? 0.1 : -wallT / 2);
        const contentY = sy + wallT / 2;

        return (
          <group key={idx}>
            <mesh position={[0, sy, 0]} castShadow receiveShadow>
              <boxGeometry args={[dx, wallT, dz]} />
              <meshStandardMaterial map={shelfTex} roughness={0.88} />
            </mesh>

            {shelfStyle === 'beauty_products' && idx >= 1 && idx < shelfLevels && (
              <BeautyProductsShelfContent
                shelfIdx={idx}
                shelfY={contentY}
                dx={dx}
                dz={dz}
              />
            )}

            {shelfStyle === 'books' && idx === 4 && (
              <group>
                {UPPER_SHELF_BOOKS.map((book, bIdx) => (
                  <RealisticBook
                    key={bIdx}
                    book={book}
                    shelfY={contentY}
                    dz={dz}
                    dx={dx}
                  />
                ))}
              </group>
            )}

            {shelfStyle === 'books' && idx === 3 && (
              <group>
                {MID_SHELF_BOOKS.map((book, bIdx) => (
                  <RealisticBook
                    key={bIdx}
                    book={book}
                    shelfY={contentY}
                    dz={dz}
                    dx={dx}
                  />
                ))}
                {/* Flat horizontal stack of textbooks on right half */}
                <mesh position={[0.06, contentY + 0.08, dz * 0.24]} castShadow>
                  <boxGeometry args={[dx * 0.62, 0.16, dz * 0.36]} />
                  <meshStandardMaterial color="#1e3a8a" roughness={0.8} />
                </mesh>
                <mesh position={[0.06, contentY + 0.22, dz * 0.24]} castShadow>
                  <boxGeometry args={[dx * 0.56, 0.12, dz * 0.32]} />
                  <meshStandardMaterial color="#b91c1c" roughness={0.8} />
                </mesh>
              </group>
            )}

            {shelfStyle === 'books' && (idx === 1 || idx === 2) && (
              <group position={[0.05, contentY, 0]}>
                <mesh position={[0, 0.09, -dz * 0.2]} castShadow>
                  <boxGeometry args={[dx * 0.66, 0.18, dz * 0.42]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
                </mesh>
                <mesh position={[0, 0.24, -dz * 0.18]} castShadow>
                  <boxGeometry args={[dx * 0.58, 0.12, dz * 0.36]} />
                  <meshStandardMaterial color="#334155" roughness={0.85} />
                </mesh>
                <mesh position={[0, 0.1, dz * 0.22]} castShadow>
                  <boxGeometry args={[dx * 0.62, 0.2, dz * 0.34]} />
                  <meshStandardMaterial color="#0f766e" roughness={0.85} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {/* Blue optical telescope on top of the right bookshelf */}
      {hasTelescope && (
        <group position={[0, dy, -dz * 0.26]}>
          <mesh position={[0, 0.55, -0.2]} rotation={[0.24, 0, 0]} castShadow>
            <boxGeometry args={[0.07, 1.15, 0.07]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.55, 0.2]} rotation={[-0.24, 0, 0]} castShadow>
            <boxGeometry args={[0.07, 1.15, 0.07]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0.1, 1.15, 0]} rotation={[0, 0, -0.45]} castShadow>
            <boxGeometry args={[1.05, 0.22, 0.22]} />
            <meshStandardMaterial map={telescopeTex} roughness={0.7} />
          </mesh>
        </group>
      )}

      {/* Glossy black Steelbird full-face helmet beside the telescope */}
      {hasHelmet && (
        <group position={[0.04, dy, dz * 0.25]}>
          {/* Inner neck padding ring */}
          <mesh position={[0, 0.05, 0]} castShadow>
            <boxGeometry args={[0.64, 0.1, 0.58]} />
            <meshStandardMaterial color="#1f2329" roughness={0.9} />
          </mesh>
          {/* Main glossy black full-face shell */}
          <mesh position={[-0.02, 0.34, 0]} castShadow>
            <boxGeometry args={[0.74, 0.48, 0.66]} />
            <meshStandardMaterial map={helmetTex} roughness={0.45} />
          </mesh>
          {/* Sculpted chin guard protruding slightly forward (+X) */}
          <mesh position={[0.14, 0.18, 0]} castShadow>
            <boxGeometry args={[0.56, 0.2, 0.58]} />
            <meshStandardMaterial map={helmetTex} roughness={0.45} />
          </mesh>
          {/* Chin air intake mesh vent */}
          <mesh position={[0.425, 0.16, 0]}>
            <boxGeometry args={[0.03, 0.1, 0.2]} />
            <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.35} />
          </mesh>
          {/* Stepped glossy top crown */}
          <mesh position={[-0.03, 0.63, 0]} castShadow>
            <boxGeometry args={[0.58, 0.14, 0.54]} />
            <meshStandardMaterial color="#0c0e12" roughness={0.12} metalness={0.35} />
          </mesh>
          {/* Wrap-around dark-tinted glossy visor */}
          <mesh position={[0.17, 0.38, 0]}>
            <boxGeometry args={[0.44, 0.26, 0.69]} />
            <meshStandardMaterial
              color="#141a24"
              roughness={0.05}
              metalness={0.75}
              transparent
              opacity={0.92}
            />
          </mesh>
          {/* Visor bottom edge highlight */}
          <mesh position={[0.395, 0.255, 0]}>
            <boxGeometry args={[0.02, 0.02, 0.62]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.25} />
          </mesh>
          {/* Twin brow air vents flanking the forehead emblem */}
          {[-0.18, 0.18].map((vz, i) => (
            <mesh key={i} position={[0.33, 0.56, vz]}>
              <boxGeometry args={[0.06, 0.05, 0.11]} />
              <meshStandardMaterial color="#3b404b" roughness={0.45} />
            </mesh>
          ))}
          {/* Forehead Steelbird SB red/silver emblem */}
          {helmetLogoTex && (
            <mesh position={[0.355, 0.555, 0]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[0.18, 0.12]} />
              <meshBasicMaterial map={helmetLogoTex} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}
