import * as THREE from 'three';

export interface ProceduralMaterialSet {
  flagstone: THREE.MeshStandardMaterial;
  stoneBrick: THREE.MeshStandardMaterial;
  darkOak: THREE.MeshStandardMaterial;
  thatchRoof: THREE.MeshStandardMaterial;
  meadowGrass: THREE.MeshStandardMaterial;
  dirtPath: THREE.MeshStandardMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  polishedBrass: THREE.MeshStandardMaterial;
  crimsonCarpet: THREE.MeshStandardMaterial;
  toonGradient: THREE.DataTexture;
}

export type ChibiExpression = 'normal' | 'shocked' | 'angry' | 'happy';

export type ChibiCharacterPalette =
  | 'GHOST'
  | 'HUMAN'
  | 'WITCH'
  | 'FARMER'
  | 'IMP';

// 1. Crisp 4-band THREE.DataTexture gradient map for Wind Waker / Tunic cel-shading
let cachedToonGradient: THREE.DataTexture | null = null;
export function getToonGradientTexture(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  // 4 distinct cel-shading bands: deep shadow, mid-shadow, lit base, bright rim/highlight
  const data = new Uint8Array([
    68, 68, 68, 255,
    136, 136, 136, 255,
    208, 208, 208, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

export function createCelMaterial(
  color: number,
  options: {
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    map?: THREE.Texture;
    side?: THREE.Side;
  } = {}
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientTexture(),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    map: options.map ?? null,
    side: options.side ?? THREE.FrontSide,
  });
}

// Helper: addInkOutline(mesh, thickness = 1.045) adds a dark-charcoal inverted-hull outline
const sharedInkOutlineMaterial = new THREE.MeshBasicMaterial({
  color: 0x16111c,
  side: THREE.BackSide,
});

export function addInkOutline(mesh: THREE.Mesh, thickness: number = 1.045): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, sharedInkOutlineMaterial);
  outline.scale.setScalar(thickness);
  outline.name = 'ink_outline';
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

// 2. Painted 512x512 Chibi Face CanvasTextures (NO sphere eyeballs!)
const faceTextureCache = new Map<string, THREE.CanvasTexture>();

export function getChibiFaceTexture(
  palette: ChibiCharacterPalette,
  expression: ChibiExpression
): THREE.CanvasTexture {
  const key = `${palette}_${expression}`;
  if (faceTextureCache.has(key)) {
    return faceTextureCache.get(key)!;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<
    ChibiCharacterPalette,
    {
      skinBase: string;
      skinShadow: string;
      irisTop: string;
      irisBottom: string;
      pupil: string;
      blush: string;
      brow: string;
      eyeGlow?: string;
    }
  > = {
    GHOST: {
      skinBase: '#dffaff',
      skinShadow: '#b5ecf7',
      irisTop: '#0d4f8b',
      irisBottom: '#4ce6ff',
      pupil: '#061a2e',
      blush: 'rgba(84, 224, 255, 0.45)',
      brow: '#133b5c',
      eyeGlow: 'rgba(107, 238, 255, 0.55)',
    },
    HUMAN: {
      skinBase: '#ffe0c2',
      skinShadow: '#f2bfa0',
      irisTop: '#1b4978',
      irisBottom: '#59a5f5',
      pupil: '#0d1b2a',
      blush: 'rgba(255, 118, 128, 0.45)',
      brow: '#4a2b13',
    },
    WITCH: {
      skinBase: '#d8c6e6',
      skinShadow: '#bca3d1',
      irisTop: '#6b1199',
      irisBottom: '#f06bff',
      pupil: '#220336',
      blush: 'rgba(190, 90, 240, 0.38)',
      brow: '#230b36',
      eyeGlow: 'rgba(225, 95, 255, 0.65)',
    },
    FARMER: {
      skinBase: '#f7cfa4',
      skinShadow: '#e0af7e',
      irisTop: '#4a2c11',
      irisBottom: '#9e6b3b',
      pupil: '#1c1006',
      blush: 'rgba(245, 115, 100, 0.48)',
      brow: '#4a3219',
    },
    IMP: {
      skinBase: '#3d734f',
      skinShadow: '#2b5439',
      irisTop: '#b85d00',
      irisBottom: '#ffe135',
      pupil: '#241000',
      blush: 'rgba(130, 235, 145, 0.35)',
      brow: '#183020',
      eyeGlow: 'rgba(255, 210, 40, 0.55)',
    },
  };

  const p = palettes[palette];

  // Base head skin gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, p.skinBase);
  bgGrad.addColorStop(0.75, p.skinBase);
  bgGrad.addColorStop(1, p.skinShadow);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Sphere UV mapping shifts the front face centered at u = 0.5 (x = 256), v = 0.5 (y = 256)
  // Left and Right eyes placed around x = 212 and x = 300
  const eyeCenters = [
    { x: 208, side: -1 },
    { x: 304, side: 1 },
  ];
  const eyeY = 258;

  // Rosy cheek blush ovals + diagonal anime blush marks
  eyeCenters.forEach(({ x, side }) => {
    const bx = x + side * 24;
    const by = eyeY + 42;
    const blushGrad = ctx.createRadialGradient(bx, by, 2, bx, by, 24);
    blushGrad.addColorStop(0, p.blush);
    blushGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = blushGrad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 24, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute anime blush hash lines
    ctx.strokeStyle = p.blush;
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(bx + i * 7 - 3, by + 4);
      ctx.lineTo(bx + i * 7 + 3, by - 5);
      ctx.stroke();
    }
  });

  // Draw eyes according to expression
  eyeCenters.forEach(({ x, side }) => {
    ctx.save();
    ctx.translate(x, eyeY);

    if (expression === 'happy') {
      // Joyful closed upward arc eyes (^ ^)
      ctx.strokeStyle = '#181122';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 10, 22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Outer eyelash flick
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(side * 19, -2);
      ctx.lineTo(side * 28, -9);
      ctx.stroke();
    } else {
      const eyeW = expression === 'shocked' ? 25 : 23;
      const eyeH = expression === 'shocked' ? 32 : 28;

      // Optional magical outer eye aura
      if (p.eyeGlow) {
        const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, eyeH * 1.35);
        glow.addColorStop(0, p.eyeGlow);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, eyeH * 1.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp white sclera base
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, 0, eyeW, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Multi-tone shaded iris
      const irisW = expression === 'shocked' ? 17 : 18.5;
      const irisH = expression === 'shocked' ? 21 : 24;
      const irisGrad = ctx.createLinearGradient(0, -irisH, 0, irisH);
      irisGrad.addColorStop(0, p.irisTop);
      irisGrad.addColorStop(0.55, p.irisTop);
      irisGrad.addColorStop(1, p.irisBottom);
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(0, 2, irisW, irisH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lower crescent glow inside iris
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 4, irisW * 0.68, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.globalAlpha = 1.0;

      // Deep pupil
      const pupilR = expression === 'shocked' ? 7.5 : 10;
      ctx.fillStyle = p.pupil;
      ctx.beginPath();
      ctx.ellipse(0, 2, pupilR, pupilR * 1.18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Primary bright white specular highlight + secondary sparkle dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-side * 6.5, -9, 6.2, 7.5, -0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(side * 6.5, 9, 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Thick dark anime upper lash arch & winged tips
      ctx.strokeStyle = '#140e1c';
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 3, eyeW + 1, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      // Curved eyelash flick
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(side * (eyeW - 2), -10);
      ctx.lineTo(side * (eyeW + 9), -18);
      ctx.stroke();
    }

    // Expressive Eyebrows
    ctx.strokeStyle = p.brow;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expression === 'angry') {
      ctx.moveTo(-side * 18, -28);
      ctx.lineTo(side * 22, -45);
    } else if (expression === 'shocked') {
      ctx.arc(0, -34, 20, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.moveTo(-side * 16, -37);
      ctx.quadraticCurveTo(0, -44, side * 18, -36);
    }
    ctx.stroke();

    ctx.restore();
  });

  // Tiny chibi nose shadow dot
  ctx.fillStyle = p.skinShadow;
  ctx.beginPath();
  ctx.arc(256, 286, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Expressive Mouth
  ctx.save();
  ctx.translate(256, 315);
  ctx.strokeStyle = '#241326';
  ctx.fillStyle = '#5e1728';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';

  if (expression === 'shocked') {
    // Open 'O' gasp mouth
    ctx.beginPath();
    ctx.ellipse(0, 3, 10, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'angry') {
    if (palette === 'WITCH' || palette === 'IMP') {
      // Wicked fanged smirk
      ctx.beginPath();
      ctx.arc(0, -4, 18, 0.15, Math.PI - 0.15);
      ctx.fill();
      ctx.stroke();
      // Little white fang
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(6, 2);
      ctx.lineTo(12, 2);
      ctx.lineTo(9, 10);
      ctx.closePath();
      ctx.fill();
    } else {
      // Determined grit scowl
      ctx.beginPath();
      ctx.moveTo(-14, 6);
      ctx.quadraticCurveTo(0, -4, 14, 6);
      ctx.stroke();
    }
  } else if (expression === 'happy') {
    // Big cheerful chibi smile
    ctx.beginPath();
    ctx.arc(0, -3, 15, 0.1, Math.PI - 0.1);
    ctx.fill();
    ctx.stroke();
  } else {
    // Cute cat-like ":3" or gentle chibi smile
    ctx.beginPath();
    ctx.arc(-6, 0, 6, 0.1, Math.PI - 0.1);
    ctx.arc(6, 0, 6, 0.1, Math.PI - 0.1);
    ctx.stroke();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  faceTextureCache.set(key, texture);
  return texture;
}

// 3. Soft Circular Radial-Gradient Particle Sprite Texture
let cachedGlowTexture: THREE.CanvasTexture | null = null;
export function getRadialGlowTexture(): THREE.CanvasTexture {
  if (cachedGlowTexture) return cachedGlowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(255, 240, 200, 0.65)');
  grad.addColorStop(0.7, 'rgba(255, 190, 95, 0.22)');
  grad.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  cachedGlowTexture = new THREE.CanvasTexture(canvas);
  cachedGlowTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedGlowTexture;
}

// Soft Portal Vortex Swirl Texture
let cachedVortexTexture: THREE.CanvasTexture | null = null;
export function getPortalVortexTexture(): THREE.CanvasTexture {
  if (cachedVortexTexture) return cachedVortexTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.15)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Spiral runic arcs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 5;
  for (let arm = 0; arm < 4; arm++) {
    ctx.beginPath();
    for (let t = 0; t < 38; t++) {
      const r = 10 + t * 2.7;
      const angle = (arm * Math.PI) / 2 + t * 0.16;
      const x = 128 + Math.cos(angle) * r;
      const y = 128 + Math.sin(angle) * r;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  cachedVortexTexture = new THREE.CanvasTexture(canvas);
  cachedVortexTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedVortexTexture;
}

function makeCanvasPair(size: number = 256): {
  colorCanvas: HTMLCanvasElement;
  colorCtx: CanvasRenderingContext2D;
  bumpCanvas: HTMLCanvasElement;
  bumpCtx: CanvasRenderingContext2D;
  roughCanvas: HTMLCanvasElement;
  roughCtx: CanvasRenderingContext2D;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;

  return { colorCanvas, colorCtx, bumpCanvas, bumpCtx, roughCanvas, roughCtx };
}

function finalizePBRMaterial(
  pair: ReturnType<typeof makeCanvasPair>,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  options: {
    roughness?: number;
    metalness?: number;
    bumpScale?: number;
  } = {}
): THREE.MeshStandardMaterial {
  const colorMap = new THREE.CanvasTexture(pair.colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(repeatX, repeatY);
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(pair.bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(pair.roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAnisotropy;

  return new THREE.MeshStandardMaterial({
    map: colorMap,
    bumpMap,
    bumpScale: options.bumpScale ?? 0.08,
    roughnessMap,
    roughness: options.roughness ?? 0.85,
    metalness: options.metalness ?? 0.05,
  });
}

function buildFlagstoneMaterial(maxAnisotropy: number, repeatX = 8, repeatY = 8): THREE.MeshStandardMaterial {
  const pair = makeCanvasPair(256);
  const { colorCtx, bumpCtx, roughCtx } = pair;

  colorCtx.fillStyle = '#1e1d26';
  colorCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#181818';
  bumpCtx.fillRect(0, 0, 256, 256);
  roughCtx.fillStyle = '#e0e0e0';
  roughCtx.fillRect(0, 0, 256, 256);

  const tiles = [
    { x: 5, y: 5, w: 118, h: 118, shade: '#434153' },
    { x: 133, y: 5, w: 118, h: 118, shade: '#393747' },
    { x: 5, y: 133, w: 118, h: 118, shade: '#3c3a4b' },
    { x: 133, y: 133, w: 118, h: 118, shade: '#494759' },
  ];

  tiles.forEach((t) => {
    colorCtx.fillStyle = t.shade;
    colorCtx.fillRect(t.x, t.y, t.w, t.h);

    // Stylized hand-painted inner bevel edge highlight
    colorCtx.strokeStyle = 'rgba(255,255,255,0.08)';
    colorCtx.lineWidth = 3;
    colorCtx.strokeRect(t.x + 2, t.y + 2, t.w - 4, t.h - 4);

    bumpCtx.fillStyle = '#c8c8c8';
    bumpCtx.fillRect(t.x + 2, t.y + 2, t.w - 4, t.h - 4);

    roughCtx.fillStyle = '#787878';
    roughCtx.fillRect(t.x + 2, t.y + 2, t.w - 4, t.h - 4);

    for (let i = 0; i < 65; i++) {
      const sx = t.x + Math.random() * t.w;
      const sy = t.y + Math.random() * t.h;
      const r = 1.5 + Math.random() * 3;
      colorCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
      colorCtx.fillRect(sx, sy, r, r);

      bumpCtx.fillStyle = Math.random() > 0.5 ? '#e2e2e2' : '#969696';
      bumpCtx.fillRect(sx, sy, r, r);
    }
  });

  return finalizePBRMaterial(pair, repeatX, repeatY, maxAnisotropy, {
    roughness: 0.72,
    metalness: 0.1,
    bumpScale: 0.12,
  });
}

function buildStoneBrickMaterial(maxAnisotropy: number, repeatX = 6, repeatY = 3): THREE.MeshStandardMaterial {
  const pair = makeCanvasPair(256);
  const { colorCtx, bumpCtx, roughCtx } = pair;

  colorCtx.fillStyle = '#1b1922';
  colorCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#202020';
  bumpCtx.fillRect(0, 0, 256, 256);
  roughCtx.fillStyle = '#dddddd';
  roughCtx.fillRect(0, 0, 256, 256);

  const rows = 4;
  const rowH = 256 / rows;
  const cols = 2;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW / 2);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 3;
      const by = r * rowH + 3;
      const bw = colW - 6;
      const bh = rowH - 6;

      const v = 58 + ((r * 13 + c * 29) % 18);
      colorCtx.fillStyle = `rgb(${v}, ${v - 2}, ${v + 12})`;
      colorCtx.fillRect(bx, by, bw, bh);

      colorCtx.strokeStyle = 'rgba(255,255,255,0.07)';
      colorCtx.lineWidth = 2;
      colorCtx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

      bumpCtx.fillStyle = '#d0d0d0';
      bumpCtx.fillRect(bx, by, bw, bh);

      roughCtx.fillStyle = '#929292';
      roughCtx.fillRect(bx, by, bw, bh);
    }
  }

  return finalizePBRMaterial(pair, repeatX, repeatY, maxAnisotropy, {
    roughness: 0.82,
    metalness: 0.06,
    bumpScale: 0.14,
  });
}

function buildDarkOakMaterial(maxAnisotropy: number, repeatX = 2, repeatY = 2): THREE.MeshStandardMaterial {
  const pair = makeCanvasPair(256);
  const { colorCtx, bumpCtx, roughCtx } = pair;

  colorCtx.fillStyle = '#3b2313';
  colorCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);
  roughCtx.fillStyle = '#888888';
  roughCtx.fillRect(0, 0, 256, 256);

  for (let p = 0; p < 4; p++) {
    const px = p * 64;
    colorCtx.fillStyle = p % 2 === 0 ? '#4c2e19' : '#3d2413';
    colorCtx.fillRect(px + 2, 0, 60, 256);

    for (let g = 0; g < 35; g++) {
      const gx = px + 4 + Math.random() * 56;
      colorCtx.fillStyle = Math.random() > 0.5 ? 'rgba(25, 12, 4, 0.32)' : 'rgba(130, 85, 45, 0.22)';
      colorCtx.fillRect(gx, 0, 2, 256);
      bumpCtx.fillStyle = Math.random() > 0.5 ? '#a5a5a5' : '#666666';
      bumpCtx.fillRect(gx, 0, 2, 256);
    }
  }

  return finalizePBRMaterial(pair, repeatX, repeatY, maxAnisotropy, {
    roughness: 0.68,
    metalness: 0.06,
    bumpScale: 0.09,
  });
}

function buildThatchRoofMaterial(maxAnisotropy: number): THREE.MeshStandardMaterial {
  const pair = makeCanvasPair(256);
  const { colorCtx, bumpCtx, roughCtx } = pair;

  colorCtx.fillStyle = '#a68138';
  colorCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#707070';
  bumpCtx.fillRect(0, 0, 256, 256);
  roughCtx.fillStyle = '#c8c8c8';
  roughCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 14 + Math.random() * 22;
    colorCtx.strokeStyle = Math.random() > 0.45 ? '#cfa751' : '#7a5b23';
    colorCtx.lineWidth = 2.5;
    colorCtx.beginPath();
    colorCtx.moveTo(x, y);
    colorCtx.lineTo(x + (Math.random() - 0.5) * 4, y + len);
    colorCtx.stroke();

    bumpCtx.strokeStyle = Math.random() > 0.5 ? '#d8d8d8' : '#404040';
    bumpCtx.lineWidth = 2;
    bumpCtx.beginPath();
    bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x, y + len);
    bumpCtx.stroke();
  }

  return finalizePBRMaterial(pair, 3, 3, maxAnisotropy, {
    roughness: 0.88,
    metalness: 0.0,
    bumpScale: 0.14,
  });
}

function buildMeadowGrassMaterial(maxAnisotropy: number, repeatX = 10, repeatY = 10): THREE.MeshStandardMaterial {
  const pair = makeCanvasPair(256);
  const { colorCtx, bumpCtx, roughCtx } = pair;

  colorCtx.fillStyle = '#3f6e2e';
  colorCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#787878';
  bumpCtx.fillRect(0, 0, 256, 256);
  roughCtx.fillStyle = '#b8b8b8';
  roughCtx.fillRect(0, 0, 256, 256);

  const greens = ['#52873b', '#355c26', '#639945', '#487833'];
  for (let i = 0; i < 500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    colorCtx.fillStyle = greens[i % greens.length];
    colorCtx.fillRect(x, y, 3.5, 8);

    bumpCtx.fillStyle = i % 2 === 0 ? '#b0b0b0' : '#585858';
    bumpCtx.fillRect(x, y, 2, 6);
  }

  return finalizePBRMaterial(pair, repeatX, repeatY, maxAnisotropy, {
    roughness: 0.85,
    metalness: 0.02,
    bumpScale: 0.08,
  });
}

function buildDirtPathMaterial(maxAnisotropy: number): THREE.MeshStandardMaterial {
  const pair = makeCanvasPair(256);
  const { colorCtx, bumpCtx, roughCtx } = pair;

  colorCtx.fillStyle = '#634a30';
  colorCtx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);
  roughCtx.fillStyle = '#c4c4c4';
  roughCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 380; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 2 + Math.random() * 4;
    colorCtx.fillStyle = i % 2 === 0 ? '#785a3b' : '#4f3a24';
    colorCtx.fillRect(x, y, s, s);
    bumpCtx.fillStyle = i % 2 === 0 ? '#b2b2b2' : '#565656';
    bumpCtx.fillRect(x, y, s, s);
  }

  return finalizePBRMaterial(pair, 6, 6, maxAnisotropy, {
    roughness: 0.9,
    metalness: 0.02,
    bumpScale: 0.09,
  });
}

let cachedMaterials: ProceduralMaterialSet | null = null;

export function getProceduralMaterials(renderer: THREE.WebGLRenderer): ProceduralMaterialSet {
  if (cachedMaterials) return cachedMaterials;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  cachedMaterials = {
    flagstone: buildFlagstoneMaterial(maxAniso, 8, 8),
    stoneBrick: buildStoneBrickMaterial(maxAniso, 6, 3),
    darkOak: buildDarkOakMaterial(maxAniso, 2, 2),
    thatchRoof: buildThatchRoofMaterial(maxAniso),
    meadowGrass: buildMeadowGrassMaterial(maxAniso, 10, 10),
    dirtPath: buildDirtPathMaterial(maxAniso),
    wroughtIron: new THREE.MeshStandardMaterial({
      color: 0x2c2b36,
      roughness: 0.34,
      metalness: 0.88,
    }),
    polishedBrass: new THREE.MeshStandardMaterial({
      color: 0xe8b248,
      roughness: 0.22,
      metalness: 0.94,
    }),
    crimsonCarpet: new THREE.MeshStandardMaterial({
      color: 0x7a1a28,
      roughness: 0.84,
      metalness: 0.06,
    }),
    toonGradient: getToonGradientTexture(),
  };

  return cachedMaterials;
}
