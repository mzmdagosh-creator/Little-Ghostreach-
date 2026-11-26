import * as THREE from 'three';
import { CutsceneShot } from '../types/game';
import { createChibiGhostHero, createChibiHumanHero, createWickedWitch, WickedWitchModel } from '../engine/models';
import { addInkOutline, getProceduralMaterials, getRadialGlowTexture } from '../engine/textures';
import { setupCastleInteriorLighting, LightingRig } from '../engine/lighting';

export const INTRO_CUTSCENE_SHOTS: CutsceneShot[] = [
  {
    index: 0,
    title: 'Shot 1 · Moonlit Road',
    speaker: 'Young Squire Robin',
    speakerRole: 'HERO',
    text: 'The silver moon rises over Ghostreach Keep... Yet a strange violet mist coils along the ancient cobblestone road ahead.',
    camPos: [-3.5, 2.6, 7.2],
    camLook: [0, 1.3, 0],
  },
  {
    index: 1,
    title: 'Shot 2 · Witch’s Ambush',
    speaker: 'Morgath the Wicked Witch',
    speakerRole: 'WITCH',
    text: 'Foolish mortal squire! Did you truly think you could approach my dread citadel uninvited? Tremble before the night!',
    camPos: [3.4, 2.5, 4.2],
    camLook: [0.4, 1.5, -1.2],
  },
  {
    index: 2,
    title: 'Shot 3 · The Curse',
    speaker: 'Morgath the Wicked Witch',
    speakerRole: 'WITCH',
    text: 'By the rune of Obsidian Shadow, I sever flesh from spirit! Remain trapped forever as a wandering phantom while I rule Ghostreach!',
    camPos: [-2.8, 3.3, 3.8],
    camLook: [0, 1.2, -0.8],
  },
  {
    index: 3,
    title: 'Shot 4 · Transformation',
    speaker: 'Ghost Squire Robin',
    speakerRole: 'HERO',
    text: 'Gasp—my hands! I have become a spirit of pale ectoplasm... and she vanished behind the castle gates in a burst of dark smoke!',
    camPos: [0, 2.1, 3.7],
    camLook: [0, 1.25, 0.3],
  },
  {
    index: 4,
    title: 'Shot 5 · Castle Sanctuary',
    speaker: 'Voice of the Sanctuary',
    speakerRole: 'SANCTUARY',
    text: 'Brave little spirit: clear the Wing Doors, ignite the Amber, Emerald, and Sapphire seals on the Grand Final Gate, and confront the Witch beyond to reclaim your body!',
    camPos: [0, 4.2, -3.5],
    camLook: [0, 3.0, -15.5],
  },
];

export interface CutsceneStage {
  group: THREE.Group;
  lightingRig: LightingRig;
  setShot: (shotIndex: number) => { triggerShake: boolean; triggerBlastAudio: boolean };
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

export function buildIntroCutsceneStage(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): CutsceneStage {
  const group = new THREE.Group();
  const mats = getProceduralMaterials(renderer);

  // Lighting rig for both moonlit road (z > -4) and castle hall (z < -4)
  const lightingRig = setupCastleInteriorLighting(scene, isSoftwareGl, [
    { x: -5.5, y: 3.5, z: -8, rotY: Math.PI / 2, activeLight: true },
    { x: 5.5, y: 3.5, z: -8, rotY: -Math.PI / 2, activeLight: true },
    { x: -5.5, y: 3.5, z: -14, rotY: Math.PI / 2, activeLight: true },
    { x: 5.5, y: 3.5, z: -14, rotY: -Math.PI / 2, activeLight: true },
  ]);

  // 1. Moonlit Road Zone (Around z = -3 to +6)
  const roadFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), mats.dirtPath);
  roadFloor.rotation.x = -Math.PI / 2;
  roadFloor.position.set(0, 0, 1.5);
  roadFloor.receiveShadow = true;
  group.add(roadFloor);

  // Cobblestone path strip
  const cobbleStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 14), mats.flagstone);
  cobbleStrip.position.set(0, 0.025, 1.5);
  cobbleStrip.receiveShadow = true;
  group.add(cobbleStrip);

  // Soft radial-gradient violet mist sprites along the road
  const mistSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 8; i++) {
    const spMat = new THREE.SpriteMaterial({
      map: getRadialGlowTexture(),
      color: 0xa855f7,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(spMat);
    const angle = (i / 8) * Math.PI * 2;
    sp.position.set(Math.cos(angle) * 2.8, 0.45 + (i % 3) * 0.25, Math.sin(angle) * 2.8);
    sp.scale.set(2.4, 1.4, 1);
    group.add(sp);
    mistSprites.push(sp);
  }

  // 2. Castle Hall & Towering Pointed Gothic Grand Final Gate (For Shot 5 & Castle Silhouette backdrop)
  const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(14, 18), mats.flagstone);
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(0, 0.01, -11);
  hallFloor.receiveShadow = true;
  group.add(hallFloor);

  const runner = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.03, 16), mats.crimsonCarpet);
  runner.position.set(0, 0.025, -11);
  runner.receiveShadow = true;
  group.add(runner);

  // Side walls & columns
  [-6, 6].forEach((wx) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.5, 18), mats.stoneBrick);
    wall.position.set(wx, 3.75, -11);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  });

  // Back wall with Pointed Gothic Grand Final Gate
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(13, 8.5, 1.2), mats.stoneBrick);
  backWall.position.set(0, 4.25, -17.5);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Pointed Gothic Stone Archway (ExtrudeGeometry with bevels)
  const archShape = new THREE.Shape();
  archShape.moveTo(-2.8, 0);
  archShape.lineTo(-2.8, 4.5);
  archShape.quadraticCurveTo(-2.8, 6.6, 0, 7.3);
  archShape.quadraticCurveTo(2.8, 6.6, 2.8, 4.5);
  archShape.lineTo(2.8, 0);
  archShape.lineTo(2.1, 0);
  archShape.lineTo(2.1, 4.3);
  archShape.quadraticCurveTo(2.1, 5.9, 0, 6.5);
  archShape.quadraticCurveTo(-2.1, 5.9, -2.1, 4.3);
  archShape.lineTo(-2.1, 0);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.7,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  archGeo.translate(0, 0, -0.35);
  const gothicArch = new THREE.Mesh(archGeo, mats.stoneBrick);
  gothicArch.position.set(0, 0, -16.75);
  addInkOutline(gothicArch, 1.03);
  group.add(gothicArch);

  const gateSlab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 6.4, 0.45), mats.darkOak);
  gateSlab.position.set(0, 3.2, -16.85);
  group.add(gateSlab);

  const ironBands = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.24, 0.55), mats.wroughtIron);
  ironBands.position.set(0, 4.2, -16.8);
  group.add(ironBands);

  // 3 Dark Crystal Sockets (Amber, Emerald, Sapphire) on the Grand Final Gate
  const socketColors = [0xffa600, 0x10b981, 0x3b82f6];
  socketColors.forEach((col, idx) => {
    const xOffset = (idx - 1) * 1.25;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.25, 12), mats.polishedBrass);
    ped.position.set(xOffset, 5.1, -16.5);
    ped.rotation.x = Math.PI / 2;
    group.add(ped);

    const gemMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), gemMat);
    gem.position.set(xOffset, 5.1, -16.35);
    addInkOutline(gem, 1.05);
    group.add(gem);
  });

  // 3. Actors: Chibi Human Hero (with expression swapping), Chibi Ghost Hero, Wicked Witch
  const humanHero = createChibiHumanHero();
  humanHero.group.position.set(0, 0, 0.6);
  humanHero.group.rotation.y = Math.PI; // Facing castle/witch
  group.add(humanHero.group);

  const ghostHero = createChibiGhostHero();
  ghostHero.group.position.set(0, 0, 0.6);
  ghostHero.group.rotation.y = 0; // Facing camera in Shot 4
  ghostHero.group.visible = false;
  group.add(ghostHero.group);

  const witch: WickedWitchModel = createWickedWitch();
  witch.group.position.set(0, 0.4, -2.2);
  witch.group.visible = false;
  group.add(witch.group);

  // 4. Special VFX: Purple Rune Circle, Blooming Violet Curse Beam, Cyan Spirit Flame Sprites
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 256;
  runeCanvas.height = 256;
  const rctx = runeCanvas.getContext('2d')!;
  rctx.strokeStyle = '#e879f9';
  rctx.lineWidth = 7;
  rctx.beginPath();
  rctx.arc(128, 128, 108, 0, Math.PI * 2);
  rctx.stroke();
  rctx.beginPath();
  rctx.arc(128, 128, 82, 0, Math.PI * 2);
  rctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a1 = (i * Math.PI) / 3;
    const a2 = ((i + 2) * Math.PI) / 3;
    rctx.beginPath();
    rctx.moveTo(128 + Math.cos(a1) * 105, 128 + Math.sin(a1) * 105);
    rctx.lineTo(128 + Math.cos(a2) * 105, 128 + Math.sin(a2) * 105);
    rctx.stroke();
  }
  const runeTex = new THREE.CanvasTexture(runeCanvas);
  runeTex.colorSpace = THREE.SRGBColorSpace;

  const runeCircle = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({
      map: runeTex,
      color: 0xf0abfc,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  runeCircle.rotation.x = -Math.PI / 2;
  runeCircle.position.set(0, 0.06, 0.6);
  runeCircle.visible = false;
  group.add(runeCircle);

  // Blooming Violet Curse Beam between Witch Staff and Hero (emissiveIntensity 2.4 for UnrealBloomPass)
  const beamGeo = new THREE.CylinderGeometry(0.14, 0.24, 2.8, 12);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0xf0abfc,
    emissive: 0xd946ef,
    emissiveIntensity: 2.4,
    transparent: true,
    opacity: 0.9,
  });
  const curseBeam = new THREE.Mesh(beamGeo, beamMat);
  curseBeam.position.set(0.25, 1.3, -0.8);
  curseBeam.visible = false;
  group.add(curseBeam);

  // Cyan Spirit Flame Radial Sprites (Shot 4 Transformation)
  const flameRing = new THREE.Group();
  flameRing.position.set(0, 0.2, 0.6);
  flameRing.visible = false;
  for (let i = 0; i < 10; i++) {
    const fMat = new THREE.SpriteMaterial({
      map: getRadialGlowTexture(),
      color: i % 2 === 0 ? 0x6beeff : 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const f = new THREE.Sprite(fMat);
    const angle = (i / 10) * Math.PI * 2;
    f.position.set(Math.cos(angle) * 0.78, 0.55 + (i % 2) * 0.25, Math.sin(angle) * 0.78);
    f.scale.set(0.75, 1.15, 1);
    flameRing.add(f);
  }
  group.add(flameRing);

  const curseLight = new THREE.PointLight(0xc84bff, 0, 12);
  curseLight.position.set(0, 2.2, -0.5);
  group.add(curseLight);

  scene.add(group);

  let currentShot = 0;

  function setShot(shotIndex: number): { triggerShake: boolean; triggerBlastAudio: boolean } {
    currentShot = shotIndex;
    let triggerShake = false;
    let triggerBlastAudio = false;

    if (shotIndex === 0) {
      // Shot 1: Moonlit Road (Normal curious face)
      humanHero.group.visible = true;
      humanHero.setExpression('normal');
      ghostHero.group.visible = false;
      witch.group.visible = false;
      runeCircle.visible = false;
      curseBeam.visible = false;
      flameRing.visible = false;
      curseLight.intensity = 0.6;
    } else if (shotIndex === 1) {
      // Shot 2: Witch's Ambush (Hero shocked, Witch angry smirk)
      humanHero.group.visible = true;
      humanHero.setExpression('shocked');
      ghostHero.group.visible = false;
      witch.group.visible = true;
      witch.setExpression('angry');
      runeCircle.visible = false;
      curseBeam.visible = false;
      flameRing.visible = false;
      curseLight.intensity = 2.8;
      triggerShake = true;
    } else if (shotIndex === 2) {
      // Shot 3: The Curse (Hero shocked in rune beam)
      humanHero.group.visible = true;
      humanHero.setExpression('shocked');
      ghostHero.group.visible = false;
      witch.group.visible = true;
      witch.setExpression('angry');
      runeCircle.visible = true;
      runeCircle.scale.set(0.2, 0.2, 0.2);
      curseBeam.visible = true;
      flameRing.visible = false;
      curseLight.intensity = 4.2;
      triggerShake = true;
      triggerBlastAudio = true;
    } else if (shotIndex === 3) {
      // Shot 4: Transformation (Ghost Hero shocked expression!)
      humanHero.group.visible = false;
      ghostHero.group.visible = true;
      ghostHero.setExpression('shocked');
      witch.group.visible = false;
      runeCircle.visible = true;
      curseBeam.visible = false;
      flameRing.visible = true;
      curseLight.color.setHex(0x56cfe1);
      curseLight.intensity = 2.4;
      triggerShake = true;
    } else if (shotIndex === 4) {
      // Shot 5: Castle Sanctuary (Ghost Hero determined/normal facing the Grand Final Gate)
      humanHero.group.visible = false;
      ghostHero.group.visible = true;
      ghostHero.setExpression('normal');
      ghostHero.group.position.set(0, 0, -6.5);
      ghostHero.group.rotation.y = Math.PI;
      witch.group.visible = false;
      runeCircle.visible = false;
      curseBeam.visible = false;
      flameRing.visible = false;
      curseLight.intensity = 0;
    }

    return { triggerShake, triggerBlastAudio };
  }

  return {
    group,
    lightingRig,
    setShot,
    update(time: number, dt: number) {
      lightingRig.update(time, dt);
      witch.update(time);
      ghostHero.update(time, dt, currentShot === 0, 0);

      // Gentle walk bob in Shot 1
      if (currentShot === 0) {
        humanHero.group.position.y = Math.abs(Math.sin(time * 5)) * 0.08;
      } else {
        humanHero.group.position.y = 0;
      }

      // Drift mist sprites
      mistSprites.forEach((sp, idx) => {
        const angle = time * 0.35 + (idx / mistSprites.length) * Math.PI * 2;
        sp.position.x = Math.cos(angle) * 2.8;
        sp.position.z = Math.sin(angle) * 2.8;
      });

      // Expand & rotate rune circle in Shot 3 & 4
      if (runeCircle.visible) {
        runeCircle.rotation.z = time * 1.4;
        const s = THREE.MathUtils.lerp(runeCircle.scale.x, 1.15, Math.min(1, dt * 4));
        runeCircle.scale.set(s, s, s);
      }

      // Pulse curse beam
      if (curseBeam.visible) {
        const pulse = 0.8 + Math.sin(time * 25) * 0.35;
        curseBeam.scale.set(pulse, 1, pulse);
      }

      // Swirl cyan transformation flame sprites
      if (flameRing.visible) {
        flameRing.rotation.y = time * 2.8;
      }
    },
    dispose() {
      scene.remove(group);
      scene.remove(lightingRig.group);
    },
  };
}
