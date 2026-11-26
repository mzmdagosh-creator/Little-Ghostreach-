import * as THREE from 'three';
import {
  AABBBox,
  DoorTrigger,
  EnemyEntity,
  EnemyKind,
  NPCEntity,
  SceneId,
} from '../types/game';
import {
  addInkOutline,
  createCelMaterial,
  getPortalVortexTexture,
  getProceduralMaterials,
  getRadialGlowTexture,
  ProceduralMaterialSet,
} from '../engine/textures';
import {
  createWindowGodRay,
  LightingRig,
  setupCastleInteriorLighting,
  setupOutdoorArenaLighting,
} from '../engine/lighting';
import {
  createChibiFarmer,
  createForestImpModel,
  createWildBoarModel,
} from '../engine/models';

export interface BuiltLevel {
  sceneId: SceneId;
  title: string;
  questText: string;
  group: THREE.Group;
  lightingRig: LightingRig;
  aabbs: AABBBox[];
  doors: DoorTrigger[];
  enemies: EnemyEntity[];
  npcs: NPCEntity[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  playerSpawn: { x: number; z: number; rotY: number };
  introPanTarget?: { x: number; y: number; z: number; duration: number };
  amberCrystalSocketMesh?: THREE.Mesh;
  amberBeamMesh?: THREE.Mesh;
  updateDynamicProps?: (time: number, dt: number) => void;
  dispose: () => void;
}

interface AnimatedBanner {
  geo: THREE.PlaneGeometry;
  baseZ: Float32Array;
  phase: number;
}

interface PortalVortexProp {
  vortexDisc: THREE.Mesh;
  magicSprites: THREE.Sprite[];
  phase: number;
}

// Helper: create a fluted medieval stone pillar with sculpted plinth & capital and optional swaying heraldic cloth banner
function addCastlePillar(
  parent: THREE.Group,
  aabbs: AABBBox[],
  mats: ProceduralMaterialSet,
  x: number,
  z: number,
  height: number = 7.2,
  banners?: AnimatedBanner[],
  bannerColor: number = 0x8c1928
) {
  const pillarGroup = new THREE.Group();
  pillarGroup.position.set(x, 0, z);

  // Molded octagonal base plinth
  const basePts = [
    new THREE.Vector2(0.76, 0),
    new THREE.Vector2(0.74, 0.35),
    new THREE.Vector2(0.62, 0.55),
    new THREE.Vector2(0.56, 0.72),
  ];
  const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 12), mats.stoneBrick);
  base.castShadow = true;
  base.receiveShadow = true;
  pillarGroup.add(base);

  // Fluted stone column shaft (custom radially grooved CylinderGeometry)
  const shaftGeo = new THREE.CylinderGeometry(0.5, 0.54, height - 1.35, 24, 8);
  const sPos = shaftGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vz = sPos.getZ(i);
    const angle = Math.atan2(vz, vx);
    // 8 deep vertical flutes carved around circumference
    const flute = 1 - Math.max(0, Math.cos(angle * 8)) * 0.09;
    sPos.setX(i, vx * flute);
    sPos.setZ(i, vz * flute);
  }
  shaftGeo.computeVertexNormals();
  const shaft = new THREE.Mesh(shaftGeo, mats.stoneBrick);
  shaft.position.y = height / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  pillarGroup.add(shaft);

  // Sculpted Gothic Capital
  const capPts = [
    new THREE.Vector2(0.52, height - 0.65),
    new THREE.Vector2(0.64, height - 0.42),
    new THREE.Vector2(0.78, height - 0.2),
    new THREE.Vector2(0.78, height),
  ];
  const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 12), mats.stoneBrick);
  cap.castShadow = true;
  pillarGroup.add(cap);

  // Swaying Heraldic Cloth Banner suspended from brass crossbar
  if (banners) {
    const bannerSide = x < 0 ? 1 : -1;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), mats.polishedBrass);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(bannerSide * 0.58, 4.95, 0);
    pillarGroup.add(rod);

    const bannerGeo = new THREE.PlaneGeometry(0.86, 2.35, 6, 14);
    // Taper bottom of banner into a medieval swallowtail / V-crest point
    const bPos = bannerGeo.attributes.position;
    const baseZ = new Float32Array(bPos.count);
    for (let i = 0; i < bPos.count; i++) {
      const bx = bPos.getX(i);
      const by = bPos.getY(i); // ranges from +1.175 at top to -1.175 at bottom
      if (by < -0.65) {
        const taper = 1 - Math.abs(bx) * 0.35;
        bPos.setY(i, by * taper);
      }
      baseZ[i] = bPos.getZ(i);
    }
    bannerGeo.computeVertexNormals();

    const bannerMat = createCelMaterial(bannerColor, {
      side: THREE.DoubleSide,
    });
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    bannerMesh.position.set(bannerSide * 0.58, 3.75, 0);
    bannerMesh.rotation.y = bannerSide * (Math.PI / 2);
    bannerMesh.castShadow = true;
    addInkOutline(bannerMesh, 1.03);
    pillarGroup.add(bannerMesh);

    banners.push({
      geo: bannerGeo,
      baseZ,
      phase: x * 0.7 + z * 0.5,
    });
  }

  parent.add(pillarGroup);

  aabbs.push({
    id: `pillar_${x}_${z}`,
    minX: x - 0.72,
    maxX: x + 0.72,
    minZ: z - 0.72,
    maxZ: z + 0.72,
  });
}

// Helper: build a pointed Gothic stone archway door with beveled ExtrudeGeometry, arched oak slab, iron straps, glowing runic frame, and swirling portal vortex
function addMedievalArchDoor(
  parent: THREE.Group,
  mats: ProceduralMaterialSet,
  options: {
    x: number;
    z: number;
    rotY: number;
    portalColor: number;
    locked: boolean;
    completed?: boolean;
    scale?: number;
    vortexList?: PortalVortexProp[];
  }
) {
  const g = new THREE.Group();
  g.position.set(options.x, 0, options.z);
  g.rotation.y = options.rotY;
  const s = options.scale ?? 1;
  g.scale.set(s, s, s);

  // 1. Pointed Gothic Stone Archway Frame (ExtrudeGeometry with bevels)
  const archOuter = new THREE.Shape();
  archOuter.moveTo(-1.72, 0);
  archOuter.lineTo(-1.72, 2.75);
  archOuter.quadraticCurveTo(-1.72, 4.25, 0, 4.85);
  archOuter.quadraticCurveTo(1.72, 4.25, 1.72, 2.75);
  archOuter.lineTo(1.72, 0);
  // Inner cutout opening
  archOuter.lineTo(1.12, 0);
  archOuter.lineTo(1.12, 2.65);
  archOuter.quadraticCurveTo(1.12, 3.72, 0, 4.18);
  archOuter.quadraticCurveTo(-1.12, 3.72, -1.12, 2.65);
  archOuter.lineTo(-1.12, 0);
  archOuter.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archOuter, {
    depth: 0.68,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  archGeo.translate(0, 0, -0.34);
  const archMesh = new THREE.Mesh(archGeo, mats.stoneBrick);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  addInkOutline(archMesh, 1.03);
  g.add(archMesh);

  // 2. Arched Heavy Dark-Oak Door Slab (ExtrudeGeometry matching Gothic arch interior)
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-1.14, 0);
  doorShape.lineTo(-1.14, 2.65);
  doorShape.quadraticCurveTo(-1.14, 3.75, 0, 4.2);
  doorShape.quadraticCurveTo(1.14, 3.75, 1.14, 2.65);
  doorShape.lineTo(1.14, 0);
  doorShape.closePath();

  const doorGeo = new THREE.ExtrudeGeometry(doorShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  doorGeo.translate(0, 0, -0.12);
  const doorSlab = new THREE.Mesh(doorGeo, mats.darkOak);
  doorSlab.castShadow = true;
  g.add(doorSlab);

  // Wrought Iron Hinge Straps & Brass Studs
  [0.85, 1.85, 2.75].forEach((hy) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.14, 0.32), mats.wroughtIron);
    strap.position.set(0, hy, 0);
    g.add(strap);

    [-0.85, -0.4, 0.4, 0.85].forEach((sx) => {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mats.polishedBrass);
      stud.position.set(sx, hy, 0.17);
      g.add(stud);
    });
  });

  // Brass Ring Door Knocker
  const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), mats.polishedBrass);
  knocker.position.set(0.45, 1.55, 0.18);
  g.add(knocker);

  // 3. Glowing Runic Inner Arch Frame (emissiveIntensity 1.9 for UnrealBloomPass)
  const runeMat = new THREE.MeshStandardMaterial({
    color: options.locked ? 0x454252 : options.portalColor,
    emissive: options.locked ? 0x15131c : options.portalColor,
    emissiveIntensity: options.locked ? 0.2 : 1.9,
    roughness: 0.2,
  });
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), runeMat);
  crest.position.set(0, 4.45, 0.42);
  addInkOutline(crest, 1.05);
  g.add(crest);

  // Glowing Runic Side Sigil Strips
  [-1.16, 1.16].forEach((rx) => {
    const runeBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.5, 0.07), runeMat);
    runeBar.position.set(rx, 1.35, 0.22);
    g.add(runeBar);
  });

  // 4. Swirling Portal Vortex & Soft Radial Magic Sprites if Unlocked
  if (!options.locked) {
    const vortexMat = new THREE.MeshBasicMaterial({
      map: getPortalVortexTexture(),
      color: options.portalColor,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const vortexDisc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24), vortexMat);
    vortexDisc.position.set(0, 2.1, 0.22);
    g.add(vortexDisc);

    const magicSprites: THREE.Sprite[] = [];
    for (let i = 0; i < 5; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: getRadialGlowTexture(),
        color: options.portalColor,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.scale.setScalar(0.35);
      sp.position.set(
        Math.cos((i / 5) * Math.PI * 2) * 0.85,
        2.1 + Math.sin((i / 5) * Math.PI * 2) * 0.95,
        0.28
      );
      g.add(sp);
      magicSprites.push(sp);
    }

    if (options.vortexList) {
      options.vortexList.push({
        vortexDisc,
        magicSprites,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const pLight = new THREE.PointLight(options.portalColor, 1.65, 7.5);
    pLight.position.set(0, 2.4, 1.1);
    g.add(pLight);
  } else {
    // Iron Portcullis Crossed Chains across Locked Doors
    [-0.24, 0.24].forEach((rotZ) => {
      const chain = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 0.38), mats.wroughtIron);
      chain.position.set(0, 1.9, 0.14);
      chain.rotation.z = rotZ;
      g.add(chain);
    });
  }

  parent.add(g);
}

// Helper: build a wooden medieval fence segment with sculpted posts and register its solid AABB
function addWoodenFence(
  parent: THREE.Group,
  aabbs: AABBBox[],
  mats: ProceduralMaterialSet,
  x: number,
  z: number,
  length: number,
  alongZ: boolean = false
) {
  const fenceGroup = new THREE.Group();
  fenceGroup.position.set(x, 0, z);
  if (alongZ) fenceGroup.rotation.y = Math.PI / 2;

  const postCount = Math.max(2, Math.floor(length / 2.2) + 1);
  const postPts = [
    new THREE.Vector2(0.16, 0),
    new THREE.Vector2(0.14, 1.18),
    new THREE.Vector2(0.01, 1.42),
  ];
  const postGeo = new THREE.LatheGeometry(postPts, 8);

  for (let i = 0; i < postCount; i++) {
    const px = -length / 2 + (i / (postCount - 1)) * length;
    const post = new THREE.Mesh(postGeo, mats.darkOak);
    post.position.set(px, 0, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    addInkOutline(post, 1.04);
    fenceGroup.add(post);
  }

  // Two horizontal rails
  [0.45, 0.98].forEach((ry) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.12), mats.darkOak);
    rail.position.set(0, ry, 0);
    rail.castShadow = true;
    addInkOutline(rail, 1.03);
    fenceGroup.add(rail);
  });

  parent.add(fenceGroup);

  const halfW = alongZ ? 0.35 : length / 2;
  const halfD = alongZ ? length / 2 : 0.35;
  aabbs.push({
    id: `fence_${x}_${z}`,
    minX: x - halfW,
    maxX: x + halfW,
    minZ: z - halfD,
    maxZ: z + 0.35,
  });
}

// Helper: build a medieval thatched farm cottage with sculpted gable roof and register its solid AABB
function addThatchedCottage(
  parent: THREE.Group,
  aabbs: AABBBox[],
  mats: ProceduralMaterialSet,
  x: number,
  z: number,
  rotY: number = 0
) {
  const cottage = new THREE.Group();
  cottage.position.set(x, 0, z);
  cottage.rotation.y = rotY;

  const plasterMat = createCelMaterial(0xe3d5bc);

  // Base stone plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.6, 3.8), mats.stoneBrick);
  plinth.position.y = 0.3;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  cottage.add(plinth);

  // Timber-framed walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.5, 3.5), plasterMat);
  walls.position.y = 1.85;
  walls.castShadow = true;
  walls.receiveShadow = true;
  addInkOutline(walls, 1.03);
  cottage.add(walls);

  // Oak timber beams
  [-2.22, 0, 2.22].forEach((bx) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.55, 3.58), mats.darkOak);
    beam.position.set(bx, 1.85, 0);
    cottage.add(beam);
  });

  // Sculpted Pitched Thatched Gable Roof (Beveled ExtrudeGeometry)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.7, 0);
  roofShape.quadraticCurveTo(-1.3, 1.4, 0, 2.35);
  roofShape.quadraticCurveTo(1.3, 1.4, 2.7, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 4.3,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -2.15);
  roofGeo.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, mats.thatchRoof);
  roof.position.y = 3.05;
  roof.castShadow = true;
  addInkOutline(roof, 1.03);
  cottage.add(roof);

  // Warm glowing cottage window (blooms via UnrealBloomPass)
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffe082,
    emissive: 0xff9a2e,
    emissiveIntensity: 1.85,
  });
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.1), winMat);
  win.position.set(1.1, 1.85, 1.76);
  cottage.add(win);

  parent.add(cottage);

  aabbs.push({
    id: `cottage_${x}_${z}`,
    minX: x - 2.45,
    maxX: x + 2.45,
    minZ: z - 2.0,
    maxZ: z + 2.0,
  });
}

// Helper: build a golden hay bale prop and register its solid AABB
function addHayBale(
  parent: THREE.Group,
  aabbs: AABBBox[],
  mats: ProceduralMaterialSet,
  x: number,
  z: number,
  rotY: number = 0
) {
  const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.15, 16), mats.thatchRoof);
  bale.rotation.z = Math.PI / 2;
  bale.rotation.y = rotY;
  bale.position.set(x, 0.65, z);
  bale.castShadow = true;
  bale.receiveShadow = true;
  addInkOutline(bale, 1.04);
  parent.add(bale);

  aabbs.push({
    id: `hay_${x}_${z}`,
    minX: x - 0.7,
    maxX: x + 0.7,
    minZ: z - 0.7,
    maxZ: z + 0.7,
  });
}

// Helper: build a stylized cel-shaded medieval orchard tree with curved TubeGeometry trunk & toon foliage clusters
function addOrchardTree(
  parent: THREE.Group,
  aabbs: AABBBox[],
  _mats: ProceduralMaterialSet,
  x: number,
  z: number
) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);

  const barkMat = createCelMaterial(0x4a2c16);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.8, 0.05),
    new THREE.Vector3(-0.06, 1.6, -0.04),
    new THREE.Vector3(0, 2.25, 0),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, 0.36, 10, false);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  addInkOutline(trunk, 1.045);
  tree.add(trunk);

  const leafMat = createCelMaterial(0x2e6329);
  const crowns = [
    { x: 0, y: 2.85, z: 0, r: 1.38 },
    { x: -0.78, y: 2.42, z: 0.35, r: 0.96 },
    { x: 0.78, y: 2.48, z: -0.35, r: 0.96 },
  ];
  crowns.forEach((c) => {
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(c.r, 2), leafMat);
    sphere.position.set(c.x, c.y, c.z);
    sphere.castShadow = true;
    addInkOutline(sphere, 1.04);
    tree.add(sphere);
  });

  // Glowing golden-red apples
  const appleMat = createCelMaterial(0xe63946, {
    emissive: 0x991111,
    emissiveIntensity: 0.4,
  });
  [
    [-0.5, 2.1, 0.82],
    [0.6, 2.2, 0.78],
    [0.1, 2.6, 1.18],
  ].forEach(([ax, ay, az]) => {
    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), appleMat);
    apple.position.set(ax, ay, az);
    addInkOutline(apple, 1.06);
    tree.add(apple);
  });

  parent.add(tree);

  aabbs.push({
    id: `tree_${x}_${z}`,
    minX: x - 0.55,
    maxX: x + 0.55,
    minZ: z - 0.55,
    maxZ: z + 0.55,
  });
}

// Helper: spawn EnemyEntity with glowing red ground telegraph strip
function createEnemyEntity(
  parent: THREE.Group,
  id: string,
  kind: EnemyKind,
  x: number,
  z: number
): EnemyEntity {
  if (kind === 'BOAR' || kind === 'ALPHA_BOAR') {
    const isAlpha = kind === 'ALPHA_BOAR';
    const model = createWildBoarModel(isAlpha);
    model.group.position.set(x, 0, z);
    parent.add(model.group);

    // Red ground telegraph strip before boar charges
    const teleGeo = new THREE.PlaneGeometry(isAlpha ? 1.85 : 1.05, isAlpha ? 8.5 : 6.5);
    teleGeo.translate(0, (isAlpha ? 8.5 : 6.5) / 2, 0);
    teleGeo.rotateX(-Math.PI / 2);
    const teleMat = new THREE.MeshBasicMaterial({
      color: 0xff2a2a,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const telegraphMesh = new THREE.Mesh(teleGeo, teleMat);
    telegraphMesh.position.set(x, 0.04, z);
    telegraphMesh.visible = false;
    parent.add(telegraphMesh);

    return {
      id,
      kind,
      name: isAlpha ? 'Ironhide Barn Alpha' : 'Feral Wild Boar',
      mesh: model.group,
      x,
      z,
      vx: 0,
      vz: 0,
      radius: isAlpha ? 1.25 : 0.7,
      hp: isAlpha ? 240 : 45,
      maxHp: isAlpha ? 240 : 45,
      speed: isAlpha ? 3.3 : 2.9,
      damage: isAlpha ? 2 : 1,
      state: 'CHASE',
      stateTimer: 1.5 + Math.random() * 1.5,
      chargeDirX: 0,
      chargeDirZ: 1,
      hitFlashTimer: 0,
      animTime: Math.random() * 10,
      telegraphMesh,
      eyeMeshes: model.eyeMeshes,
      legGroups: model.legGroups,
    };
  } else {
    // Forest Imp
    const model = createForestImpModel();
    model.group.position.set(x, 0, z);
    parent.add(model.group);

    const teleGeo = new THREE.PlaneGeometry(0.75, 4.8);
    teleGeo.translate(0, 2.4, 0);
    teleGeo.rotateX(-Math.PI / 2);
    const teleMat = new THREE.MeshBasicMaterial({
      color: 0xff5500,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const telegraphMesh = new THREE.Mesh(teleGeo, teleMat);
    telegraphMesh.position.set(x, 0.04, z);
    telegraphMesh.visible = false;
    parent.add(telegraphMesh);

    return {
      id,
      kind: 'IMP',
      name: 'Mischievous Forest Imp',
      mesh: model.group,
      x,
      z,
      vx: 0,
      vz: 0,
      radius: 0.58,
      hp: 55,
      maxHp: 55,
      speed: 3.7,
      damage: 1,
      state: 'CHASE',
      stateTimer: 1.2 + Math.random() * 1.4,
      chargeDirX: 0,
      chargeDirZ: 1,
      hitFlashTimer: 0,
      animTime: Math.random() * 10,
      telegraphMesh,
      eyeMeshes: model.eyeMeshes,
      legGroups: model.legGroups,
    };
  }
}

export function buildLevelScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  sceneId: SceneId,
  progress: {
    amberIgnited: boolean;
    door1_1Done: boolean;
    door1_2Done: boolean;
    door1_3Done: boolean;
  }
): BuiltLevel {
  const group = new THREE.Group();
  const mats = getProceduralMaterials(renderer);
  const aabbs: AABBBox[] = [];
  const doors: DoorTrigger[] = [];
  const enemies: EnemyEntity[] = [];
  const npcs: NPCEntity[] = [];
  const banners: AnimatedBanner[] = [];
  const vortexList: PortalVortexProp[] = [];

  function updateDynamicProps(time: number, _dt: number) {
    // Animate swaying heraldic cloth banners via vertex wave displacement
    banners.forEach((b) => {
      const pos = b.geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i); // +1.175 at top bar, -1.175 at bottom tip
        const distFromTop = Math.max(0, 1.175 - y);
        const wave =
          Math.sin(time * 2.8 - distFromTop * 2.4 + b.phase) * 0.11 * (distFromTop / 2.35);
        pos.setZ(i, b.baseZ[i] + wave);
      }
      pos.needsUpdate = true;
    });

    // Animate swirling portal vortexes & radial magic sprites
    vortexList.forEach((v) => {
      v.vortexDisc.rotation.z = time * 1.6 + v.phase;
      v.magicSprites.forEach((sp, idx) => {
        const angle = time * 2.1 + v.phase + (idx / v.magicSprites.length) * Math.PI * 2;
        sp.position.x = Math.cos(angle) * 0.82;
        sp.position.y = 2.1 + Math.sin(angle) * 0.98;
      });
    });
  }

  // ============================================================================
  // 1. CENTRAL CASTLE HUB (Grand Final Gate + 3 Major Wing Doors)
  // ============================================================================
  if (sceneId === 'CASTLE_HUB') {
    const lightingRig = setupCastleInteriorLighting(scene, isSoftwareGl, [
      { x: -8.2, y: 3.6, z: -10, rotY: Math.PI / 2, activeLight: true },
      { x: 8.2, y: 3.6, z: -10, rotY: -Math.PI / 2, activeLight: true },
      { x: -8.2, y: 3.6, z: 2, rotY: Math.PI / 2, activeLight: true },
      { x: 8.2, y: 3.6, z: 2, rotY: -Math.PI / 2, activeLight: true },
    ]);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 24), mats.flagstone);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const carpet = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.03, 20), mats.crimsonCarpet);
    carpet.position.set(0, 0.02, -1);
    carpet.receiveShadow = true;
    group.add(carpet);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18, 8.5, 1.2), mats.stoneBrick);
    backWall.position.set(0, 4.25, -12);
    backWall.receiveShadow = true;
    group.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8.5, 24), mats.stoneBrick);
    leftWall.position.set(-9, 4.25, 0);
    leftWall.receiveShadow = true;
    group.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8.5, 24), mats.stoneBrick);
    rightWall.position.set(9, 4.25, 0);
    rightWall.receiveShadow = true;
    group.add(rightWall);

    // Fluted stone pillars with swaying heraldic cloth banners
    [-5.2, 5.2].forEach((px) => {
      [-7, 0, 6.5].forEach((pz) => {
        addCastlePillar(group, aabbs, mats, px, pz, 7.2, banners, 0x821726);
      });
    });

    // Subtle translucent window light shafts (god rays)
    group.add(createWindowGodRay(-5.8, 4.2, -3.5, -0.38));
    group.add(createWindowGodRay(-5.8, 4.2, 3.5, -0.38));

    // Towering Pointed Gothic GRAND FINAL GATE at North End (z = -11.2)
    const grandGateGroup = new THREE.Group();
    grandGateGroup.position.set(0, 0, -11.2);

    const grandArchShape = new THREE.Shape();
    grandArchShape.moveTo(-3.2, 0);
    grandArchShape.lineTo(-3.2, 4.6);
    grandArchShape.quadraticCurveTo(-3.2, 6.8, 0, 7.6);
    grandArchShape.quadraticCurveTo(3.2, 6.8, 3.2, 4.6);
    grandArchShape.lineTo(3.2, 0);
    grandArchShape.lineTo(2.3, 0);
    grandArchShape.lineTo(2.3, 4.4);
    grandArchShape.quadraticCurveTo(2.3, 6.0, 0, 6.75);
    grandArchShape.quadraticCurveTo(-2.3, 6.0, -2.3, 4.4);
    grandArchShape.lineTo(-2.3, 0);
    grandArchShape.closePath();

    const grandArchGeo = new THREE.ExtrudeGeometry(grandArchShape, {
      depth: 0.9,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    grandArchGeo.translate(0, 0, -0.45);
    const grandArchMesh = new THREE.Mesh(grandArchGeo, mats.stoneBrick);
    grandArchMesh.castShadow = true;
    addInkOutline(grandArchMesh, 1.03);
    grandGateGroup.add(grandArchMesh);

    const gateLeaves = new THREE.Mesh(new THREE.BoxGeometry(4.8, 6.7, 0.55), mats.darkOak);
    gateLeaves.position.y = 3.35;
    gateLeaves.castShadow = true;
    grandGateGroup.add(gateLeaves);

    // Iron portcullis bars & brass studs on Grand Final Gate
    [-1.6, -0.8, 0, 0.8, 1.6].forEach((bx) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 6.4, 8), mats.wroughtIron);
      bar.position.set(bx, 3.2, 0.32);
      grandGateGroup.add(bar);
    });

    // 3 Crystal Sockets (Amber, Emerald, Sapphire) on the Grand Final Gate (emissiveIntensity 2.3 when ignited)
    let amberCrystalSocketMesh: THREE.Mesh | undefined;
    const sockets = [
      { name: 'Amber', x: -1.4, active: progress.amberIgnited, color: 0xffa600, offColor: 0x38280b },
      { name: 'Emerald', x: 0, active: false, color: 0x10b981, offColor: 0x0b3322 },
      { name: 'Sapphire', x: 1.4, active: false, color: 0x3b82f6, offColor: 0x0f2547 },
    ];
    sockets.forEach((s) => {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.3, 16), mats.polishedBrass);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s.x, 5.15, 0.38);
      grandGateGroup.add(ring);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: s.active ? s.color : s.offColor,
        emissive: s.active ? s.color : s.offColor,
        emissiveIntensity: s.active ? 2.3 : 0.25,
        roughness: 0.15,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat);
      crystal.position.set(s.x, 5.15, 0.58);
      addInkOutline(crystal, 1.05);
      grandGateGroup.add(crystal);

      if (s.name === 'Amber') {
        amberCrystalSocketMesh = crystal;
      }
      if (s.active) {
        const cLight = new THREE.PointLight(s.color, 2.0, 8);
        cLight.position.set(s.x, 5.15, 1.2);
        grandGateGroup.add(cLight);
      }
    });

    group.add(grandGateGroup);
    aabbs.push({
      id: 'grand_final_gate',
      minX: -3.2,
      maxX: 3.2,
      minZ: -11.8,
      maxZ: -10.5,
    });

    doors.push({
      id: 'grand_gate',
      label: 'Grand Final Gate',
      subtitle: progress.amberIgnited
        ? '1 / 3 Crystal Seals Ignited (Amber Active · Emerald & Sapphire Sealed)'
        : 'Sealed by 3 Dark Crystal Sockets (Amber, Emerald, Sapphire)',
      x: 0,
      z: -9.8,
      radius: 2.3,
      locked: true,
      lockedMessage: progress.amberIgnited
        ? 'The Amber Seal blazes brightly! Wing 2 (Emerald) & Wing 3 (Sapphire) await in the next chapters.'
        : 'Ignite the Amber Crystal in Wing 1 (Farmland Wing) on the West wall first!',
      portalColor: 0xc084fc,
    });

    // WING 1 DOOR: Farmland Wing (West Wall — Active!)
    addMedievalArchDoor(group, mats, {
      x: -8.35,
      z: -3.5,
      rotY: Math.PI / 2,
      portalColor: 0xffaa2b,
      locked: false,
      completed: progress.amberIgnited,
      vortexList,
    });
    doors.push({
      id: 'wing_1_door',
      label: 'Wing 1 · Farmland Wing',
      subtitle: progress.amberIgnited ? 'Amber Seal Ignited (Replayable)' : 'Active Quest · Ignite the Amber Crystal',
      x: -7.5,
      z: -3.5,
      radius: 2.1,
      targetScene: 'WING1_CORRIDOR',
      locked: false,
      completed: progress.amberIgnited,
      portalColor: 0xffaa2b,
    });

    // WING 2 DOOR: Whispering Woods (East Wall North — Previewed as Locked)
    addMedievalArchDoor(group, mats, {
      x: 8.35,
      z: -5.2,
      rotY: -Math.PI / 2,
      portalColor: 0x10b981,
      locked: true,
      vortexList,
    });
    doors.push({
      id: 'wing_2_door',
      label: 'Wing 2 · Whispering Woods',
      subtitle: 'Emerald Crystal Seal (Locked Wing)',
      x: 7.5,
      z: -5.2,
      radius: 2.0,
      locked: true,
      lockedMessage: 'Sealed by ancient briars — Whispering Woods Wing unlocks in the next expansion.',
      portalColor: 0x10b981,
    });

    // WING 3 DOOR: Stone Bastion (East Wall South — Previewed as Locked)
    addMedievalArchDoor(group, mats, {
      x: 8.35,
      z: 3.5,
      rotY: -Math.PI / 2,
      portalColor: 0x3b82f6,
      locked: true,
      vortexList,
    });
    doors.push({
      id: 'wing_3_door',
      label: 'Wing 3 · Stone Bastion',
      subtitle: 'Sapphire Crystal Seal (Locked Wing)',
      x: 7.5,
      z: 3.5,
      radius: 2.0,
      locked: true,
      lockedMessage: 'Barred by iron portcullis — Stone Bastion Wing unlocks in a future chapter.',
      portalColor: 0x3b82f6,
    });

    scene.add(group);

    return {
      sceneId,
      title: 'Central Castle Sanctuary',
      questText: progress.amberIgnited
        ? 'Amber Crystal Ignited! Explore the Sanctuary or revisit Wing 1.'
        : 'Enter Wing 1 (Farmland Wing) on the left wall to ignite the Amber Seal.',
      group,
      lightingRig,
      aabbs,
      doors,
      enemies,
      npcs,
      bounds: { minX: -8.1, maxX: 8.1, minZ: -10.8, maxZ: 10.5 },
      playerSpawn: { x: 0, z: 6.5, rotY: Math.PI },
      amberCrystalSocketMesh,
      updateDynamicProps,
      dispose() {
        scene.remove(group);
        scene.remove(lightingRig.group);
      },
    };
  }

  // ============================================================================
  // 2. WING 1 CORRIDOR (Farmland Gallery -> Doors 1-1, 1-2, 1-3 + Return Hub)
  // ============================================================================
  if (sceneId === 'WING1_CORRIDOR') {
    const lightingRig = setupCastleInteriorLighting(scene, isSoftwareGl, [
      { x: -7, y: 3.4, z: -5.3, rotY: 0, activeLight: true },
      { x: 0, y: 3.4, z: -5.3, rotY: 0, activeLight: true },
      { x: 7, y: 3.4, z: -5.3, rotY: 0, activeLight: true },
    ]);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), mats.flagstone);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const carpet = new THREE.Mesh(new THREE.BoxGeometry(20, 0.03, 2.8), mats.crimsonCarpet);
    carpet.position.set(0, 0.02, 0.4);
    carpet.receiveShadow = true;
    group.add(carpet);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(24, 8, 1.2), mats.stoneBrick);
    northWall.position.set(0, 4, -6);
    northWall.receiveShadow = true;
    group.add(northWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8, 12), mats.stoneBrick);
    westWall.position.set(-12, 4, 0);
    group.add(westWall);

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8, 12), mats.stoneBrick);
    eastWall.position.set(12, 4, 0);
    group.add(eastWall);

    // Fluted pillars with golden-amber banners between mission doors
    [-3.8, 3.8].forEach((px) => {
      addCastlePillar(group, aabbs, mats, px, -3.6, 7.2, banners, 0xb45309);
    });

    // Door 1-1: The Boar Raid
    addMedievalArchDoor(group, mats, {
      x: -7.5,
      z: -5.3,
      rotY: 0,
      portalColor: 0xffb703,
      locked: false,
      completed: progress.door1_1Done,
      vortexList,
    });
    doors.push({
      id: 'door_1_1',
      label: 'Door 1-1 · The Boar Raid',
      subtitle: progress.door1_1Done ? 'Completed · Spirit Pitchfork Claimed' : 'Defeat 5 Wild Boars · Reward: Spirit Pitchfork',
      x: -7.5,
      z: -4.2,
      radius: 2.0,
      targetScene: 'DOOR_1_1',
      locked: false,
      completed: progress.door1_1Done,
      portalColor: 0xffb703,
    });

    // Door 1-2: The Orchard Ambush
    addMedievalArchDoor(group, mats, {
      x: 0,
      z: -5.3,
      rotY: 0,
      portalColor: 0x38bdf8,
      locked: false,
      completed: progress.door1_2Done,
      vortexList,
    });
    doors.push({
      id: 'door_1_2',
      label: 'Door 1-2 · The Orchard Ambush',
      subtitle: progress.door1_2Done ? 'Completed · Wind-Stride Charm Claimed' : 'Defeat 6 Forest Imps · Reward: Wind-Stride Charm',
      x: 0,
      z: -4.2,
      radius: 2.0,
      targetScene: 'DOOR_1_2',
      locked: false,
      completed: progress.door1_2Done,
      portalColor: 0x38bdf8,
    });

    // Door 1-3: The Barn Alpha
    addMedievalArchDoor(group, mats, {
      x: 7.5,
      z: -5.3,
      rotY: 0,
      portalColor: 0xf97316,
      locked: false,
      completed: progress.door1_3Done,
      vortexList,
    });
    doors.push({
      id: 'door_1_3',
      label: 'Door 1-3 · The Barn Alpha',
      subtitle: progress.door1_3Done
        ? 'Completed · Golden Heart Vessel & Amber Seal Ignited'
        : 'Mini-Boss: Giant Armored Boar · Ignites Amber Seal',
      x: 7.5,
      z: -4.2,
      radius: 2.0,
      targetScene: 'DOOR_1_3',
      locked: false,
      completed: progress.door1_3Done,
      portalColor: 0xf97316,
    });

    // Return Portal to Central Castle Hall
    addMedievalArchDoor(group, mats, {
      x: 11.3,
      z: 1.5,
      rotY: -Math.PI / 2,
      portalColor: 0x6beeff,
      locked: false,
      vortexList,
    });
    doors.push({
      id: 'return_hub',
      label: 'Central Castle Hall',
      subtitle: 'Return to Grand Final Gate Sanctuary',
      x: 10.2,
      z: 1.5,
      radius: 2.0,
      targetScene: 'CASTLE_HUB',
      locked: false,
      portalColor: 0x6beeff,
    });

    scene.add(group);

    return {
      sceneId,
      title: 'Wing 1 · Farmland Corridor',
      questText: !progress.door1_1Done
        ? 'Enter Door 1-1 (The Boar Raid) on the left to aid the besieged farmstead.'
        : !progress.door1_2Done
        ? 'Enter Door 1-2 (The Orchard Ambush) in the center to clear the Forest Imps.'
        : !progress.door1_3Done
        ? 'Enter Door 1-3 (The Barn Alpha) on the right to defeat the Giant Armored Boar!'
        : 'All 3 Farmland Doors cleared! Return to the Central Castle Hall.',
      group,
      lightingRig,
      aabbs,
      doors,
      enemies,
      npcs,
      bounds: { minX: -11.0, maxX: 11.0, minZ: -5.0, maxZ: 5.0 },
      playerSpawn: { x: 8.5, z: 1.5, rotY: -Math.PI / 2 },
      updateDynamicProps,
      dispose() {
        scene.remove(group);
        scene.remove(lightingRig.group);
      },
    };
  }

  // ============================================================================
  // 3. DOOR 1-1: THE BOAR RAID (Medieval Thatched Farmstead + Panicked Farmer + 5 Wild Boars)
  // ============================================================================
  if (sceneId === 'DOOR_1_1') {
    const lightingRig = setupOutdoorArenaLighting(scene, isSoftwareGl, 'GOLDEN_HOUR', [
      { x: -3.5, y: 2.2, z: -8.5, rotY: 0 },
      { x: 3.5, y: 2.2, z: -8.5, rotY: 0 },
    ]);

    const outerMeadow = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mats.meadowGrass);
    outerMeadow.rotation.x = -Math.PI / 2;
    outerMeadow.receiveShadow = true;
    group.add(outerMeadow);

    const dirtYard = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), mats.dirtPath);
    dirtYard.rotation.x = -Math.PI / 2;
    dirtYard.position.y = 0.02;
    dirtYard.receiveShadow = true;
    group.add(dirtYard);

    addThatchedCottage(group, aabbs, mats, -5.8, -8.8, 0.15);

    addWoodenFence(group, aabbs, mats, 4.5, -9.5, 11, false);
    addWoodenFence(group, aabbs, mats, -11.2, 0, 18, true);
    addWoodenFence(group, aabbs, mats, 11.2, 0, 18, true);
    addWoodenFence(group, aabbs, mats, -6.5, 9.8, 8, false);
    addWoodenFence(group, aabbs, mats, 6.5, 9.8, 8, false);

    addHayBale(group, aabbs, mats, -4.5, -2.2, 0.4);
    addHayBale(group, aabbs, mats, 5.2, -3.5, -0.3);
    addHayBale(group, aabbs, mats, -5.5, 3.8, 0.8);

    const farmerMesh = createChibiFarmer();
    farmerMesh.position.set(-1.5, 0, -7.2);
    group.add(farmerMesh);
    npcs.push({
      id: 'farmer_barley',
      name: 'Farmer Barley',
      mesh: farmerMesh,
      x: -1.5,
      z: -7.2,
      radius: 0.72,
      speech: 'Help, little spirit! Five feral tusked boars raided my wheat pens—use your Ectoplasm Pulse!',
    });

    const boarCoords: Array<[number, number]> = [
      [-6.2, -4.5],
      [6.4, -5.0],
      [-2.5, -1.2],
      [3.8, 0.5],
      [0.4, -4.2],
    ];
    boarCoords.forEach(([bx, bz], idx) => {
      enemies.push(createEnemyEntity(group, `boar_1_1_${idx}`, 'BOAR', bx, bz));
    });

    addMedievalArchDoor(group, mats, {
      x: 0,
      z: 9.8,
      rotY: Math.PI,
      portalColor: 0xffb703,
      locked: false,
      vortexList,
    });
    doors.push({
      id: 'exit_1_1',
      label: 'Return to Farmland Corridor',
      subtitle: 'Wing 1 Sanctuary Gallery',
      x: 0,
      z: 8.6,
      radius: 2.0,
      targetScene: 'WING1_CORRIDOR',
      locked: true,
      lockedMessage: 'Defeat all 5 charging Wild Boars first to secure the farmstead!',
      portalColor: 0xffb703,
    });

    scene.add(group);

    return {
      sceneId,
      title: 'Door 1-1 · The Boar Raid',
      questText: 'Defeat 5 charging Wild Boars (0 / 5) to rescue Farmer Barley!',
      group,
      lightingRig,
      aabbs,
      doors,
      enemies,
      npcs,
      bounds: { minX: -10.4, maxX: 10.4, minZ: -9.0, maxZ: 9.0 },
      playerSpawn: { x: 0, z: 6.8, rotY: Math.PI },
      introPanTarget: { x: -1.5, y: 1.2, z: -7.2, duration: 1.5 },
      updateDynamicProps,
      dispose() {
        scene.remove(group);
        scene.remove(lightingRig.group);
      },
    };
  }

  // ============================================================================
  // 4. DOOR 1-2: THE ORCHARD AMBUSH (Torchlit Medieval Orchard + 6 Forest Imps)
  // ============================================================================
  if (sceneId === 'DOOR_1_2') {
    const lightingRig = setupOutdoorArenaLighting(scene, isSoftwareGl, 'DUSK_ORCHARD', [
      { x: -6.5, y: 1.6, z: -6.5, rotY: Math.PI / 4 },
      { x: 6.5, y: 1.6, z: -6.5, rotY: -Math.PI / 4 },
      { x: -6.5, y: 1.6, z: 4.5, rotY: (Math.PI * 3) / 4 },
      { x: 6.5, y: 1.6, z: 4.5, rotY: -(Math.PI * 3) / 4 },
    ]);

    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mats.meadowGrass);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.receiveShadow = true;
    group.add(outerGround);

    const path = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 20), mats.dirtPath);
    path.rotation.x = -Math.PI / 2;
    path.position.y = 0.02;
    path.receiveShadow = true;
    group.add(path);

    addWoodenFence(group, aabbs, mats, 0, -10.5, 22, false);
    addWoodenFence(group, aabbs, mats, -11.5, 0, 20, true);
    addWoodenFence(group, aabbs, mats, 11.5, 0, 20, true);

    const treeCoords: Array<[number, number]> = [
      [-5.2, -5.0],
      [5.2, -5.0],
      [-5.5, 1.2],
      [5.5, 1.2],
      [-9.5, -8.5],
      [9.5, -8.5],
    ];
    treeCoords.forEach(([tx, tz]) => {
      addOrchardTree(group, aabbs, mats, tx, tz);
    });

    const impCoords: Array<[number, number]> = [
      [-7.2, -6.5],
      [7.2, -6.5],
      [-2.5, -4.5],
      [2.5, -4.5],
      [-7.5, -1.2],
      [7.5, -1.2],
    ];
    impCoords.forEach(([ix, iz], idx) => {
      enemies.push(createEnemyEntity(group, `imp_1_2_${idx}`, 'IMP', ix, iz));
    });

    addMedievalArchDoor(group, mats, {
      x: 0,
      z: 9.8,
      rotY: Math.PI,
      portalColor: 0x38bdf8,
      locked: false,
      vortexList,
    });
    doors.push({
      id: 'exit_1_2',
      label: 'Return to Farmland Corridor',
      subtitle: 'Wing 1 Sanctuary Gallery',
      x: 0,
      z: 8.6,
      radius: 2.0,
      targetScene: 'WING1_CORRIDOR',
      locked: true,
      lockedMessage: 'Defeat all 6 mischievous Forest Imps first!',
      portalColor: 0x38bdf8,
    });

    scene.add(group);

    return {
      sceneId,
      title: 'Door 1-2 · The Orchard Ambush',
      questText: 'Defeat 6 mischievous Forest Imps (0 / 6) lurking among the torchlit trees!',
      group,
      lightingRig,
      aabbs,
      doors,
      enemies,
      npcs,
      bounds: { minX: -10.6, maxX: 10.6, minZ: -9.6, maxZ: 9.0 },
      playerSpawn: { x: 0, z: 6.8, rotY: Math.PI },
      updateDynamicProps,
      dispose() {
        scene.remove(group);
        scene.remove(lightingRig.group);
      },
    };
  }

  // ============================================================================
  // 5. DOOR 1-3: THE BARN ALPHA (Mini-Boss Arena: Giant Armored Boar + Amber Seal Shrine)
  // ============================================================================
  const lightingRig = setupOutdoorArenaLighting(scene, isSoftwareGl, 'GOLDEN_HOUR', [
    { x: -8.5, y: 2.5, z: -8.5, rotY: Math.PI / 4 },
    { x: 8.5, y: 2.5, z: -8.5, rotY: -Math.PI / 4 },
    { x: -8.5, y: 2.5, z: 2.5, rotY: Math.PI / 2 },
    { x: 8.5, y: 2.5, z: 2.5, rotY: -Math.PI / 2 },
  ]);

  const outerMeadow = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mats.meadowGrass);
  outerMeadow.rotation.x = -Math.PI / 2;
  outerMeadow.receiveShadow = true;
  group.add(outerMeadow);

  const barnFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), mats.dirtPath);
  barnFloor.rotation.x = -Math.PI / 2;
  barnFloor.position.y = 0.02;
  barnFloor.receiveShadow = true;
  group.add(barnFloor);

  addWoodenFence(group, aabbs, mats, 0, -10.8, 22, false);
  addWoodenFence(group, aabbs, mats, -11.5, 0, 21, true);
  addWoodenFence(group, aabbs, mats, 11.5, 0, 21, true);
  addHayBale(group, aabbs, mats, -7.8, -6.5, 0.3);
  addHayBale(group, aabbs, mats, 7.8, -6.5, -0.3);

  // Amber Seal Altar Shrine at North end of the Barn Arena (ignites beam on victory!)
  const shrineGroup = new THREE.Group();
  shrineGroup.position.set(0, 0, -9.2);
  const shrineBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.9, 12), mats.stoneBrick);
  shrineBase.position.y = 0.45;
  addInkOutline(shrineBase, 1.04);
  shrineGroup.add(shrineBase);

  const amberCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff8800,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const amberShrineGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), amberCrystalMat);
  amberShrineGem.position.y = 1.65;
  addInkOutline(amberShrineGem, 1.05);
  shrineGroup.add(amberShrineGem);

  // Skyward Amber Ignition Beam (Hidden until Boss defeated)
  const beamGeo = new THREE.CylinderGeometry(0.35, 0.85, 26, 16);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
  });
  const amberBeamMesh = new THREE.Mesh(beamGeo, beamMat);
  amberBeamMesh.position.set(0, 13, -9.2);
  amberBeamMesh.visible = false;
  group.add(amberBeamMesh);

  group.add(shrineGroup);
  aabbs.push({
    id: 'amber_shrine',
    minX: -1.5,
    maxX: 1.5,
    minZ: -10.5,
    maxZ: -7.8,
  });

  // Spawn Mini-Boss: Giant Armored Boar ("Ironhide Barn Alpha")
  enemies.push(createEnemyEntity(group, 'boss_alpha_boar', 'ALPHA_BOAR', 0, -2.5));

  addMedievalArchDoor(group, mats, {
    x: 0,
    z: 9.8,
    rotY: Math.PI,
    portalColor: 0xf97316,
    locked: false,
    vortexList,
  });
  doors.push({
    id: 'exit_1_3',
    label: 'Return to Central Castle Hall',
    subtitle: 'Witness the Ignited Amber Crystal Seal',
    x: 0,
    z: 8.6,
    radius: 2.0,
    targetScene: 'CASTLE_HUB',
    locked: true,
    lockedMessage: 'Defeat the Ironhide Barn Alpha mini-boss first!',
    portalColor: 0xf97316,
  });

  scene.add(group);

  return {
    sceneId,
    title: 'Door 1-3 · The Barn Alpha',
    questText: 'Defeat the Giant Armored Boar (Ironhide Barn Alpha) to ignite the Amber Seal!',
    group,
    lightingRig,
    aabbs,
    doors,
    enemies,
    npcs,
    bounds: { minX: -10.5, maxX: 10.5, minZ: -9.8, maxZ: 9.0 },
    playerSpawn: { x: 0, z: 6.8, rotY: Math.PI },
    amberCrystalSocketMesh: amberShrineGem,
    amberBeamMesh,
    updateDynamicProps,
    dispose() {
      scene.remove(group);
      scene.remove(lightingRig.group);
    },
  };
}
