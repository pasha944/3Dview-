import * as THREE from 'three';
import type { ResortMaterials } from './materials';
import {
  createFlameMaterial,
  createOceanShaderMaterial,
  createWaterShaderMaterial,
} from './shaders';

export interface AnimatedFoliageRef {
  crown: THREE.Object3D;
  phase: number;
  speed: number;
  amp: number;
}

export interface AnimatedCurtainRef {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
  phase: number;
}

export interface ResortWorld {
  root: THREE.Group;
  waterMaterials: THREE.ShaderMaterial[];
  oceanMaterial: THREE.ShaderMaterial;
  flameMaterials: THREE.ShaderMaterial[];
  foliage: AnimatedFoliageRef[];
  curtains: AnimatedCurtainRef[];
  practicalLights: THREE.PointLight[];
  revealGroups: {
    landscape: THREE.Group;
    architecture: THREE.Group;
    water: THREE.Group;
    details: THREE.Group;
  };
  dispose: () => void;
}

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

function trackGeo<T extends THREE.BufferGeometry>(list: THREE.BufferGeometry[], g: T): T {
  list.push(g);
  return g;
}

function addBox(
  parent: THREE.Object3D,
  geos: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const geo = trackGeo(geos, new THREE.BoxGeometry(w, h, d));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addShadowDisc(
  parent: THREE.Object3D,
  geos: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  rx: number,
  rz: number,
  mat: THREE.Material,
) {
  const geo = trackGeo(geos, new THREE.PlaneGeometry(rx, rz));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y + 0.015, z);
  mesh.renderOrder = 1;
  parent.add(mesh);
}

/** Composite fluted travertine column with plinth base, shaft, and brass neck reveal */
function createColumn(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  height: number,
  radius = 0.36,
): THREE.Group {
  const g = new THREE.Group();
  // Square stone plinth
  addBox(g, geos, radius * 2.55, 0.24, radius * 2.55, 0, 0.12, 0, mats.travertineWarm);
  // Subtle collar ring
  const collarGeo = trackGeo(geos, new THREE.CylinderGeometry(radius * 1.12, radius * 1.16, 0.1, 16));
  const collar = new THREE.Mesh(collarGeo, mats.brass);
  collar.position.y = 0.29;
  g.add(collar);
  // Fluted main shaft
  const shaftGeo = trackGeo(geos, new THREE.CylinderGeometry(radius * 0.92, radius, height - 0.62, 16));
  const shaft = new THREE.Mesh(shaftGeo, mats.travertine);
  shaft.position.y = 0.34 + (height - 0.62) * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);
  // Brass capital reveal
  const capRing = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(radius * 1.06, radius * 0.96, 0.08, 16)),
    mats.brass,
  );
  capRing.position.y = height - 0.26;
  g.add(capRing);
  // Stone capital abacus
  addBox(g, geos, radius * 2.45, 0.22, radius * 2.45, 0, height - 0.11, 0, mats.travertineWarm);
  return g;
}

/** Composite arched palm tree with curved segmented trunk and feathered swaying fronds */
function createPalmTree(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  height: number,
  lean: number,
  rotY: number,
  phase: number,
  foliageList: AnimatedFoliageRef[],
): THREE.Group {
  const group = new THREE.Group();
  group.rotation.y = rotY;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(lean * 0.35, height * 0.35, 0),
    new THREE.Vector3(lean * 0.8, height * 0.72, 0.08),
    new THREE.Vector3(lean, height, 0),
  ]);

  const trunkGeo = trackGeo(geos, new THREE.TubeGeometry(curve, 12, 0.17, 7, false));
  // Taper trunk smoothly upward
  const pos = trunkGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / height, 0, 1);
    const center = curve.getPoint(t);
    const scale = THREE.MathUtils.lerp(1.45, 0.56, t);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * scale,
      center.y + (pos.getY(i) - center.y) * scale,
      center.z + (pos.getZ(i) - center.z) * scale,
    );
  }
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, mats.bark);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Subtle root flare base
  const rootGeo = trackGeo(geos, new THREE.CylinderGeometry(0.24, 0.42, 0.38, 8));
  const root = new THREE.Mesh(rootGeo, mats.bark);
  root.position.y = 0.18;
  group.add(root);

  // Crown hub anchored at top of trunk (hidden inside dense frond cluster)
  const crown = new THREE.Group();
  crown.position.set(lean, height, 0);
  group.add(crown);

  // Subtle dark fibrous crownshaft heart tucked below fronds
  const heart = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(0.14, 0.2, 0.36, 8)),
    mats.bark,
  );
  heart.position.y = -0.1;
  crown.add(heart);

  // Create lush curved arched palm frond blade geometry
  const frondGeo = trackGeo(geos, new THREE.PlaneGeometry(1.75, 4.9, 2, 8));
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const rawY = fPos.getY(i);
    const fy = THREE.MathUtils.clamp(rawY + 2.45, 0, 4.9); // 0..4.9 from stem base to tip
    const t = THREE.MathUtils.clamp(fy / 4.9, 0, 1);
    const archZ = Math.pow(t, 1.38) * 2.55;
    const liftY = fy * 0.56 - Math.pow(t, 1.95) * 2.65;
    const vFold = Math.abs(fPos.getX(i)) * -0.26;
    fPos.setXYZ(i, fPos.getX(i), liftY, archZ + vFold);
  }
  frondGeo.computeVertexNormals();
  frondGeo.computeBoundingSphere();

  const frondCount = 13;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.12;
    const tier = i % 3;
    const blade = new THREE.Mesh(frondGeo, mats.palmFrond);
    blade.rotation.y = angle;
    blade.rotation.x = -0.18 + tier * 0.22;
    blade.scale.setScalar(tier === 0 ? 1.12 : tier === 1 ? 0.96 : 0.82);
    blade.castShadow = true;
    crown.add(blade);
  }

  foliageList.push({
    crown,
    phase,
    speed: 0.7 + (phase % 1) * 0.45,
    amp: 0.032 + (phase % 0.7) * 0.025,
  });

  return group;
}

/** Composite sculptural fan-leaf tropical shrub / bird-of-paradise cluster */
function createTropicalCluster(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  scale: number,
  seed: number,
): THREE.Group {
  const g = new THREE.Group();
  const rand = mulberry32(seed);
  const count = 9;
  const leafGeo = trackGeo(geos, new THREE.PlaneGeometry(0.44 * scale, 1.32 * scale, 1, 4));
  const pos = leafGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) + 0.66 * scale) / (1.32 * scale), 0, 1);
    const widthTaper = Math.sin(Math.pow(Math.max(0.001, t), 0.72) * Math.PI);
    pos.setX(i, pos.getX(i) * (0.28 + 0.95 * widthTaper));
    pos.setY(i, t * 1.18 * scale);
    pos.setZ(i, Math.pow(t, 1.65) * 0.52 * scale);
  }
  leafGeo.computeVertexNormals();
  leafGeo.computeBoundingSphere();

  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rand() * 0.35;
    const mesh = new THREE.Mesh(
      leafGeo,
      i % 2 === 0 ? mats.palmFrond : mats.foliageLight,
    );
    mesh.position.set(Math.cos(ang) * 0.14 * scale, 0.02, Math.sin(ang) * 0.14 * scale);
    mesh.rotation.y = ang;
    mesh.rotation.x = 0.25 + rand() * 0.42;
    mesh.scale.setScalar(0.85 + rand() * 0.45);
    mesh.castShadow = true;
    g.add(mesh);
  }
  return g;
}

/** Bronze & warm-glass low architectural bollard path lantern */
function createBollardLantern(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  height = 0.72,
): THREE.Group {
  const g = new THREE.Group();
  addBox(g, geos, 0.22, 0.08, 0.22, 0, 0.04, 0, mats.travertineWarm);
  addBox(g, geos, 0.14, height - 0.24, 0.14, 0, 0.08 + (height - 0.24) * 0.5, 0, mats.bronze);
  addBox(g, geos, 0.11, 0.12, 0.11, 0, height - 0.12, 0, mats.lanternGlow, false, false);
  addBox(g, geos, 0.18, 0.05, 0.18, 0, height - 0.025, 0, mats.bronze);
  return g;
}

/** Composite sheer swaying linen curtain hanging vertically */
function createCurtain(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  width: number,
  height: number,
  phase: number,
  curtainList: AnimatedCurtainRef[],
): THREE.Mesh {
  const geo = trackGeo(geos, new THREE.PlaneGeometry(width, height, 6, 10));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  // Subtle natural pleat folds along X
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin((x / width) * Math.PI * 5.0) * 0.065);
  }
  geo.computeVertexNormals();
  const basePositions = new Float32Array(pos.array.length);
  basePositions.set(pos.array as Float32Array);

  const mesh = new THREE.Mesh(geo, mats.linenSheer);
  curtainList.push({ mesh, basePositions, phase });
  return mesh;
}

/** Sculpted walnut sun lounger with angled backrest, cushion, and rolled ivory towel */
function createSunLounger(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
): THREE.Group {
  const g = new THREE.Group();
  // Legs
  const legOffsets: Array<[number, number]> = [
    [-0.36, -0.82],
    [0.36, -0.82],
    [-0.36, 0.82],
    [0.36, 0.82],
  ];
  for (const [lx, lz] of legOffsets) {
    addBox(g, geos, 0.07, 0.28, 0.07, lx, 0.14, lz, mats.walnutDark);
  }
  // Timber frame deck
  addBox(g, geos, 0.86, 0.08, 2.08, 0, 0.3, 0, mats.walnutDark);
  // Flat seat cushion
  addBox(g, geos, 0.78, 0.1, 1.32, 0, 0.39, 0.32, mats.linenTaupe);
  // Angled backrest cushion & timber backing
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.36, -0.34);
  backGroup.rotation.x = -0.46;
  addBox(backGroup, geos, 0.8, 0.05, 0.72, 0, 0.02, -0.34, mats.walnutDark);
  addBox(backGroup, geos, 0.76, 0.1, 0.68, 0, 0.09, -0.34, mats.linenTaupe);
  g.add(backGroup);
  // Rolled ivory towel resting on lounger foot
  const towelGeo = trackGeo(geos, new THREE.CylinderGeometry(0.085, 0.085, 0.5, 12));
  towelGeo.rotateZ(Math.PI / 2);
  const towel = new THREE.Mesh(towelGeo, mats.linen);
  towel.position.set(0, 0.51, 0.68);
  towel.castShadow = true;
  g.add(towel);
  // Contact shadow grounding
  addShadowDisc(g, geos, 0, 0, 0, 1.4, 2.6, mats.contactShadow);
  return g;
}

/** Octagonal linen resort parasol with walnut pole and brass collar */
function createParasol(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
): THREE.Group {
  const g = new THREE.Group();
  // Heavy stone base
  const baseGeo = trackGeo(geos, new THREE.CylinderGeometry(0.32, 0.38, 0.14, 12));
  const base = new THREE.Mesh(baseGeo, mats.charcoalStone);
  base.position.y = 0.07;
  base.castShadow = true;
  g.add(base);
  // Walnut mast
  const poleGeo = trackGeo(geos, new THREE.CylinderGeometry(0.04, 0.05, 2.65, 10));
  const pole = new THREE.Mesh(poleGeo, mats.walnutDark);
  pole.position.y = 1.38;
  pole.castShadow = true;
  g.add(pole);
  // Brass ring collar
  const ring = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(0.068, 0.068, 0.09, 10)),
    mats.brass,
  );
  ring.position.y = 2.02;
  g.add(ring);
  // Draped octagonal linen canopy
  const canopyGeo = trackGeo(geos, new THREE.ConeGeometry(1.78, 0.52, 8, 1, true));
  const canopy = new THREE.Mesh(canopyGeo, mats.linen);
  canopy.position.y = 2.52;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  canopy.material.side = THREE.DoubleSide;
  g.add(canopy);
  // Finial cap
  const finial = new THREE.Mesh(
    trackGeo(geos, new THREE.SphereGeometry(0.07, 10, 8)),
    mats.brass,
  );
  finial.position.y = 2.8;
  g.add(finial);
  return g;
}

/** Composite luxury bed with walnut frame, headboard, duvet, pillows, and runner */
function createBed(geos: THREE.BufferGeometry[], mats: ResortMaterials): THREE.Group {
  const g = new THREE.Group();
  // Platform frame
  addBox(g, geos, 2.35, 0.22, 2.45, 0, 0.14, 0, mats.walnutDark);
  // Recessed headboard
  addBox(g, geos, 2.95, 1.12, 0.14, 0, 0.62, -1.24, mats.walnut);
  // Mattress & crisp linen duvet
  addBox(g, geos, 2.08, 0.28, 2.2, 0, 0.39, 0.02, mats.linen);
  // Folded taupe throw across lower third
  addBox(g, geos, 2.12, 0.06, 0.72, 0, 0.55, 0.72, mats.linenTaupe);
  // Two plush pillows
  addBox(g, geos, 0.78, 0.18, 0.44, -0.46, 0.59, -0.82, mats.linen);
  addBox(g, geos, 0.78, 0.18, 0.44, 0.46, 0.59, -0.82, mats.linen);
  // Bedside tables + warm brass lamps
  for (const sx of [-1.42, 1.42]) {
    addBox(g, geos, 0.52, 0.42, 0.46, sx, 0.21, -0.92, mats.walnutDark);
    const lampBase = new THREE.Mesh(
      trackGeo(geos, new THREE.CylinderGeometry(0.06, 0.09, 0.18, 10)),
      mats.brass,
    );
    lampBase.position.set(sx, 0.51, -0.92);
    g.add(lampBase);
    const shade = new THREE.Mesh(
      trackGeo(geos, new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10)),
      mats.lanternGlow,
    );
    shade.position.set(sx, 0.66, -0.92);
    g.add(shade);
  }
  return g;
}

/** Multi-part architectural dining table with stoneware plates, glassware, vase, chairs */
function createDiningSetting(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  chairs = 4,
): THREE.Group {
  const g = new THREE.Group();
  const tableW = chairs > 4 ? 2.85 : 1.75;
  const tableD = 1.05;

  // Thick walnut tabletop
  addBox(g, geos, tableW, 0.075, tableD, 0, 0.76, 0, mats.walnutDark);
  // Subtle brass inlay strip along apron
  addBox(g, geos, tableW - 0.16, 0.03, tableD - 0.16, 0, 0.71, 0, mats.brass);
  // Twin slab legs
  const legOff = tableW * 0.34;
  for (const lx of [-legOff, legOff]) {
    addBox(g, geos, 0.12, 0.72, 0.68, lx, 0.36, 0, mats.walnut);
  }
  // Natural linen table runner
  addBox(g, geos, tableW + 0.04, 0.015, 0.34, 0, 0.805, 0, mats.linen);

  // Center stoneware vase with botanical stem
  const vaseGeo = trackGeo(geos, new THREE.CylinderGeometry(0.055, 0.095, 0.22, 12));
  const vase = new THREE.Mesh(vaseGeo, mats.ceramicIvory);
  vase.position.set(0, 0.92, 0);
  vase.castShadow = true;
  g.add(vase);
  for (const angle of [-0.35, 0.25, 0.65]) {
    const stem = new THREE.Mesh(
      trackGeo(geos, new THREE.CylinderGeometry(0.008, 0.01, 0.36, 6)),
      mats.foliageDeep,
    );
    stem.position.set(Math.sin(angle) * 0.06, 1.12, Math.cos(angle) * 0.04);
    stem.rotation.z = angle * 0.75;
    g.add(stem);
    const leaf = new THREE.Mesh(
      trackGeo(geos, new THREE.SphereGeometry(0.06, 6, 5)),
      mats.foliageLight,
    );
    leaf.scale.set(0.65, 1.25, 0.25);
    leaf.position.set(Math.sin(angle) * 0.16, 1.24, Math.cos(angle) * 0.06);
    g.add(leaf);
  }

  // Place settings: stoneware charger, folded napkin, wine glass, brass flatware
  const seatsPerSide = chairs / 2;
  const startX = -((seatsPerSide - 1) * 0.76) * 0.5;
  for (let i = 0; i < seatsPerSide; i++) {
    const px = startX + i * 0.76;
    for (const side of [-1, 1]) {
      const pz = side * 0.3;
      // Ceramic plate
      const plate = new THREE.Mesh(
        trackGeo(geos, new THREE.CylinderGeometry(0.145, 0.115, 0.025, 14)),
        mats.ceramicIvory,
      );
      plate.position.set(px, 0.815, pz);
      plate.castShadow = true;
      g.add(plate);
      // Inner teal bowl
      const bowl = new THREE.Mesh(
        trackGeo(geos, new THREE.CylinderGeometry(0.085, 0.058, 0.04, 12)),
        mats.ceramicTeal,
      );
      bowl.position.set(px, 0.84, pz);
      g.add(bowl);
      // Folded linen napkin
      addBox(g, geos, 0.12, 0.022, 0.18, px - 0.19, 0.815, pz, mats.linenTaupe);
      // Wine glass
      const stemG = new THREE.Mesh(
        trackGeo(geos, new THREE.CylinderGeometry(0.008, 0.032, 0.1, 8)),
        mats.glass,
      );
      stemG.position.set(px + 0.16, 0.85, pz - side * 0.06);
      g.add(stemG);
      const cup = new THREE.Mesh(
        trackGeo(geos, new THREE.CylinderGeometry(0.042, 0.025, 0.095, 10)),
        mats.glass,
      );
      cup.position.set(px + 0.16, 0.94, pz - side * 0.06);
      g.add(cup);

      // Carved walnut dining chair
      const chair = new THREE.Group();
      chair.position.set(px, 0, side * 0.72);
      if (side === -1) chair.rotation.y = Math.PI;
      for (const [cx, cz] of [
        [-0.2, -0.2],
        [0.2, -0.2],
        [-0.2, 0.2],
        [0.2, 0.2],
      ]) {
        addBox(chair, geos, 0.048, 0.45, 0.048, cx, 0.225, cz, mats.walnutDark);
      }
      addBox(chair, geos, 0.48, 0.065, 0.46, 0, 0.46, 0, mats.linenTaupe);
      addBox(chair, geos, 0.46, 0.34, 0.045, 0, 0.69, 0.21, mats.walnutDark);
      g.add(chair);
    }
  }

  addShadowDisc(g, geos, 0, 0, 0, tableW + 1.4, tableD + 1.8, mats.contactShadow);
  return g;
}

/** Suspended blown-glass & brushed brass pendant light fixture */
function createPendantLight(
  geos: THREE.BufferGeometry[],
  mats: ResortMaterials,
  dropLen = 1.65,
): THREE.Group {
  const g = new THREE.Group();
  const cord = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(0.012, 0.012, dropLen, 6)),
    mats.bronze,
  );
  cord.position.y = -dropLen * 0.5;
  g.add(cord);
  const cap = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(0.055, 0.085, 0.14, 10)),
    mats.brass,
  );
  cap.position.y = -dropLen;
  g.add(cap);
  const globe = new THREE.Mesh(
    trackGeo(geos, new THREE.SphereGeometry(0.2, 14, 12)),
    mats.pendantGlow,
  );
  globe.scale.set(1.0, 0.88, 1.0);
  globe.position.y = -dropLen - 0.19;
  g.add(globe);
  return g;
}

/** Builds the entire continuous 3D luxury resort world */
export function buildResortWorld(
  mats: ResortMaterials,
  isMobile: boolean,
): ResortWorld {
  const geos: THREE.BufferGeometry[] = [];
  const waterMaterials: THREE.ShaderMaterial[] = [];
  const flameMaterials: THREE.ShaderMaterial[] = [];
  const foliage: AnimatedFoliageRef[] = [];
  const curtains: AnimatedCurtainRef[] = [];
  const practicalLights: THREE.PointLight[] = [];

  const root = new THREE.Group();
  const landscape = new THREE.Group();
  const architecture = new THREE.Group();
  const water = new THREE.Group();
  const details = new THREE.Group();
  root.add(landscape, architecture, water, details);

  const rand = mulberry32(4242);

  // =========================================================================
  // 1. TERRAIN, COASTAL HEADLANDS & EXPANSIVE OCEAN HORIZON
  // =========================================================================
  const mainGroundGeo = trackGeo(geos, new THREE.PlaneGeometry(140, 120, 24, 20));
  const mgPos = mainGroundGeo.attributes.position;
  for (let i = 0; i < mgPos.count; i++) {
    const x = mgPos.getX(i);
    const yLocal = mgPos.getY(i);
    const worldZ = -yLocal + 10;
    // Gently slope down north of infinity pool edge toward ocean horizon
    let h = 0;
    if (worldZ < -26) {
      h = -Math.min(2.6, (-26 - worldZ) * 0.14);
    }
    // Gentle hills along far flanks framing the estate naturally
    const edgeDist = Math.abs(x);
    if (edgeDist > 40) {
      h += Math.pow((edgeDist - 40) / 28, 1.5) * 4.5;
    }
    if (worldZ > 48) {
      h += Math.pow((worldZ - 48) / 24, 1.4) * 3.8;
    }
    mgPos.setZ(i, h);
  }
  mainGroundGeo.computeVertexNormals();
  const mainGround = new THREE.Mesh(mainGroundGeo, mats.terrain);
  mainGround.rotation.x = -Math.PI / 2;
  mainGround.position.set(0, -0.04, 10);
  mainGround.receiveShadow = true;
  landscape.add(mainGround);

  // Expansive calm ocean beyond the cliff edge
  const oceanMaterial = createOceanShaderMaterial();
  const oceanGeo = trackGeo(geos, new THREE.PlaneGeometry(520, 360, 1, 1));
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMaterial);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, -2.15, -185);
  water.add(oceanMesh);

  // Distant layered coastal headland silhouettes (low stratified ridges blending into horizon haze)
  const headlandSpecs: Array<[number, number, number, number, number]> = [
    [-92, -138, 62, 7.5, 34],
    [-46, -162, 46, 5.2, 26],
    [98, -148, 68, 8.2, 36],
    [138, -118, 52, 6.4, 28],
  ];
  for (const [hx, hz, sx, sy, sz] of headlandSpecs) {
    const hGeo = trackGeo(geos, new THREE.CylinderGeometry(sx * 0.28, sx, sy * 2, 14, 1));
    hGeo.scale(1.15, 0.72, sz / sx);
    const hMesh = new THREE.Mesh(hGeo, mats.foliageDeep);
    hMesh.position.set(hx, -2.6, hz);
    landscape.add(hMesh);
  }

  // Subtle carved limestone stepping path linking all major zones
  const walkwayBase = (x: number, z: number, w: number, d: number, y = 0.08) => {
    addBox(landscape, geos, w, 0.16, d, x, y - 0.08, z, mats.travertine, false, true);
  };
  walkwayBase(0, 13, 6.4, 34, 0.12); // Central spine from arrival to pool
  walkwayBase(10, 11, 16, 4.2, 0.12); // Branch to Accommodation Wing
  walkwayBase(-11, 11, 16, 4.0, 0.12); // Branch to Garden & Spa
  walkwayBase(-14, -12, 16, 4.4, 0.12); // Branch to Dining Pavilion
  walkwayBase(16, -20, 14, 4.0, 0.12); // Branch to Sunset Terrace

  // =========================================================================
  // 2. STOP 1 — THE GRAND ARRIVAL PAVILION (z = +24 to +42, x = 0)
  // =========================================================================
  const arrival = new THREE.Group();
  arrival.position.set(0, 0, 28);
  architecture.add(arrival);

  // Raised grand travertine plinth steps
  addBox(arrival, geos, 22, 0.22, 12, 0, 0.11, 0, mats.travertineWarm, false, true);
  addBox(arrival, geos, 18.5, 0.22, 9.2, 0, 0.33, -0.3, mats.travertine, false, true);

  // Approach stepping stones across twin reflecting arrival basins (all parented inside `arrival`)
  const basinWaterMat1 = createWaterShaderMaterial(false, isMobile);
  waterMaterials.push(basinWaterMat1);
  for (const sx of [-5.8, 5.8]) {
    // Low raised perimeter coping around submerged mosaic bed
    addBox(arrival, geos, 7.2, 0.4, 0.45, sx, 0.2, 5.92, mats.travertineWarm, true, true);
    addBox(arrival, geos, 7.2, 0.4, 0.45, sx, 0.2, 12.48, mats.travertineWarm, true, true);
    addBox(arrival, geos, 0.45, 0.4, 7.0, sx - 3.38, 0.2, 9.2, mats.travertineWarm, true, true);
    addBox(arrival, geos, 0.45, 0.4, 7.0, sx + 3.38, 0.2, 9.2, mats.travertineWarm, true, true);
    // Deep submerged teal mosaic tile floor
    addBox(arrival, geos, 6.4, 0.14, 6.2, sx, 0.08, 9.2, mats.poolTile, false, true);
    // Custom GLSL reflecting basin surface cleanly above mosaic bed
    const waterPlane = new THREE.Mesh(
      trackGeo(geos, new THREE.PlaneGeometry(6.35, 6.15, 14, 14)),
      basinWaterMat1,
    );
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.set(sx, 0.34, 9.2);
    waterPlane.renderOrder = 2;
    arrival.add(waterPlane);
  }
  // Floating stepping pavers leading between the basins
  for (let i = 0; i < 6; i++) {
    addBox(arrival, geos, 3.6, 0.16, 1.08, 0, 0.14, 13.0 - i * 1.45, mats.travertine);
  }
  // Bronze bollard path lanterns flanking arrival pavers
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [13.2, 9.4, 5.8]) {
      const bollard = createBollardLantern(geos, mats);
      bollard.position.set(sx, 0.02, sz);
      arrival.add(bollard);
    }
  }

  // Monumental 6 tall fluted travertine columns framing double-height portal
  const colPositions: Array<[number, number]> = [
    [-7.6, 3.2],
    [-3.6, 3.2],
    [3.6, 3.2],
    [7.6, 3.2],
    [-7.6, -3.2],
    [7.6, -3.2],
  ];
  for (const [cx, cz] of colPositions) {
    const col = createColumn(geos, mats, 5.8, 0.38);
    col.position.set(cx, 0.44, cz);
    arrival.add(col);
  }

  // Cantilevered dark walnut & travertine double-height roof canopy
  addBox(arrival, geos, 22.8, 0.48, 11.4, 0, 6.46, 0.2, mats.walnutDark);
  addBox(arrival, geos, 23.6, 0.32, 12.2, 0, 6.84, 0.2, mats.travertineWarm);
  // Subtle recessed brass fascia band
  addBox(arrival, geos, 23.7, 0.07, 12.3, 0, 6.72, 0.2, mats.brass);
  // Architectural slatted timber pergola fins projecting forward
  for (let i = -9; i <= 9; i++) {
    addBox(arrival, geos, 0.14, 0.34, 2.6, i * 1.05, 6.12, 5.1, mats.walnut);
  }

  // Warm lime plaster wing walls flanking open breezeway portal
  addBox(arrival, geos, 4.8, 5.8, 0.55, -8.2, 3.34, -0.5, mats.plaster);
  addBox(arrival, geos, 4.8, 5.8, 0.55, 8.2, 3.34, -0.5, mats.plaster);
  // Vertical walnut louver privacy screen behind wing walls
  for (const side of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      addBox(
        arrival,
        geos,
        0.1,
        5.5,
        0.26,
        side * (4.15 + j * 0.28),
        3.2,
        -2.2,
        mats.walnutDark,
      );
    }
  }
  // Sheer linen curtains gently framing the open arrival portal
  for (const side of [-1, 1]) {
    const curtain = createCurtain(geos, mats, 1.55, 5.4, side * 1.1, curtains);
    curtain.position.set(side * 2.55, 3.25, 2.95);
    arrival.add(curtain);
  }

  // Arrival warm interior uplight glow
  const arrivalLight = new THREE.PointLight('#ffce8a', 14, 22, 1.8);
  arrivalLight.position.set(0, 5.2, 0.2);
  arrival.add(arrivalLight);
  practicalLights.push(arrivalLight);

  // Carved stone planters flanking steps (parented inside arrival)
  for (const sx of [-9.4, 9.4]) {
    addBox(arrival, geos, 2.2, 0.72, 2.2, sx, 0.36, 4.4, mats.travertineWarm);
    const bush = createTropicalCluster(geos, mats, 1.15, sx > 0 ? 77 : 88);
    bush.position.set(sx, 0.68, 4.4);
    arrival.add(bush);
  }

  // =========================================================================
  // 3. STOP 2 — ARCHITECTURE & ACCOMMODATION WING (x = +14 to +38, z = +2 to +22)
  // =========================================================================
  const buildSuitePavilion = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    elevY: number,
    rotY: number,
    pitchedRoof: boolean,
    withPlungePool: boolean,
    withTwinBays: boolean,
  ) => {
    const suite = new THREE.Group();
    suite.position.set(x, elevY, z);
    suite.rotation.y = rotY;
    architecture.add(suite);

    // Stone podium deck
    addBox(suite, geos, w + 2.6, 0.36, d + 3.2, 0, 0.18, 0.6, mats.travertineWarm, true, true);
    // Floor slab inside suite
    addBox(suite, geos, w, 0.12, d, 0, 0.42, 0, mats.travertine, false, true);

    // Back & side lime plaster walls (open front for large glass doors)
    addBox(suite, geos, w, h, 0.36, 0, 0.42 + h * 0.5, -d * 0.5 + 0.18, mats.plaster);
    addBox(suite, geos, 0.36, h, d, -w * 0.5 + 0.18, 0.42 + h * 0.5, 0, mats.plaster);
    addBox(suite, geos, 0.36, h, d, w * 0.5 - 0.18, 0.42 + h * 0.5, 0, mats.plaster);

    // Floor-to-ceiling walnut glass mullion wall
    const glassZ = d * 0.5 - 0.14;
    const glassH = h - 0.28;
    const glassPane = new THREE.Mesh(
      trackGeo(geos, new THREE.PlaneGeometry(w - 0.8, glassH)),
      mats.glass,
    );
    glassPane.position.set(0, 0.48 + glassH * 0.5, glassZ);
    suite.add(glassPane);
    // Sliding door mullions
    for (const mx of [-w * 0.22, 0, w * 0.22]) {
      addBox(suite, geos, 0.1, glassH + 0.1, 0.14, mx, 0.48 + glassH * 0.5, glassZ, mats.walnutDark);
    }
    addBox(suite, geos, w - 0.5, 0.12, 0.18, 0, 0.48 + glassH, glassZ, mats.walnutDark);

    // Exterior timber louver screen accent on side
    for (let i = 0; i < 6; i++) {
      addBox(
        suite,
        geos,
        0.09,
        h - 0.15,
        0.24,
        -w * 0.5 + 0.72 + i * 0.22,
        0.42 + (h - 0.15) * 0.5,
        d * 0.5 + 0.16,
        mats.walnut,
      );
    }

    // Interior furniture (beds visible cleanly through large windows)
    if (withTwinBays) {
      const bed1 = createBed(geos, mats);
      bed1.position.set(-w * 0.24, 0.48, -0.5);
      suite.add(bed1);
      const bed2 = createBed(geos, mats);
      bed2.position.set(w * 0.24, 0.48, -0.5);
      suite.add(bed2);
    } else {
      const bed = createBed(geos, mats);
      bed.position.set(0.35, 0.48, -0.55);
      suite.add(bed);
    }

    // Drifting sheer linen curtain near sliding door
    const curtain = createCurtain(geos, mats, 1.35, glassH - 0.08, x * 0.3 + z * 0.2, curtains);
    curtain.position.set(-w * 0.32, 0.48 + glassH * 0.5, glassZ - 0.22);
    suite.add(curtain);

    // Warm interior suite light glow
    const roomLight = new THREE.PointLight('#ffd292', 9, 14, 1.8);
    roomLight.position.set(0, h - 0.35, 0);
    suite.add(roomLight);
    practicalLights.push(roomLight);

    // Roof structure
    if (pitchedRoof) {
      addBox(suite, geos, w + 2.8, 0.24, d + 3.4, 0, 0.42 + h + 0.12, 0.4, mats.walnutDark);
      const hipGeo = trackGeo(geos, new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.25, 4));
      hipGeo.rotateY(Math.PI / 4);
      const hip = new THREE.Mesh(hipGeo, mats.walnutDark);
      hip.scale.set(1.06, 1, 0.92);
      hip.position.set(0, 0.42 + h + 1.34, 0.2);
      hip.castShadow = true;
      suite.add(hip);
    } else {
      addBox(suite, geos, w + 2.8, 0.3, d + 3.2, 0, 0.42 + h + 0.15, 0.45, mats.walnutDark);
      addBox(suite, geos, w + 3.1, 0.22, d + 3.5, 0, 0.42 + h + 0.4, 0.45, mats.concrete);
    }

    // Outdoor lounge chair on veranda
    const lounger = createSunLounger(geos, mats);
    lounger.rotation.y = Math.PI * 0.5;
    lounger.scale.setScalar(0.88);
    lounger.position.set(w * 0.22, 0.36, d * 0.5 + 1.05);
    suite.add(lounger);

    // Private plunge pool for the Private Villa
    if (withPlungePool) {
      const plungeMat = createWaterShaderMaterial(false, isMobile);
      waterMaterials.push(plungeMat);
      addBox(suite, geos, 5.8, 0.32, 3.2, -0.5, 0.16, d * 0.5 + 3.6, mats.travertineWarm);
      addBox(suite, geos, 5.3, 0.14, 2.7, -0.5, 0.22, d * 0.5 + 3.6, mats.poolTile, false, true);
      const pWater = new THREE.Mesh(
        trackGeo(geos, new THREE.PlaneGeometry(5.2, 2.6, 10, 8)),
        plungeMat,
      );
      pWater.rotation.x = -Math.PI / 2;
      pWater.position.set(-0.5, 0.33, d * 0.5 + 3.6);
      // Place in world group directly via suite local
      suite.add(pWater);
    }

    addShadowDisc(suite, geos, 0, 0.02, 0.4, w + 5.5, d + 5.5, mats.contactShadow);
  };

  // 1. Deluxe Room (Courtyard ground level)
  buildSuitePavilion(18, 12, 7.2, 5.6, 3.6, 0.0, -Math.PI / 2, false, false, false);
  // 2. Premium Suite (Elevated corner sanctuary)
  buildSuitePavilion(18, 12, 6.8, 5.2, 3.4, 4.1, -Math.PI / 2, false, false, false);
  // 3. Private Villa (Detached pitched pavilion with plunge pool)
  buildSuitePavilion(25, -2, 7.8, 6.0, 3.7, 0.0, -Math.PI * 0.65, true, true, false);
  // 4. Family Suite (Expansive twin-bay garden residence)
  buildSuitePavilion(24, 22, 10.6, 5.8, 3.6, 0.0, -Math.PI * 0.55, false, false, true);

  // =========================================================================
  // 4. STOP 3 — GARDEN PATHWAYS, SPA PAVILION & RELAXATION PERGOLA
  // =========================================================================
  const garden = new THREE.Group();
  garden.position.set(-18, 0, 12);
  architecture.add(garden);

  // Curved natural stone stepping pavers toward Spa Pavilion
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const px = 7.5 - t * 9.5;
    const pz = Math.sin(t * Math.PI) * 2.2 - 1.2;
    addBox(garden, geos, 1.3, 0.14, 1.05, px, 0.07, pz, mats.travertine);
  }

  // Quiet lotus reflecting pond wrapping the Spa Pavilion (sunken mosaic bed + water plane)
  const lotusWaterMat = createWaterShaderMaterial(false, isMobile);
  waterMaterials.push(lotusWaterMat);
  addBox(garden, geos, 12.6, 0.34, 0.45, -2.5, 0.17, -7.2, mats.travertineWarm, true, true);
  addBox(garden, geos, 12.6, 0.34, 0.45, -2.5, 0.17, 2.8, mats.travertineWarm, true, true);
  addBox(garden, geos, 0.45, 0.34, 10.4, -8.6, 0.17, -2.2, mats.travertineWarm, true, true);
  addBox(garden, geos, 0.45, 0.34, 10.4, 3.6, 0.17, -2.2, mats.travertineWarm, true, true);
  addBox(garden, geos, 11.8, 0.12, 9.6, -2.5, 0.08, -2.2, mats.poolTile, false, true);
  const lotusWater = new THREE.Mesh(
    trackGeo(geos, new THREE.PlaneGeometry(11.8, 9.6, 14, 14)),
    lotusWaterMat,
  );
  lotusWater.rotation.x = -Math.PI / 2;
  lotusWater.position.set(-2.5, 0.31, -2.2);
  lotusWater.renderOrder = 2;
  garden.add(lotusWater);

  // Floating lotus lily pads on pond (parented inside garden!)
  for (let i = 0; i < 16; i++) {
    const lx = -7.6 + rand() * 9.8;
    const lz = -6.2 + rand() * 7.8;
    if (Math.abs(lx + 2.5) < 2.6 && Math.abs(lz + 2.2) < 2.2) continue;
    const pad = new THREE.Mesh(
      trackGeo(geos, new THREE.CylinderGeometry(0.28 + rand() * 0.2, 0.28, 0.03, 10)),
      mats.foliageLight,
    );
    pad.position.set(lx, 0.33, lz);
    garden.add(pad);
  }

  // Slatted timber Spa & Wellness Pavilion floating on pond edge
  const spa = new THREE.Group();
  spa.position.set(-2.8, 0.34, -2.4);
  garden.add(spa);
  addBox(spa, geos, 5.8, 0.22, 5.2, 0, 0.11, 0, mats.walnutDark);
  for (const [cx, cz] of [
    [-2.5, -2.2],
    [2.5, -2.2],
    [-2.5, 2.2],
    [2.5, 2.2],
  ]) {
    addBox(spa, geos, 0.24, 3.25, 0.24, cx, 1.74, cz, mats.walnutDark);
  }
  // Louvered corner screens
  for (let i = 0; i < 8; i++) {
    addBox(spa, geos, 0.08, 3.1, 0.18, -2.5, 1.65, -1.8 + i * 0.24, mats.walnut);
    addBox(spa, geos, 0.08, 3.1, 0.18, 2.5, 1.65, -1.8 + i * 0.24, mats.walnut);
  }
  // Pitched dark timber pavilion roof
  addBox(spa, geos, 6.8, 0.2, 6.2, 0, 3.45, 0, mats.walnutDark);
  const spaRoof = new THREE.Mesh(
    trackGeo(geos, new THREE.ConeGeometry(4.85, 1.85, 4)),
    mats.walnutDark,
  );
  spaRoof.rotation.y = Math.PI / 4;
  spaRoof.position.y = 4.45;
  spaRoof.castShadow = true;
  spa.add(spaRoof);
  // Spa daybed inside pavilion
  addBox(spa, geos, 1.85, 0.35, 2.15, 0, 0.38, -0.35, mats.walnut);
  addBox(spa, geos, 1.72, 0.16, 2.02, 0, 0.62, -0.35, mats.linen);
  const spaLight = new THREE.PointLight('#ffd08a', 8, 12, 1.8);
  spaLight.position.set(0, 2.6, 0);
  spa.add(spaLight);
  practicalLights.push(spaLight);

  // Shaded outdoor relaxation pergola beside garden walk
  const pergola = new THREE.Group();
  pergola.position.set(4.5, 0, 5.2);
  garden.add(pergola);
  addBox(pergola, geos, 6.4, 0.18, 4.8, 0, 0.09, 0, mats.travertineWarm);
  for (const [px, pz] of [
    [-2.8, -2.0],
    [2.8, -2.0],
    [-2.8, 2.0],
    [2.8, 2.0],
  ]) {
    addBox(pergola, geos, 0.22, 3.0, 0.22, px, 1.6, pz, mats.walnutDark);
  }
  for (let i = -5; i <= 5; i++) {
    addBox(pergola, geos, 0.12, 0.2, 5.2, i * 0.56, 3.16, 0, mats.walnut);
  }
  const loungeA = createSunLounger(geos, mats);
  loungeA.position.set(-1.1, 0.18, 0);
  pergola.add(loungeA);
  const loungeB = createSunLounger(geos, mats);
  loungeB.position.set(1.1, 0.18, 0);
  pergola.add(loungeB);

  // Low carved stone garden lanterns & sculpted boulders
  const boulderCoords: Array<[number, number, number]> = [
    [-12, 17, 1.0],
    [-24, 18, 1.35],
    [-26, 5, 1.15],
    [-10, 4, 0.85],
    [13, 3, 1.05],
    [28, 10, 1.2],
  ];
  for (const [bx, bz, bs] of boulderCoords) {
    const bGeo = trackGeo(geos, new THREE.DodecahedronGeometry(bs * 0.65, 1));
    bGeo.scale(1.25, 0.62, 0.95);
    const bMesh = new THREE.Mesh(bGeo, mats.concrete);
    bMesh.position.set(bx, bs * 0.28, bz);
    bMesh.rotation.y = rand() * Math.PI;
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    landscape.add(bMesh);
  }
  for (const [lx, lz] of [
    [-10.5, 13.5],
    [-14.8, 14.2],
    [-18.2, 14.5],
  ]) {
    const lantern = createBollardLantern(geos, mats, 0.82);
    lantern.position.set(lx, 0, lz);
    details.add(lantern);
  }

  // =========================================================================
  // 5. STOP 4 — SIGNATURE INFINITY SWIMMING POOL (x = 0, z = -10 to -24)
  // =========================================================================
  const poolGroup = new THREE.Group();
  poolGroup.position.set(0, 0, -16);
  architecture.add(poolGroup);

  // Wide honed travertine sun terrace surrounding south, east, and west sides (NOT covering pool cavity!)
  addBox(poolGroup, geos, 32, 0.38, 6.2, 0, 0.19, 6.9, mats.travertineWarm, false, true); // South deck
  addBox(poolGroup, geos, 5.4, 0.38, 10.8, -13.3, 0.19, -1.2, mats.travertineWarm, false, true); // West deck
  addBox(poolGroup, geos, 5.4, 0.38, 10.8, 13.3, 0.19, -1.2, mats.travertineWarm, false, true); // East deck
  // Deep recessed pool shell walls & dark teal mosaic bottom
  addBox(poolGroup, geos, 20.6, 0.16, 9.8, 0, 0.04, -1.2, mats.poolTile, false, true);
  // Crisp honed travertine coping rim along left/right/south edges
  addBox(poolGroup, geos, 22.0, 0.48, 0.9, 0, 0.24, 3.9, mats.travertine);
  addBox(poolGroup, geos, 0.9, 0.48, 10.6, -10.55, 0.24, -1.1, mats.travertine);
  addBox(poolGroup, geos, 0.9, 0.48, 10.6, 10.55, 0.24, -1.1, mats.travertine);
  // Submerged travertine entry steps on south side
  for (let s = 0; s < 3; s++) {
    addBox(poolGroup, geos, 6.2, 0.14, 0.58, 0, 0.32 - s * 0.1, 3.18 - s * 0.56, mats.travertine);
  }

  // Infinity spillover lip (north edge overlooking ocean horizon)
  addBox(poolGroup, geos, 21.8, 0.56, 0.34, 0, 0.12, -6.15, mats.charcoalStone);
  // Catch trough below infinity weir
  addBox(poolGroup, geos, 22.4, 0.4, 1.5, 0, -0.42, -7.0, mats.charcoalStone);

  // Custom GLSL Infinity Pool water surface with caustics & sky reflections
  const infinityWaterMat = createWaterShaderMaterial(true, isMobile);
  waterMaterials.push(infinityWaterMat);
  const poolWaterGeo = trackGeo(geos, new THREE.PlaneGeometry(20.4, 9.8, 40, 22));
  const poolWater = new THREE.Mesh(poolWaterGeo, infinityWaterMat);
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(0, 0.42, -1.25);
  poolWater.renderOrder = 2;
  poolGroup.add(poolWater);

  // Vertical animated infinity cascade sheet spilling gently over north edge
  const cascadeGeo = trackGeo(geos, new THREE.PlaneGeometry(20.2, 0.85, 1, 4));
  const cascadeMat = createWaterShaderMaterial(true, isMobile);
  cascadeMat.uniforms.uOpacity.value = 0.72;
  waterMaterials.push(cascadeMat);
  const cascade = new THREE.Mesh(cascadeGeo, cascadeMat);
  cascade.position.set(0, 0.02, -6.36);
  cascade.rotation.y = Math.PI;
  poolGroup.add(cascade);

  // Sculpted sun loungers, linen parasols & ceramic side tables parented directly inside `poolGroup`
  for (const sx of [-13.2, 13.2]) {
    for (const sz of [-3.6, -0.8, 2.0]) {
      const lounger = createSunLounger(geos, mats);
      lounger.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      lounger.position.set(sx, 0.38, sz);
      poolGroup.add(lounger);
    }
    const parasol = createParasol(geos, mats);
    parasol.position.set(sx + (sx > 0 ? 1.4 : -1.4), 0.38, -2.2);
    poolGroup.add(parasol);

    const tbl = new THREE.Mesh(
      trackGeo(geos, new THREE.CylinderGeometry(0.26, 0.2, 0.46, 12)),
      mats.ceramicIvory,
    );
    tbl.position.set(sx, 0.61, 0.6);
    tbl.castShadow = true;
    poolGroup.add(tbl);
  }

  for (const lx of [-6.2, -3.6, 3.6, 6.2]) {
    const lounger = createSunLounger(geos, mats);
    lounger.rotation.y = 0;
    lounger.position.set(lx, 0.38, 6.4);
    poolGroup.add(lounger);
  }
  const southParasolL = createParasol(geos, mats);
  southParasolL.position.set(-4.9, 0.38, 7.6);
  poolGroup.add(southParasolL);
  const southParasolR = createParasol(geos, mats);
  southParasolR.position.set(4.9, 0.38, 7.6);
  poolGroup.add(southParasolR);

  // =========================================================================
  // 6. STOP 5 — DINING & HOSPITALITY PAVILION (x = -21, z = -14)
  // =========================================================================
  const dining = new THREE.Group();
  dining.position.set(-21, 0.15, -14);
  dining.rotation.y = Math.PI * 0.16;
  architecture.add(dining);

  // Elevated warm matte travertine-bordered walnut dining deck
  addBox(dining, geos, 13.8, 0.34, 10.6, 0, 0.17, 0, mats.walnut, true, true);
  // Subtle stone perimeter border
  addBox(dining, geos, 14.3, 0.24, 11.1, 0, 0.12, 0, mats.travertineWarm, false, true);

  // Tall steel-mullioned structural columns framing open pool view
  for (const [cx, cz] of [
    [-6.2, -4.6],
    [0, -4.6],
    [6.2, -4.6],
    [-6.2, 4.6],
    [0, 4.6],
    [6.2, 4.6],
  ]) {
    addBox(dining, geos, 0.28, 4.5, 0.28, cx, 2.58, cz, mats.walnutDark);
    addBox(dining, geos, 0.44, 0.62, 0.44, cx, 0.62, cz, mats.travertine);
  }

  // Coffered walnut architectural ceiling
  addBox(dining, geos, 15.2, 0.3, 12.0, 0, 4.92, 0, mats.walnutDark);
  addBox(dining, geos, 15.6, 0.22, 12.4, 0, 5.18, 0, mats.travertineWarm);
  for (let i = -3; i <= 3; i++) {
    addBox(dining, geos, 0.18, 0.26, 10.4, i * 2.0, 4.68, 0, mats.walnut);
  }
  // Openable glass bi-fold wall panels framing the view on pool-facing side
  for (const gx of [-3.1, 3.1]) {
    const pane = new THREE.Mesh(
      trackGeo(geos, new THREE.PlaneGeometry(5.6, 4.1)),
      mats.glass,
    );
    pane.position.set(gx, 2.42, -4.6);
    dining.add(pane);
  }
  // Rear warm plaster hospitality wall with credenza console
  addBox(dining, geos, 12.8, 4.4, 0.34, 0, 2.54, 4.6, mats.plaster);
  addBox(dining, geos, 4.8, 0.88, 0.62, 0, 0.78, 4.05, mats.walnutDark);
  // Decorative stoneware amphoras on credenza
  for (const vx of [-1.4, 0.2, 1.5]) {
    const vessel = new THREE.Mesh(
      trackGeo(geos, new THREE.CylinderGeometry(0.11, 0.16, 0.44 + Math.abs(vx) * 0.08, 12)),
      vx > 0 ? mats.ceramicTeal : mats.ceramicIvory,
    );
    vessel.position.set(vx, 1.44, 4.05);
    dining.add(vessel);
  }

  // Dressed dining tables with tableware & chairs
  const tableA = createDiningSetting(geos, mats, 4);
  tableA.position.set(-2.9, 0.34, -0.5);
  dining.add(tableA);
  const tableB = createDiningSetting(geos, mats, 6);
  tableB.position.set(2.4, 0.34, -0.5);
  dining.add(tableB);

  // Suspended warm blown-glass & brass pendant lights over dining tables
  const pendantPositions: Array<[number, number, number]> = [
    [-3.5, 4.68, -0.5],
    [-2.3, 4.5, -0.5],
    [1.6, 4.68, -0.5],
    [2.4, 4.44, -0.5],
    [3.2, 4.62, -0.5],
  ];
  for (const [px, py, pz] of pendantPositions) {
    const pendant = createPendantLight(geos, mats, py - 2.65);
    pendant.position.set(px, py, pz);
    dining.add(pendant);
  }

  // Warm inviting dining pendant illumination
  const diningLight1 = new THREE.PointLight('#ffbd6b', 20, 18, 1.6);
  diningLight1.position.set(-2.9, 2.75, -0.5);
  dining.add(diningLight1);
  const diningLight2 = new THREE.PointLight('#ffbd6b', 22, 18, 1.6);
  diningLight2.position.set(2.4, 2.75, -0.5);
  dining.add(diningLight2);
  practicalLights.push(diningLight1, diningLight2);

  // =========================================================================
  // 7. STOP 6 — GOLDEN HOUR SUNSET TERRACE & FIRE PIT (x = +19, z = -22)
  // =========================================================================
  const sunset = new THREE.Group();
  sunset.position.set(19, 0.12, -22);
  sunset.rotation.y = -Math.PI * 0.12;
  architecture.add(sunset);

  // Cantilevered circular travertine lookout terrace
  const terraceGeo = trackGeo(geos, new THREE.CylinderGeometry(7.2, 6.8, 0.65, 32));
  const terrace = new THREE.Mesh(terraceGeo, mats.travertineWarm);
  terrace.position.y = 0.08;
  terrace.receiveShadow = true;
  sunset.add(terrace);
  // Dark bronze safety/accent reveal rim around edge
  const rimGeo = trackGeo(geos, new THREE.TorusGeometry(7.2, 0.06, 8, 48));
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.brass);
  rim.position.y = 0.42;
  sunset.add(rim);

  // Curved built-in stone amphitheatre bench (half-ring facing horizon)
  const benchSegs = 9;
  for (let i = 0; i < benchSegs; i++) {
    const t = (i / (benchSegs - 1) - 0.5) * Math.PI * 0.85;
    const rad = 4.35;
    const bx = Math.sin(t) * rad;
    const bz = Math.cos(t) * rad;
    const seg = new THREE.Group();
    seg.position.set(bx, 0.4, bz);
    seg.rotation.y = t;
    addBox(seg, geos, 1.38, 0.46, 0.92, 0, 0.23, 0, mats.travertine);
    addBox(seg, geos, 1.3, 0.14, 0.84, 0, 0.53, 0, mats.linen);
    addBox(seg, geos, 1.22, 0.38, 0.22, 0, 0.72, 0.32, mats.linenTaupe);
    sunset.add(seg);
  }

  // Sculptural charcoal stone fire bowl in center with animated GLSL flame embers
  const bowlGeo = trackGeo(geos, new THREE.CylinderGeometry(1.18, 0.86, 0.46, 20));
  const fireBowl = new THREE.Mesh(bowlGeo, mats.charcoalStone);
  fireBowl.position.set(0, 0.64, 0);
  fireBowl.castShadow = true;
  sunset.add(fireBowl);
  const emberBed = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(0.9, 0.9, 0.08, 16)),
    mats.lanternGlow,
  );
  emberBed.position.set(0, 0.84, 0);
  sunset.add(emberBed);

  // Crossed sculpted flame shader ribbons
  const flameMat = createFlameMaterial();
  flameMaterials.push(flameMat);
  for (let f = 0; f < 3; f++) {
    const flamePlane = new THREE.Mesh(
      trackGeo(geos, new THREE.PlaneGeometry(0.75, 0.92, 4, 6)),
      flameMat,
    );
    flamePlane.position.set(0, 1.26, 0);
    flamePlane.rotation.y = (f * Math.PI) / 3;
    sunset.add(flamePlane);
  }

  const fireLight = new THREE.PointLight('#ff9a42', 18, 16, 1.6);
  fireLight.position.set(0, 1.45, 0);
  sunset.add(fireLight);
  practicalLights.push(fireLight);

  // Slatted walnut architectural wind screen curving off to the side
  for (let s = 0; s < 10; s++) {
    const angle = 0.7 + s * 0.14;
    const fx = Math.sin(angle) * 6.2;
    const fz = Math.cos(angle) * 6.2;
    const slat = addBox(sunset, geos, 0.14, 3.1, 0.28, fx, 1.9, fz, mats.walnutDark);
    slat.rotation.y = angle;
  }

  // Low walnut side table with ceramic carafe service
  addBox(sunset, geos, 0.95, 0.34, 0.56, -2.5, 0.58, 1.6, mats.walnutDark);
  const carafe = new THREE.Mesh(
    trackGeo(geos, new THREE.CylinderGeometry(0.05, 0.09, 0.28, 10)),
    mats.ceramicIvory,
  );
  carafe.position.set(-2.5, 0.89, 1.6);
  sunset.add(carafe);

  // =========================================================================
  // 8. SWAYING TROPICAL PALM GROVES & INSTANCED LANDSCAPING
  // =========================================================================
  const palmPlacements: Array<[number, number, number, number]> = [
    // Framing Grand Arrival
    [-11.5, 36, 9.2, 1.2],
    [11.8, 35, 10.1, -1.3],
    [-13.5, 24, 8.6, 0.9],
    [13.2, 23, 9.4, -0.8],
    [-9.5, 42, 7.8, 1.1],
    [9.2, 41, 8.4, -1.0],
    // Framing Accommodation Wing (shifted clear of glass suite sightlines)
    [16, 28, 9.4, -0.7],
    [30, 17, 10.8, 1.1],
    [33, 6, 9.8, -0.9],
    [31, -7, 10.4, 0.8],
    [16, -9, 8.8, -0.6],
    [28, 30, 9.8, 1.2],
    // Framing Garden & Spa
    [-12, 22, 9.2, 0.9],
    [-25, 20, 10.4, -1.2],
    [-28, 10, 9.8, 1.0],
    [-24, 1, 8.8, -0.8],
    [-11, 2, 8.4, 0.7],
    // Framing Infinity Pool (iconically curving over the water edges!)
    [-16.2, -13, 10.8, 1.65],
    [-15.4, -22, 9.6, 1.4],
    [15.6, -12, 11.2, -1.7],
    [14.8, -23, 9.4, -1.25],
    // Framing Dining Pavilion
    [-31, -10, 10.2, 0.9],
    [-30, -21, 9.8, -1.0],
    [-14, -23, 8.9, 1.1],
    // Framing Sunset Terrace (framing cleanly outside fire-pit view!)
    [29.5, -20, 10.8, -1.4],
    [28.2, -30, 9.4, -1.1],
    [10.2, -30, 8.8, 1.2],
    // Distant background grove for lush natural enclosure
    [-38, 16, 11.0, 0.8],
    [-40, 2, 10.5, -0.7],
    [39, 12, 11.4, 1.1],
    [38, -14, 10.0, -0.9],
    [-22, 34, 10.2, 0.8],
    [22, 34, 9.6, -0.8],
  ];

  const activePalms = isMobile ? palmPlacements.slice(0, 26) : palmPlacements;
  activePalms.forEach(([px, pz, h, lean], idx) => {
    const rotY = Math.atan2(-px, -pz) + (idx % 5) * 0.4;
    const palm = createPalmTree(geos, mats, h, lean, rotY, idx * 0.87, foliage);
    palm.position.set(px, -0.02, pz);
    landscape.add(palm);
  });

  // Sculptural layered fan-leaf tropical garden clusters (replacing smooth pillow spheres!)
  const clusterCount = isMobile ? 22 : 34;
  for (let i = 0; i < clusterCount; i++) {
    let sx = 0;
    let sz = 0;
    const ring = i % 4;
    if (ring === 0) {
      sx = (i % 2 === 0 ? 1 : -1) * (6.8 + rand() * 4.2);
      sz = 5 + rand() * 32;
    } else if (ring === 1) {
      sx = -29 + rand() * 16;
      sz = 2 + rand() * 20;
    } else if (ring === 2) {
      sx = 13 + rand() * 20;
      sz = -10 + rand() * 34;
    } else {
      sx = (rand() - 0.5) * 58;
      sz = -25 + rand() * 58;
      if (Math.abs(sx) < 18 && sz > -26 && sz < -5) sx += sx > 0 ? 20 : -20;
      if (Math.abs(sx) < 12 && sz > 18 && sz < 42) sx += sx > 0 ? 14 : -14;
    }
    const cluster = createTropicalCluster(geos, mats, 0.78 + rand() * 0.65, 500 + i * 17);
    cluster.position.set(sx, 0.0, sz);
    landscape.add(cluster);
  }

  return {
    root,
    waterMaterials,
    oceanMaterial,
    flameMaterials,
    foliage,
    curtains,
    practicalLights,
    revealGroups: { landscape, architecture, water, details },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const wm of waterMaterials) wm.dispose();
      oceanMaterial.dispose();
      for (const fm of flameMaterials) fm.dispose();
    },
  };
}
