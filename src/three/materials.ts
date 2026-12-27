import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';

export interface ResortMaterials {
  travertine: THREE.MeshStandardMaterial;
  travertineWarm: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  walnutDark: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  linen: THREE.MeshStandardMaterial;
  linenSheer: THREE.MeshStandardMaterial;
  linenTaupe: THREE.MeshStandardMaterial;
  poolTile: THREE.MeshStandardMaterial;
  brass: THREE.MeshPhysicalMaterial;
  bronze: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  ceramicIvory: THREE.MeshStandardMaterial;
  ceramicTeal: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  terrain: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  foliageDeep: THREE.MeshStandardMaterial;
  foliageLight: THREE.MeshStandardMaterial;
  pendantGlow: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  charcoalStone: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createResortMaterials(
  tex: ProceduralTexturePack,
  isSoftwareGl: boolean,
): ResortMaterials {
  const travertine = new THREE.MeshStandardMaterial({
    color: '#e6dccb',
    map: tex.travertineMap,
    bumpMap: tex.travertineBump,
    bumpScale: 0.025,
    roughnessMap: tex.travertineRough,
    roughness: 0.86,
    metalness: 0.02,
  });

  const travertineWarm = new THREE.MeshStandardMaterial({
    color: '#d8cbb5',
    map: tex.travertineMap,
    bumpMap: tex.travertineBump,
    bumpScale: 0.03,
    roughnessMap: tex.travertineRough,
    roughness: 0.9,
    metalness: 0.02,
  });

  const plaster = new THREE.MeshStandardMaterial({
    color: '#f5f0e6',
    map: tex.plasterMap,
    bumpMap: tex.plasterBump,
    bumpScale: 0.015,
    roughness: 0.92,
    metalness: 0.0,
  });

  const walnut = new THREE.MeshStandardMaterial({
    color: '#c99b74',
    map: tex.walnutMap,
    bumpMap: tex.walnutBump,
    bumpScale: 0.035,
    roughnessMap: tex.walnutRough,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const walnutDark = new THREE.MeshStandardMaterial({
    color: '#91674a',
    map: tex.walnutMap,
    bumpMap: tex.walnutBump,
    bumpScale: 0.04,
    roughnessMap: tex.walnutRough,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: '#d0c6b7',
    map: tex.concreteMap,
    bumpMap: tex.concreteBump,
    bumpScale: 0.02,
    roughness: 0.88,
    metalness: 0.03,
  });

  const linen = new THREE.MeshStandardMaterial({
    color: '#f3efe5',
    map: tex.linenMap,
    bumpMap: tex.linenBump,
    bumpScale: 0.012,
    roughness: 0.94,
    metalness: 0.0,
  });

  const linenSheer = new THREE.MeshStandardMaterial({
    color: '#f7f3eb',
    map: tex.linenMap,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const linenTaupe = new THREE.MeshStandardMaterial({
    color: '#cfc4b3',
    map: tex.linenMap,
    bumpMap: tex.linenBump,
    bumpScale: 0.015,
    roughness: 0.94,
    metalness: 0.0,
  });

  const poolTile = new THREE.MeshStandardMaterial({
    color: '#1b645c',
    map: tex.poolTileMap,
    roughnessMap: tex.poolTileRough,
    roughness: 0.25,
    metalness: 0.08,
  });

  const brass = new THREE.MeshPhysicalMaterial({
    color: '#c9a660',
    map: tex.brassMap,
    roughnessMap: tex.brassRough,
    roughness: 0.26,
    metalness: 0.92,
    anisotropy: 0.7,
    envMapIntensity: 1.35,
  });

  const bronze = new THREE.MeshStandardMaterial({
    color: '#4a3d33',
    roughness: 0.42,
    metalness: 0.78,
    envMapIntensity: 1.0,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: '#d9eae6',
    roughness: 0.06,
    metalness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.9,
    ior: 1.5,
    thickness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.4,
    depthWrite: false,
  });

  const ceramicIvory = new THREE.MeshStandardMaterial({
    color: '#ede7da',
    roughness: 0.42,
    metalness: 0.02,
  });

  const ceramicTeal = new THREE.MeshStandardMaterial({
    color: '#1a4f47',
    roughness: 0.28,
    metalness: 0.06,
  });

  const terracotta = new THREE.MeshStandardMaterial({
    color: '#8f6c53',
    roughness: 0.9,
    metalness: 0.0,
  });

  const terrain = new THREE.MeshStandardMaterial({
    color: '#6b8059',
    map: tex.terrainMap,
    bumpMap: tex.terrainBump,
    bumpScale: 0.08,
    roughness: 0.96,
    metalness: 0.0,
  });

  const bark = new THREE.MeshStandardMaterial({
    color: '#625243',
    bumpMap: tex.walnutBump,
    bumpScale: 0.06,
    roughness: 0.95,
    metalness: 0.0,
  });

  const palmFrond = new THREE.MeshStandardMaterial({
    color: '#728d62',
    map: tex.palmFrondMap,
    alphaMap: tex.palmFrondAlpha,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.02,
  });

  const foliageDeep = new THREE.MeshStandardMaterial({
    color: '#3f593b',
    roughness: 0.76,
    metalness: 0.02,
  });

  const foliageLight = new THREE.MeshStandardMaterial({
    color: '#5f7b4f',
    roughness: 0.72,
    metalness: 0.02,
  });

  const pendantGlow = new THREE.MeshStandardMaterial({
    color: '#fff1d1',
    emissive: '#ffb95e',
    emissiveIntensity: 1.55,
    roughness: 0.18,
    metalness: 0.0,
    transparent: true,
    opacity: 0.94,
  });

  const lanternGlow = new THREE.MeshStandardMaterial({
    color: '#ffebd0',
    emissive: '#ffaa4a',
    emissiveIntensity: 1.25,
    roughness: 0.3,
    metalness: 0.0,
  });

  const charcoalStone = new THREE.MeshStandardMaterial({
    color: '#3d3934',
    bumpMap: tex.concreteBump,
    bumpScale: 0.03,
    roughness: 0.88,
    metalness: 0.08,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: tex.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });

  const all: THREE.Material[] = [
    travertine,
    travertineWarm,
    plaster,
    walnut,
    walnutDark,
    concrete,
    linen,
    linenSheer,
    linenTaupe,
    poolTile,
    brass,
    bronze,
    glass,
    ceramicIvory,
    ceramicTeal,
    terracotta,
    terrain,
    bark,
    palmFrond,
    foliageDeep,
    foliageLight,
    pendantGlow,
    lanternGlow,
    charcoalStone,
    contactShadow,
  ];

  return {
    travertine,
    travertineWarm,
    plaster,
    walnut,
    walnutDark,
    concrete,
    linen,
    linenSheer,
    linenTaupe,
    poolTile,
    brass,
    bronze,
    glass,
    ceramicIvory,
    ceramicTeal,
    terracotta,
    terrain,
    bark,
    palmFrond,
    foliageDeep,
    foliageLight,
    pendantGlow,
    lanternGlow,
    charcoalStone,
    contactShadow,
    dispose: () => {
      for (const m of all) m.dispose();
    },
  };
}
