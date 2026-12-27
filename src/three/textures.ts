import * as THREE from 'three';

export interface ProceduralTexturePack {
  travertineMap: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  travertineRough: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  walnutMap: THREE.CanvasTexture;
  walnutBump: THREE.CanvasTexture;
  walnutRough: THREE.CanvasTexture;
  linenMap: THREE.CanvasTexture;
  linenBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  poolTileMap: THREE.CanvasTexture;
  poolTileRough: THREE.CanvasTexture;
  brassMap: THREE.CanvasTexture;
  brassRough: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  palmFrondAlpha: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG so textures look crisp and identical across renders */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function buildTravertine(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cBump, b] = makeCanvas(size, size);
  const [cRough, r] = makeCanvas(size, size);
  const rand = mulberry32(101);

  m.fillStyle = '#cfc2ae';
  m.fillRect(0, 0, size, size);
  b.fillStyle = '#888888';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#b4b4b4';
  r.fillRect(0, 0, size, size);

  // Subtle horizontal sedimentary veining
  for (let i = 0; i < 160; i++) {
    const y = rand() * size;
    const h = 1 + rand() * (size * 0.025);
    const shade = Math.floor(185 + (rand() - 0.5) * 42);
    const warm = Math.floor(shade - 10);
    const cool = Math.floor(shade - 26);
    m.fillStyle = `rgba(${shade},${warm},${cool},${0.16 + rand() * 0.2})`;
    m.fillRect(0, y, size, h);

    const bv = Math.floor(110 + (rand() - 0.5) * 45);
    b.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    b.fillRect(0, y, size, h);
  }

  // Travertine pores
  for (let i = 0; i < size * 2.2; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * (size * 0.045);
    const h = 0.8 + rand() * 2.2;
    m.fillStyle = `rgba(148,131,109,${0.12 + rand() * 0.16})`;
    m.fillRect(x, y, w, h);
    b.fillStyle = 'rgba(65,65,65,0.4)';
    b.fillRect(x, y, w, h);
    r.fillStyle = 'rgba(218,218,218,0.45)';
    r.fillRect(x, y, w, h);
  }

  // Large honed architectural ashlar joints
  const rows = 4;
  const rowH = size / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    // Slight per-slab color warmth variance
    const cols = 2;
    const colW = size / cols;
    const offset = row % 2 === 0 ? 0 : colW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const v = (rand() - 0.5) * 14;
      m.fillStyle = `rgba(${205 + v},${192 + v},${172 + v},0.16)`;
      m.fillRect(x, y, colW, rowH);

      // Vertical joint
      m.fillStyle = 'rgba(130,115,96,0.52)';
      m.fillRect(x - 1, y, 2, rowH);
      b.fillStyle = 'rgba(40,40,40,0.85)';
      b.fillRect(x - 1, y, 2, rowH);
      r.fillStyle = 'rgba(235,235,235,0.85)';
      r.fillRect(x - 1, y, 2, rowH);
    }
    // Horizontal joint
    m.fillStyle = 'rgba(130,115,96,0.52)';
    m.fillRect(0, y - 1, size, 2);
    b.fillStyle = 'rgba(40,40,40,0.85)';
    b.fillRect(0, y - 1, size, 2);
    r.fillStyle = 'rgba(235,235,235,0.85)';
    r.fillRect(0, y - 1, size, 2);
  }

  return {
    travertineMap: configureTexture(cMap, true, anisotropy, 2, 2),
    travertineBump: configureTexture(cBump, false, anisotropy, 2, 2),
    travertineRough: configureTexture(cRough, false, anisotropy, 2, 2),
  };
}

function buildPlaster(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cBump, b] = makeCanvas(size, size);
  const rand = mulberry32(202);

  m.fillStyle = '#efe9dc';
  m.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);

  // Soft limewash trowel clouds
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = size * (0.08 + rand() * 0.16);
    const grad = m.createRadialGradient(x, y, 0, x, y, rad);
    const lighter = rand() > 0.48;
    grad.addColorStop(0, lighter ? 'rgba(248,244,236,0.16)' : 'rgba(216,206,188,0.14)');
    grad.addColorStop(1, 'rgba(239,233,220,0)');
    m.fillStyle = grad;
    m.beginPath();
    m.arc(x, y, rad, 0, Math.PI * 2);
    m.fill();

    const bg = b.createRadialGradient(x, y, 0, x, y, rad * 0.7);
    bg.addColorStop(0, lighter ? 'rgba(155,155,155,0.18)' : 'rgba(105,105,105,0.18)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = bg;
    b.beginPath();
    b.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    b.fill();
  }

  // Fine mineral grain
  for (let i = 0; i < size * 4; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const alpha = 0.04 + rand() * 0.06;
    m.fillStyle = rand() > 0.5 ? `rgba(255,252,246,${alpha})` : `rgba(175,163,144,${alpha})`;
    m.fillRect(x, y, 1.5, 1.5);
  }

  return {
    plasterMap: configureTexture(cMap, true, anisotropy, 2, 2),
    plasterBump: configureTexture(cBump, false, anisotropy, 2, 2),
  };
}

function buildWalnut(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cBump, b] = makeCanvas(size, size);
  const [cRough, r] = makeCanvas(size, size);
  const rand = mulberry32(303);

  m.fillStyle = '#473024';
  m.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#9c9c9c';
  r.fillRect(0, 0, size, size);

  const planks = 6;
  const plankH = size / planks;

  for (let p = 0; p < planks; p++) {
    const py = p * plankH;
    const tint = (rand() - 0.5) * 20;
    m.fillStyle = `rgb(${Math.round(72 + tint)},${Math.round(48 + tint * 0.7)},${Math.round(36 + tint * 0.5)})`;
    m.fillRect(0, py, size, plankH);

    // Rich directional wood grain fibers
    for (let g = 0; g < 65; g++) {
      const gy = py + rand() * plankH;
      const thick = 0.7 + rand() * 2.2;
      const dark = rand() > 0.42;
      m.strokeStyle = dark ? `rgba(38,24,18,${0.18 + rand() * 0.28})` : `rgba(116,81,56,${0.14 + rand() * 0.22})`;
      m.lineWidth = thick;
      m.beginPath();
      m.moveTo(0, gy);
      const waveAmp = 2 + rand() * 5;
      const waveFreq = 0.012 + rand() * 0.016;
      const phase = rand() * Math.PI * 2;
      for (let x = 0; x <= size; x += 24) {
        m.lineTo(x, gy + Math.sin(x * waveFreq + phase) * waveAmp);
      }
      m.stroke();

      b.strokeStyle = dark ? 'rgba(92,92,92,0.22)' : 'rgba(155,155,155,0.2)';
      b.lineWidth = thick;
      b.stroke();

      r.strokeStyle = dark ? 'rgba(182,182,182,0.22)' : 'rgba(130,130,130,0.2)';
      r.lineWidth = thick;
      r.stroke();
    }

    // Plank shadow groove
    m.fillStyle = 'rgba(20,12,9,0.72)';
    m.fillRect(0, py, size, 2);
    b.fillStyle = 'rgba(30,30,30,0.9)';
    b.fillRect(0, py, size, 2);
    r.fillStyle = 'rgba(235,235,235,0.9)';
    r.fillRect(0, py, size, 2);
  }

  return {
    walnutMap: configureTexture(cMap, true, anisotropy, 2, 2),
    walnutBump: configureTexture(cBump, false, anisotropy, 2, 2),
    walnutRough: configureTexture(cRough, false, anisotropy, 2, 2),
  };
}

function buildLinen(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cBump, b] = makeCanvas(size, size);
  const rand = mulberry32(404);

  m.fillStyle = '#f1ebe0';
  m.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);

  const step = Math.max(3, Math.floor(size / 96));
  for (let y = 0; y < size; y += step) {
    const shade = 228 + Math.floor((rand() - 0.5) * 20);
    m.fillStyle = `rgba(${shade},${shade - 6},${shade - 16},0.48)`;
    m.fillRect(0, y, size, step * 0.55);
    b.fillStyle = 'rgba(155,155,155,0.35)';
    b.fillRect(0, y, size, step * 0.55);
  }
  for (let x = 0; x < size; x += step) {
    const shade = 232 + Math.floor((rand() - 0.5) * 18);
    m.fillStyle = `rgba(${shade},${shade - 5},${shade - 14},0.42)`;
    m.fillRect(x, 0, step * 0.55, size);
    b.fillStyle = 'rgba(105,105,105,0.32)';
    b.fillRect(x, 0, step * 0.55, size);
  }

  return {
    linenMap: configureTexture(cMap, true, anisotropy, 3, 3),
    linenBump: configureTexture(cBump, false, anisotropy, 3, 3),
  };
}

function buildConcrete(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cBump, b] = makeCanvas(size, size);
  const rand = mulberry32(505);

  m.fillStyle = '#b9afa0';
  m.fillRect(0, 0, size, size);
  b.fillStyle = '#828282';
  b.fillRect(0, 0, size, size);

  // Subtle board-formed horizontal seams
  const boards = 8;
  const bh = size / boards;
  for (let i = 0; i < boards; i++) {
    const v = (rand() - 0.5) * 12;
    m.fillStyle = `rgba(${182 + v},${173 + v},${158 + v},0.28)`;
    m.fillRect(0, i * bh, size, bh);
    m.fillStyle = 'rgba(125,116,104,0.35)';
    m.fillRect(0, i * bh, size, 1.5);
    b.fillStyle = 'rgba(55,55,55,0.6)';
    b.fillRect(0, i * bh, size, 1.5);
  }

  // Soft mineral mottling
  for (let i = 0; i < size * 2; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 2 + rand() * 8;
    m.fillStyle = rand() > 0.5 ? 'rgba(218,210,196,0.08)' : 'rgba(118,110,98,0.08)';
    m.beginPath();
    m.arc(x, y, rad, 0, Math.PI * 2);
    m.fill();
  }

  // Form-tie recesses
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const tx = (c + 0.5) * (size / 4);
      const ty = (r + 0.5) * (size / 2);
      m.fillStyle = 'rgba(98,90,80,0.45)';
      m.beginPath();
      m.arc(tx, ty, size * 0.012, 0, Math.PI * 2);
      m.fill();
      b.fillStyle = 'rgba(40,40,40,0.8)';
      b.beginPath();
      b.arc(tx, ty, size * 0.012, 0, Math.PI * 2);
      b.fill();
    }
  }

  return {
    concreteMap: configureTexture(cMap, true, anisotropy, 2, 2),
    concreteBump: configureTexture(cBump, false, anisotropy, 2, 2),
  };
}

function buildPoolTile(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cRough, r] = makeCanvas(size, size);
  const rand = mulberry32(606);

  m.fillStyle = '#0f3c37';
  m.fillRect(0, 0, size, size);
  r.fillStyle = '#383838';
  r.fillRect(0, 0, size, size);

  const cells = 12;
  const cw = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const rr = Math.floor(14 + rand() * 14);
      const gg = Math.floor(62 + rand() * 32);
      const bb = Math.floor(58 + rand() * 28);
      m.fillStyle = `rgb(${rr},${gg},${bb})`;
      m.fillRect(x * cw + 1, y * cw + 1, cw - 2, cw - 2);
      const rv = Math.floor(35 + rand() * 45);
      r.fillStyle = `rgb(${rv},${rv},${rv})`;
      r.fillRect(x * cw + 1, y * cw + 1, cw - 2, cw - 2);
    }
  }

  return {
    poolTileMap: configureTexture(cMap, true, anisotropy, 6, 3),
    poolTileRough: configureTexture(cRough, false, anisotropy, 6, 3),
  };
}

function buildBrass(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cRough, r] = makeCanvas(size, size);
  const rand = mulberry32(707);

  m.fillStyle = '#c5a15b';
  m.fillRect(0, 0, size, size);
  r.fillStyle = '#525252';
  r.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = (rand() - 0.5) * 18;
    m.fillStyle = `rgba(${197 + shade},${161 + shade},${91 + shade},0.3)`;
    m.fillRect(0, y, size, 1);
    const rv = Math.floor(62 + rand() * 44);
    r.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
    r.fillRect(0, y, size, 1);
  }

  return {
    brassMap: configureTexture(cMap, true, anisotropy, 1, 1),
    brassRough: configureTexture(cRough, false, anisotropy, 1, 1),
  };
}

function buildTerrain(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size);
  const [cBump, b] = makeCanvas(size, size);
  const rand = mulberry32(808);

  // Tropical warm olive-moss ground blending toward sunlit earth
  m.fillStyle = '#485d41';
  m.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = size * (0.04 + rand() * 0.12);
    const tone = rand();
    const grad = m.createRadialGradient(x, y, 0, x, y, rad);
    if (tone > 0.6) {
      grad.addColorStop(0, 'rgba(92,116,74,0.28)');
    } else if (tone > 0.3) {
      grad.addColorStop(0, 'rgba(58,76,52,0.26)');
    } else {
      grad.addColorStop(0, 'rgba(130,118,92,0.18)');
    }
    grad.addColorStop(1, 'rgba(72,93,65,0)');
    m.fillStyle = grad;
    m.beginPath();
    m.arc(x, y, rad, 0, Math.PI * 2);
    m.fill();
  }

  for (let i = 0; i < size * 3; i++) {
    const x = rand() * size;
    const y = rand() * size;
    m.fillStyle = rand() > 0.5 ? 'rgba(116,138,88,0.2)' : 'rgba(42,58,38,0.2)';
    m.fillRect(x, y, 2, 4);
    b.fillStyle = rand() > 0.5 ? 'rgba(155,155,155,0.28)' : 'rgba(92,92,92,0.28)';
    b.fillRect(x, y, 2, 4);
  }

  return {
    terrainMap: configureTexture(cMap, true, anisotropy, 12, 12),
    terrainBump: configureTexture(cBump, false, anisotropy, 12, 12),
  };
}

function buildPalmFrond(size: number, anisotropy: number) {
  const [cMap, m] = makeCanvas(size, size * 2);
  const [cAlpha, a] = makeCanvas(size, size * 2);
  const w = size;
  const h = size * 2;
  const rand = mulberry32(909);

  m.clearRect(0, 0, w, h);
  a.fillStyle = '#000000';
  a.fillRect(0, 0, w, h);

  // Central rachis stem
  m.strokeStyle = '#3f5c35';
  m.lineWidth = Math.max(5, w * 0.045);
  m.beginPath();
  m.moveTo(w * 0.5, h * 0.99);
  m.lineTo(w * 0.5, h * 0.02);
  m.stroke();

  a.strokeStyle = '#ffffff';
  a.lineWidth = Math.max(5, w * 0.045);
  a.beginPath();
  a.moveTo(w * 0.5, h * 0.99);
  a.lineTo(w * 0.5, h * 0.02);
  a.stroke();

  // Lush overlapping feathered leaflets on both sides
  const pairs = 30;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = h * (0.94 - t * 0.9);
    const envelope = Math.sin(Math.pow(Math.max(0.001, t), 0.62) * Math.PI);
    const leafLen = w * (0.24 + 0.36 * envelope);
    const angle = 0.22 + t * 0.48;
    const leafWidth = Math.max(8, w * (0.095 - t * 0.028));

    for (const side of [-1, 1]) {
      const tipX = w * 0.5 + side * Math.sin(angle + 0.72) * leafLen;
      const tipY = y - Math.cos(angle + 0.62) * leafLen * (0.55 + t * 0.52);
      const ctrlX = w * 0.5 + side * leafLen * 0.58;
      const ctrlY = y - leafLen * 0.08 - rand() * 3;

      const g = Math.floor(108 + (1 - t) * 28 + (rand() - 0.5) * 18);
      const r = Math.floor(68 + (1 - t) * 22 + (rand() - 0.5) * 12);
      const b = Math.floor(50 + (rand() - 0.5) * 10);

      const drawLeaf = (ctx: CanvasRenderingContext2D, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y + leafWidth * 0.58);
        ctx.quadraticCurveTo(ctrlX, ctrlY + leafWidth * 0.48, tipX, tipY);
        ctx.quadraticCurveTo(ctrlX, ctrlY - leafWidth * 0.58, w * 0.5, y - leafWidth * 0.52);
        ctx.closePath();
        ctx.fill();
      };

      drawLeaf(m, `rgb(${r},${g},${b})`);
      drawLeaf(a, '#ffffff');
    }
  }

  const palmFrondMap = configureTexture(
    cMap,
    true,
    anisotropy,
    1,
    1,
    THREE.ClampToEdgeWrapping,
  );
  const palmFrondAlpha = configureTexture(
    cAlpha,
    false,
    anisotropy,
    1,
    1,
    THREE.ClampToEdgeWrapping,
  );

  return { palmFrondMap, palmFrondAlpha };
}

function buildContactShadow(size: number, anisotropy: number) {
  const [c, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.05,
    size * 0.5,
    size * 0.5,
    size * 0.49,
  );
  grad.addColorStop(0, 'rgba(14, 24, 20, 0.58)');
  grad.addColorStop(0.5, 'rgba(14, 24, 20, 0.24)');
  grad.addColorStop(1, 'rgba(14, 24, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return configureTexture(c, true, anisotropy, 1, 1, THREE.ClampToEdgeWrapping);
}

/**
 * Generates all procedural PBR maps asynchronously in slices so the loading screen
 * accurately displays real completed asset progress from 0% to 100%.
 */
export async function generateProceduralTextures(
  isMobile: boolean,
  anisotropy: number,
  onProgress: (ratio: number, stage: string) => void,
): Promise<ProceduralTexturePack> {
  const size = isMobile ? 256 : 512;

  onProgress(0.05, 'Shaping coastal landscape');
  await yieldFrame();
  const terrain = buildTerrain(size, anisotropy);

  onProgress(0.18, 'Honing travertine stone');
  await yieldFrame();
  const travertine = buildTravertine(size, anisotropy);

  onProgress(0.32, 'Layering lime plaster');
  await yieldFrame();
  const plaster = buildPlaster(size, anisotropy);

  onProgress(0.46, 'Finishing walnut timber');
  await yieldFrame();
  const walnut = buildWalnut(size, anisotropy);

  onProgress(0.58, 'Weaving natural linen');
  await yieldFrame();
  const linen = buildLinen(size, anisotropy);

  onProgress(0.68, 'Casting architectural concrete');
  await yieldFrame();
  const concrete = buildConcrete(size, anisotropy);

  onProgress(0.78, 'Setting pool mosaic');
  await yieldFrame();
  const poolTile = buildPoolTile(size, anisotropy);

  onProgress(0.86, 'Brushing warm brass');
  await yieldFrame();
  const brass = buildBrass(Math.min(256, size), anisotropy);

  onProgress(0.94, 'Cultivating tropical foliage');
  await yieldFrame();
  const palm = buildPalmFrond(isMobile ? 128 : 256, anisotropy);
  const contactShadowMap = buildContactShadow(128, anisotropy);

  const allTextures: THREE.CanvasTexture[] = [
    travertine.travertineMap,
    travertine.travertineBump,
    travertine.travertineRough,
    plaster.plasterMap,
    plaster.plasterBump,
    walnut.walnutMap,
    walnut.walnutBump,
    walnut.walnutRough,
    linen.linenMap,
    linen.linenBump,
    concrete.concreteMap,
    concrete.concreteBump,
    poolTile.poolTileMap,
    poolTile.poolTileRough,
    brass.brassMap,
    brass.brassRough,
    terrain.terrainMap,
    terrain.terrainBump,
    palm.palmFrondMap,
    palm.palmFrondAlpha,
    contactShadowMap,
  ];

  return {
    ...travertine,
    ...plaster,
    ...walnut,
    ...linen,
    ...concrete,
    ...poolTile,
    ...brass,
    ...terrain,
    ...palm,
    contactShadowMap,
    dispose: () => {
      for (const t of allTextures) {
        t.dispose();
      }
    },
  };
}
