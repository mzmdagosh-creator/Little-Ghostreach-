import * as THREE from 'three';
import { WeaponId } from '../types/game';
import {
  addInkOutline,
  ChibiCharacterPalette,
  ChibiExpression,
  createCelMaterial,
  getChibiFaceTexture,
  getRadialGlowTexture,
} from './textures';

export interface ChibiGhostHeroModel {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  tailMesh: THREE.Mesh;
  auraMesh: THREE.Mesh;
  weaponMount: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  wispSprites: THREE.Sprite[];
  playerLight: THREE.PointLight;
  setEquippedWeapon: (id: WeaponId) => void;
  setExpression: (expr: ChibiExpression) => void;
  update: (time: number, dt: number, isMoving: boolean, attackProgress: number) => void;
}

export interface WickedWitchModel {
  group: THREE.Group;
  staffCrystal: THREE.Mesh;
  setExpression: (expr: ChibiExpression) => void;
  update: (time: number) => void;
}

function addContactShadow(parent: THREE.Group, radius: number = 0.72) {
  const shadowGeo = new THREE.CircleGeometry(radius, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x05030a,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.02;
  parent.add(shadow);
}

// Helper: creates a sculpted chibi head mesh with a painted 512x512 face texture + dark ink outline
function createPaintedChibiHead(
  palette: ChibiCharacterPalette,
  initialExpression: ChibiExpression,
  headRadius: number,
  options: {
    emissive?: number;
    emissiveIntensity?: number;
  } = {}
): {
  headMesh: THREE.Mesh;
  headMat: THREE.MeshToonMaterial;
  setExpression: (expr: ChibiExpression) => void;
} {
  const headGeo = new THREE.SphereGeometry(headRadius, 24, 24);
  // Rotate geometry so UV (0.5, 0.5) faces directly forward along +Z
  headGeo.rotateY(-Math.PI / 2);

  const headMat = createCelMaterial(0xffffff, {
    map: getChibiFaceTexture(palette, initialExpression),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });

  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.castShadow = true;
  addInkOutline(headMesh, 1.045);

  return {
    headMesh,
    headMat,
    setExpression(expr: ChibiExpression) {
      const tex = getChibiFaceTexture(palette, expr);
      if (headMat.map !== tex) {
        headMat.map = tex;
        headMat.needsUpdate = true;
      }
    },
  };
}

// Helper: creates a LatheGeometry cloak/skirt with scalloped or tattered sine-wave bottom hem displacement
function createScallopedLatheCloak(
  points: THREE.Vector2[],
  segments: number,
  scallopCount: number,
  scallopAmp: number,
  yThreshold: number
): THREE.LatheGeometry {
  const geo = new THREE.LatheGeometry(points, segments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < yThreshold) {
      const angle = Math.atan2(z, x);
      const wave = Math.sin(angle * scallopCount) * scallopAmp;
      const radialFlare = 1 + Math.cos(angle * scallopCount) * 0.06;
      pos.setXYZ(i, x * radialFlare, y + wave, z * radialFlare);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Build Sculpted Beveled 3D Weapon Models (ExtrudeGeometry + LatheGeometry + Toon/Metallic sheen)
function createWeaponModels(): Record<WeaponId, THREE.Group> {
  const handleMat = createCelMaterial(0x4f321b);
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf0b94a,
    roughness: 0.2,
    metalness: 0.92,
  });
  const cyanBladeMat = createCelMaterial(0x88f5ff, {
    emissive: 0x2cd5ff,
    emissiveIntensity: 1.9, // Blooms in UnrealBloomPass
  });

  // 1: Ectoplasm Pulse Scepter (Sculpted Lathe shaft + beveled Extrude crescent guard + glowing crystal core)
  const w1 = new THREE.Group();
  const scepterPts = [
    new THREE.Vector2(0.02, 0),
    new THREE.Vector2(0.045, 0.08),
    new THREE.Vector2(0.032, 0.42),
    new THREE.Vector2(0.055, 0.72),
  ];
  const wandShaft = new THREE.Mesh(new THREE.LatheGeometry(scepterPts, 12), handleMat);
  wandShaft.position.y = -0.35;
  wandShaft.castShadow = true;
  addInkOutline(wandShaft, 1.05);
  w1.add(wandShaft);

  // Beveled crescent cradle via ExtrudeGeometry
  const crescentShape = new THREE.Shape();
  crescentShape.absarc(0, 0, 0.16, -Math.PI * 0.15, Math.PI * 1.15, false);
  crescentShape.absarc(0, 0.03, 0.11, Math.PI * 1.1, -Math.PI * 0.1, true);
  const crescentGeo = new THREE.ExtrudeGeometry(crescentShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  crescentGeo.center();
  const cradle = new THREE.Mesh(crescentGeo, brassMat);
  cradle.position.y = 0.42;
  cradle.rotation.z = Math.PI;
  addInkOutline(cradle, 1.05);
  w1.add(cradle);

  const pulseOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), cyanBladeMat);
  pulseOrb.position.y = 0.48;
  addInkOutline(pulseOrb, 1.05);
  w1.add(pulseOrb);

  // 2: Spirit Pitchfork (Sculpted shaft + beveled ExtrudeGeometry trident head with curved prongs & crossguard)
  const w2 = new THREE.Group();
  const forkShaftPts = [
    new THREE.Vector2(0.02, 0),
    new THREE.Vector2(0.042, 0.12),
    new THREE.Vector2(0.036, 1.18),
    new THREE.Vector2(0.06, 1.28),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(forkShaftPts, 12), handleMat);
  shaft.position.y = -0.58;
  shaft.castShadow = true;
  addInkOutline(shaft, 1.05);
  w2.add(shaft);

  // Sculpted Brass Crossguard (ExtrudeGeometry)
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.26, 0);
  guardShape.quadraticCurveTo(-0.15, -0.06, 0, -0.04);
  guardShape.quadraticCurveTo(0.15, -0.06, 0.26, 0);
  guardShape.lineTo(0.22, 0.08);
  guardShape.quadraticCurveTo(0, 0.03, -0.22, 0.08);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  guardGeo.center();
  const guardMesh = new THREE.Mesh(guardGeo, brassMat);
  guardMesh.position.y = 0.66;
  addInkOutline(guardMesh, 1.045);
  w2.add(guardMesh);

  // Beveled ExtrudeGeometry Trident / Pitchfork Head with curved outer prongs and barbed center spear
  const tridentShape = new THREE.Shape();
  tridentShape.moveTo(-0.04, 0);
  tridentShape.lineTo(-0.18, 0.04);
  tridentShape.quadraticCurveTo(-0.24, 0.22, -0.17, 0.44);
  tridentShape.lineTo(-0.13, 0.38);
  tridentShape.quadraticCurveTo(-0.16, 0.2, -0.11, 0.1);
  tridentShape.lineTo(-0.035, 0.1);
  // Center spear tine
  tridentShape.lineTo(-0.045, 0.38);
  tridentShape.lineTo(0, 0.52);
  tridentShape.lineTo(0.045, 0.38);
  tridentShape.lineTo(0.035, 0.1);
  // Right curved prong
  tridentShape.lineTo(0.11, 0.1);
  tridentShape.quadraticCurveTo(0.16, 0.2, 0.13, 0.38);
  tridentShape.lineTo(0.17, 0.44);
  tridentShape.quadraticCurveTo(0.24, 0.22, 0.18, 0.04);
  tridentShape.lineTo(0.04, 0);
  tridentShape.closePath();

  const tridentGeo = new THREE.ExtrudeGeometry(tridentShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  tridentGeo.translate(0, 0, -0.0175);
  const tridentHead = new THREE.Mesh(tridentGeo, cyanBladeMat);
  tridentHead.position.y = 0.68;
  addInkOutline(tridentHead, 1.045);
  w2.add(tridentHead);

  const w3 = w1.clone();
  const w4 = w2.clone();
  const w5 = w1.clone();

  return { 1: w1, 2: w2, 3: w3, 4: w4, 5: w5 };
}

// build curving tapered tail geometry around a dynamic sine wave
function buildCurvedGhostTailGeo(wavePhase: number, isMoving: boolean): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const segs = 7;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = Math.sin(wavePhase - t * 3.4) * (0.04 + t * 0.16);
    const y = 0.22 - t * 0.44;
    const z = -t * (isMoving ? 0.45 : 0.24);
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 16, 0.24, 12, false);
  // Taper tube radius smoothly from waist down to a fine wisp tip
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((0.22 - y) / 0.48, 0, 1);
    const taper = Math.max(0.04, 1 - Math.pow(t, 0.85));
    const centerOnCurve = curve.getPoint(t);
    const dx = pos.getX(i) - centerOnCurve.x;
    const dz = pos.getZ(i) - centerOnCurve.z;
    pos.setX(i, centerOnCurve.x + dx * taper);
    pos.setZ(i, centerOnCurve.z + dz * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

// 1. Chibi Ghost Hero (Sculpted Scalloped Lathe Cloak + TubeGeometry Tail + Painted 512x512 Face + Ink Outlines)
export function createChibiGhostHero(): ChibiGhostHeroModel {
  const group = new THREE.Group();
  addContactShadow(group, 0.78);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.55;
  group.add(bodyGroup);

  const spiritWhiteMat = createCelMaterial(0xdffaff, {
    emissive: 0x3ec8e8,
    emissiveIntensity: 0.75,
  });

  const cloakRoyalMat = createCelMaterial(0x234975, {
    emissive: 0x0d2340,
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf2be4b,
    roughness: 0.22,
    metalness: 0.92,
  });

  // Flowing medieval hooded cloak with scalloped/tattered bottom hem using LatheGeometry + sine wave displacement
  const cloakProfile = [
    new THREE.Vector2(0.49, 0.14),
    new THREE.Vector2(0.43, 0.34),
    new THREE.Vector2(0.36, 0.62),
    new THREE.Vector2(0.27, 0.84),
  ];
  const cloakGeo = createScallopedLatheCloak(cloakProfile, 28, 9, 0.065, 0.26);
  const cloakMesh = new THREE.Mesh(cloakGeo, cloakRoyalMat);
  cloakMesh.castShadow = true;
  addInkOutline(cloakMesh, 1.045);
  bodyGroup.add(cloakMesh);

  // Mantle shoulder capelet with gold clasp
  const mantleProfile = [
    new THREE.Vector2(0.42, 0.58),
    new THREE.Vector2(0.35, 0.74),
    new THREE.Vector2(0.25, 0.86),
  ];
  const mantleGeo = createScallopedLatheCloak(mantleProfile, 24, 7, 0.03, 0.64);
  const mantleMat = createCelMaterial(0x1a3559, { side: THREE.DoubleSide });
  const mantleMesh = new THREE.Mesh(mantleGeo, mantleMat);
  addInkOutline(mantleMesh, 1.045);
  bodyGroup.add(mantleMesh);

  // Golden heraldic brooch clasp at chest
  const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldTrimMat);
  brooch.position.set(0, 0.74, 0.32);
  addInkOutline(brooch, 1.06);
  bodyGroup.add(brooch);

  // Cute sculpted ghostly hands/sleeves
  [-1, 1].forEach((side) => {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.28, 0.72, 0.02),
      new THREE.Vector3(side * 0.42, 0.56, 0.08),
      new THREE.Vector3(side * 0.46, 0.44, 0.14),
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 10, 0.085, 10, false);
    const arm = new THREE.Mesh(armGeo, spiritWhiteMat);
    arm.castShadow = true;
    addInkOutline(arm, 1.05);
    bodyGroup.add(arm);
  });

  // Painted Chibi Ghost Head (NO sphere eyeballs!)
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.12;
  bodyGroup.add(headGroup);

  const paintedFace = createPaintedChibiHead('GHOST', 'normal', 0.41, {
    emissive: 0x2299bb,
    emissiveIntensity: 0.45,
  });
  headGroup.add(paintedFace.headMesh);

  // Flowing Curved Medieval Spectral Hood (TubeGeometry + sculpted cowl)
  const hoodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0.02),
    new THREE.Vector3(0, 0.34, -0.08),
    new THREE.Vector3(0, 0.52, -0.34),
    new THREE.Vector3(0, 0.42, -0.58),
  ]);
  const hoodGeo = new THREE.TubeGeometry(hoodCurve, 16, 0.43, 16, false);
  const pos = hoodGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z < -0.15) {
      const t = THREE.MathUtils.clamp((-z - 0.15) / 0.48, 0, 1);
      const scale = Math.max(0.06, 1 - t * 0.92);
      pos.setX(i, pos.getX(i) * scale);
      pos.setY(i, pos.getY(i) * (1 - t * 0.35));
    }
  }
  hoodGeo.computeVertexNormals();
  const hoodMesh = new THREE.Mesh(hoodGeo, cloakRoyalMat);
  hoodMesh.castShadow = true;
  addInkOutline(hoodMesh, 1.045);
  headGroup.add(hoodMesh);

  // Sculpted ghostly bangs peaking from under the hood
  [-0.14, 0, 0.14].forEach((hx, idx) => {
    const bangCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hx, 0.35, 0.25),
      new THREE.Vector3(hx * 1.1, 0.24, 0.39),
      new THREE.Vector3(hx * 0.9 + (idx - 1) * 0.04, 0.12, 0.41),
    ]);
    const bangGeo = new THREE.TubeGeometry(bangCurve, 8, 0.048, 8, false);
    const bang = new THREE.Mesh(bangGeo, spiritWhiteMat);
    addInkOutline(bang, 1.05);
    headGroup.add(bang);
  });

  // Smoothly curving animated wispy tail using TubeGeometry
  const tailGeo = buildCurvedGhostTailGeo(0, false);
  const tailMesh = new THREE.Mesh(tailGeo, spiritWhiteMat);
  addInkOutline(tailMesh, 1.045);
  bodyGroup.add(tailMesh);

  // Translucent glowing spirit outer veil (Blooms gently via UnrealBloomPass)
  const veilProfile = [
    new THREE.Vector2(0.68, -0.15),
    new THREE.Vector2(0.62, 0.45),
    new THREE.Vector2(0.55, 1.15),
    new THREE.Vector2(0.01, 1.62),
  ];
  const veilGeo = createScallopedLatheCloak(veilProfile, 20, 6, 0.08, 0.1);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x6beeff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const auraMesh = new THREE.Mesh(veilGeo, auraMat);
  bodyGroup.add(auraMesh);

  // Floating 3D equipped weapon beside the chibi ghost
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.68, 0.62, 0.18);
  bodyGroup.add(weaponMount);

  const weaponMeshes = createWeaponModels();
  (Object.keys(weaponMeshes) as unknown as WeaponId[]).forEach((k) => {
    const wm = weaponMeshes[k];
    wm.visible = Number(k) === 1;
    weaponMount.add(wm);
  });

  // Trailing soft circular radial-gradient wisp sprites (NO spheres!)
  const wispSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 5; i++) {
    const wMat = new THREE.SpriteMaterial({
      map: getRadialGlowTexture(),
      color: i % 2 === 0 ? 0x8ef5ff : 0x38d8ff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const w = new THREE.Sprite(wMat);
    w.scale.setScalar(0.32 - i * 0.035);
    group.add(w);
    wispSprites.push(w);
  }

  // Soft cyan PointLight (#6beeff, intensity 1.35, distance 9.5)
  const playerLight = new THREE.PointLight(0x6beeff, 1.35, 9.5, 1.4);
  playerLight.position.set(0, 1.45, 0);
  group.add(playerLight);

  let tailTimer = 0;

  return {
    group,
    bodyGroup,
    tailMesh,
    auraMesh,
    weaponMount,
    weaponMeshes,
    wispSprites,
    playerLight,
    setEquippedWeapon(id: WeaponId) {
      (Object.keys(weaponMeshes) as unknown as WeaponId[]).forEach((k) => {
        weaponMeshes[k].visible = Number(k) === id;
      });
    },
    setExpression(expr: ChibiExpression) {
      paintedFace.setExpression(expr);
    },
    update(time: number, dt: number, isMoving: boolean, attackProgress: number) {
      const hoverSpeed = isMoving ? 6.5 : 3.2;
      bodyGroup.position.y = 0.55 + Math.sin(time * hoverSpeed) * 0.09;
      bodyGroup.rotation.x = isMoving ? 0.14 : 0.03;

      // Smoothly update curving TubeGeometry wispy tail
      tailTimer += dt;
      if (tailTimer > 0.03) {
        tailTimer = 0;
        const newTailGeo = buildCurvedGhostTailGeo(time * 5.8, isMoving);
        tailMesh.geometry.dispose();
        tailMesh.geometry = newTailGeo;
        const outlineChild = tailMesh.getObjectByName('ink_outline') as THREE.Mesh | undefined;
        if (outlineChild) {
          outlineChild.geometry = newTailGeo;
        }
      }

      // Pulse translucent spirit veil
      const s = 1 + Math.sin(time * 4) * 0.045;
      auraMesh.scale.set(s, s, s);
      auraMesh.rotation.y = time * 0.6;

      // Orbit soft radial wisp sprites
      wispSprites.forEach((w, idx) => {
        const angle = time * 2.4 + idx * ((Math.PI * 2) / wispSprites.length);
        w.position.set(
          Math.cos(angle) * 0.64,
          0.45 + Math.sin(time * 3.8 + idx) * 0.25,
          Math.sin(angle) * 0.64
        );
      });

      // Weapon float & attack swing/thrust animation
      if (attackProgress > 0) {
        const swing = Math.sin(attackProgress * Math.PI);
        weaponMount.position.set(0.68 - swing * 0.35, 0.62, 0.18 + swing * 0.78);
        weaponMount.rotation.x = swing * 1.18;
        weaponMount.rotation.z = -swing * 0.45;
      } else {
        weaponMount.position.set(0.68, 0.62 + Math.sin(time * 4.2) * 0.06, 0.18);
        weaponMount.rotation.set(0.15, 0, 0);
      }
    },
  };
}

// 2. Chibi Human Hero (For Intro Cutscene Shots 1-3 before transformation, with swappable expressions)
export function createChibiHumanHero(): {
  group: THREE.Group;
  setExpression: (expr: ChibiExpression) => void;
} {
  const group = new THREE.Group();
  addContactShadow(group, 0.72);

  const tunicMat = createCelMaterial(0x2b598a);
  const leatherMat = createCelMaterial(0x4f301a);
  const hairMat = createCelMaterial(0x5c3616);

  // Sculpted boots / legs
  [-0.14, 0.14].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 8, 10), leatherMat);
    leg.position.set(lx, 0.2, 0);
    leg.castShadow = true;
    addInkOutline(leg, 1.05);
    group.add(leg);
  });

  // Flared medieval squire tunic (LatheGeometry)
  const tunicPts = [
    new THREE.Vector2(0.39, 0.32),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.29, 0.92),
  ];
  const torso = new THREE.Mesh(
    createScallopedLatheCloak(tunicPts, 20, 8, 0.025, 0.4),
    tunicMat
  );
  torso.castShadow = true;
  addInkOutline(torso, 1.045);
  group.add(torso);

  // Leather belt
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.09, 16), leatherMat);
  belt.position.y = 0.54;
  addInkOutline(belt, 1.045);
  group.add(belt);

  // Painted Chibi Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.24;
  group.add(headGroup);

  const paintedFace = createPaintedChibiHead('HUMAN', 'normal', 0.39);
  headGroup.add(paintedFace.headMesh);

  // Sculpted hair cap + curved TubeGeometry anime hair locks
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.41, 18, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.rotation.x = -0.22;
  addInkOutline(hairCap, 1.045);
  headGroup.add(hairCap);

  [-0.18, -0.06, 0.07, 0.19].forEach((hx, i) => {
    const lockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hx, 0.32, 0.22),
      new THREE.Vector3(hx * 1.1, 0.22, 0.38),
      new THREE.Vector3(hx + (i - 1.5) * 0.03, 0.09, 0.39),
    ]);
    const lockGeo = new THREE.TubeGeometry(lockCurve, 8, 0.052, 8, false);
    const lock = new THREE.Mesh(lockGeo, hairMat);
    addInkOutline(lock, 1.05);
    headGroup.add(lock);
  });

  return {
    group,
    setExpression: paintedFace.setExpression,
  };
}

// 3. Wicked Witch Model (Flared LatheGeometry Cloak, Crooked TubeGeometry Hat, Glowing Painted Eyes, Twisted Staff)
export function createWickedWitch(): WickedWitchModel {
  const group = new THREE.Group();
  addContactShadow(group, 0.88);

  const robeOuterMat = createCelMaterial(0x28123d, { side: THREE.DoubleSide });
  const robeInnerMat = createCelMaterial(0x4c1d73, { side: THREE.DoubleSide });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xebb344,
    roughness: 0.22,
    metalness: 0.92,
  });

  // Flared layered dark-purple medieval cloak using LatheGeometry with scalloped hem
  const lowerRobePts = [
    new THREE.Vector2(0.72, 0.06),
    new THREE.Vector2(0.54, 0.42),
    new THREE.Vector2(0.38, 0.82),
    new THREE.Vector2(0.28, 1.12),
  ];
  const lowerRobeGeo = createScallopedLatheCloak(lowerRobePts, 28, 10, 0.055, 0.2);
  const lowerRobe = new THREE.Mesh(lowerRobeGeo, robeOuterMat);
  lowerRobe.castShadow = true;
  addInkOutline(lowerRobe, 1.045);
  group.add(lowerRobe);

  // Upper flared mantle cape
  const upperCapePts = [
    new THREE.Vector2(0.52, 0.72),
    new THREE.Vector2(0.39, 0.96),
    new THREE.Vector2(0.27, 1.18),
  ];
  const upperCapeGeo = createScallopedLatheCloak(upperCapePts, 24, 8, 0.04, 0.8);
  const upperRobe = new THREE.Mesh(upperCapeGeo, robeInnerMat);
  upperRobe.castShadow = true;
  addInkOutline(upperRobe, 1.045);
  group.add(upperRobe);

  // High Queen-like Gothic Collar
  const collarPts = [
    new THREE.Vector2(0.26, 1.14),
    new THREE.Vector2(0.38, 1.32),
    new THREE.Vector2(0.44, 1.44),
  ];
  const collar = new THREE.Mesh(new THREE.LatheGeometry(collarPts, 18), robeOuterMat);
  addInkOutline(collar, 1.045);
  group.add(collar);

  // Painted Chibi Witch Head with glowing violet eyes under the brim
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.46;
  group.add(headGroup);

  const paintedFace = createPaintedChibiHead('WITCH', 'angry', 0.38, {
    emissive: 0x7a1ec4,
    emissiveIntensity: 0.45,
  });
  headGroup.add(paintedFace.headMesh);

  // Crooked Bent Pointed Witch Hat (Wide Lathe brim + gold buckle + curved TubeGeometry tip)
  const hatGroup = new THREE.Group();
  hatGroup.position.y = 0.25;
  headGroup.add(hatGroup);

  const brimPts = [
    new THREE.Vector2(0.36, 0.02),
    new THREE.Vector2(0.62, 0.0),
    new THREE.Vector2(0.84, -0.05),
    new THREE.Vector2(0.88, -0.02),
  ];
  const brim = new THREE.Mesh(
    createScallopedLatheCloak(brimPts, 24, 6, 0.025, 0.05),
    robeOuterMat
  );
  brim.castShadow = true;
  addInkOutline(brim, 1.045);
  hatGroup.add(brim);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.13, 18), robeInnerMat);
  hatBand.position.y = 0.07;
  addInkOutline(hatBand, 1.045);
  hatGroup.add(hatBand);

  // Beveled gold buckle
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.06), brassMat);
  buckle.position.set(0, 0.08, 0.4);
  addInkOutline(buckle, 1.05);
  hatGroup.add(buckle);

  // Crooked bent pointed hat cone via TubeGeometry
  const hatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.05, 0),
    new THREE.Vector3(0, 0.38, -0.03),
    new THREE.Vector3(0.08, 0.68, -0.18),
    new THREE.Vector3(0.18, 0.58, -0.46),
  ]);
  const hatConeGeo = new THREE.TubeGeometry(hatCurve, 18, 0.39, 16, false);
  const hPos = hatConeGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const distAlong = THREE.MathUtils.clamp((y + Math.max(0, -z)) / 1.05, 0, 1);
    const taper = Math.max(0.03, 1 - Math.pow(distAlong, 0.82));
    hPos.setX(i, hPos.getX(i) * taper);
    hPos.setZ(i, z * taper - distAlong * 0.24);
  }
  hatConeGeo.computeVertexNormals();
  const hatCone = new THREE.Mesh(hatConeGeo, robeOuterMat);
  hatCone.castShadow = true;
  addInkOutline(hatCone, 1.045);
  hatGroup.add(hatCone);

  // Twisted Gnarled Staff (TubeGeometry) topped with an orbiting glowing crystal
  const staffGroup = new THREE.Group();
  staffGroup.position.set(0.6, 0.85, 0.22);
  group.add(staffGroup);

  const woodMat = createCelMaterial(0x361e12);
  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.78, 0),
    new THREE.Vector3(0.04, -0.25, 0.03),
    new THREE.Vector3(-0.05, 0.28, -0.02),
    new THREE.Vector3(0.06, 0.68, 0.04),
    new THREE.Vector3(-0.12, 0.92, 0),
    new THREE.Vector3(0.02, 1.08, 0),
  ]);
  const staffGeo = new THREE.TubeGeometry(staffCurve, 24, 0.045, 10, false);
  const staffMesh = new THREE.Mesh(staffGeo, woodMat);
  staffMesh.castShadow = true;
  addInkOutline(staffMesh, 1.05);
  staffGroup.add(staffMesh);

  // Glowing Violet Crystal (emissiveIntensity 2.2 for UnrealBloomPass)
  const crystalMat = createCelMaterial(0xe580ff, {
    emissive: 0xb829ff,
    emissiveIntensity: 2.2,
  });
  const staffCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), crystalMat);
  staffCrystal.position.set(0, 0.92, 0);
  addInkOutline(staffCrystal, 1.05);
  staffGroup.add(staffCrystal);

  return {
    group,
    staffCrystal,
    setExpression: paintedFace.setExpression,
    update(time: number) {
      group.position.y = Math.sin(time * 2.6) * 0.08;
      staffCrystal.rotation.y = time * 3.4;
      staffCrystal.rotation.x = time * 1.9;
      staffCrystal.position.x = Math.cos(time * 3.2) * 0.04;
      staffCrystal.position.z = Math.sin(time * 3.2) * 0.04;
    },
  };
}

// 4. Chibi Medieval Farmer NPC (Sculpted Wide-Brim Straw Hat, Layered Tunic, Painted Chibi Face)
export function createChibiFarmer(): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, 0.72);

  const shirtMat = createCelMaterial(0x9e7648);
  const overallMat = createCelMaterial(0x3a5734, { side: THREE.DoubleSide });
  const strawMat = createCelMaterial(0xe3bb5b, { side: THREE.DoubleSide });
  const bandMat = createCelMaterial(0x7c1926);

  // Layered Farmer Tunic (LatheGeometry)
  const tunicPts = [
    new THREE.Vector2(0.42, 0.12),
    new THREE.Vector2(0.36, 0.45),
    new THREE.Vector2(0.31, 0.82),
  ];
  const torso = new THREE.Mesh(
    createScallopedLatheCloak(tunicPts, 20, 8, 0.02, 0.22),
    overallMat
  );
  torso.castShadow = true;
  addInkOutline(torso, 1.045);
  group.add(torso);

  // Waving arms
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 8, 8), shirtMat);
    arm.position.set(side * 0.43, 0.68, 0);
    arm.rotation.z = side * 0.65;
    addInkOutline(arm, 1.05);
    group.add(arm);
  });

  // Painted Chibi Head (Shocked expression while boars raid, or cheerful)
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.1;
  group.add(headGroup);

  const paintedFace = createPaintedChibiHead('FARMER', 'shocked', 0.38);
  headGroup.add(paintedFace.headMesh);

  // Sculpted Wide-Brim Straw Hat (LatheGeometry)
  const strawPts = [
    new THREE.Vector2(0.01, 0.52),
    new THREE.Vector2(0.32, 0.48),
    new THREE.Vector2(0.38, 0.28),
    new THREE.Vector2(0.72, 0.22),
    new THREE.Vector2(0.76, 0.25),
  ];
  const strawHat = new THREE.Mesh(
    createScallopedLatheCloak(strawPts, 24, 12, 0.015, 0.26),
    strawMat
  );
  strawHat.castShadow = true;
  addInkOutline(strawHat, 1.045);
  headGroup.add(strawHat);

  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.39, 0.08, 18), bandMat);
  ribbon.position.y = 0.31;
  addInkOutline(ribbon, 1.045);
  headGroup.add(ribbon);

  return group;
}

// 5. Wild Boar & Giant Armored Barn Alpha Boss (Sculpted Snout Ridges, Curved TubeGeometry Tusks, Bristled Fur Tufts, Beveled Iron Armor)
export function createWildBoarModel(isAlpha: boolean = false): {
  group: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  legGroups: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const scale = isAlpha ? 1.85 : 1.0;
  group.scale.set(scale, scale, scale);
  addContactShadow(group, 0.88);

  const furMat = createCelMaterial(isAlpha ? 0x3b2219 : 0x633b24);
  const bristleMat = createCelMaterial(isAlpha ? 0x1c0f0a : 0x381f11);
  const snoutMat = createCelMaterial(0xd49280);
  const tuskMat = createCelMaterial(0xfff9e6);

  // Sculpted Rounded Boar Body (Beveled ExtrudeGeometry torso profile)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.38, 0);
  bodyShape.quadraticCurveTo(-0.46, 0.35, -0.32, 0.68);
  bodyShape.quadraticCurveTo(0, 0.82, 0.32, 0.68);
  bodyShape.quadraticCurveTo(0.46, 0.35, 0.38, 0);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.96,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0.22, -0.48);
  const body = new THREE.Mesh(bodyGeo, furMat);
  body.castShadow = true;
  addInkOutline(body, 1.045);
  group.add(body);

  // Sculpted Snout with nasal ridges
  const snoutPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.23, 0.03),
    new THREE.Vector2(0.21, 0.16),
    new THREE.Vector2(0.26, 0.24),
    new THREE.Vector2(0.28, 0.32),
  ];
  const snoutGeo = new THREE.LatheGeometry(snoutPts, 14);
  snoutGeo.rotateX(-Math.PI / 2);
  const snout = new THREE.Mesh(snoutGeo, snoutMat);
  snout.position.set(0, 0.48, 0.86);
  addInkOutline(snout, 1.05);
  group.add(snout);

  // Curved White Tusks using TubeGeometry
  [-1, 1].forEach((side) => {
    const tuskCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.19, 0.42, 0.66),
      new THREE.Vector3(side * 0.32, 0.46, 0.82),
      new THREE.Vector3(side * 0.36, 0.68, 0.88),
    ]);
    const tuskGeo = new THREE.TubeGeometry(tuskCurve, 12, 0.055, 8, false);
    const tPos = tuskGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const y = tPos.getY(i);
      const t = THREE.MathUtils.clamp((y - 0.42) / 0.28, 0, 1);
      const scaleT = Math.max(0.1, 1 - t * 0.88);
      const pt = tuskCurve.getPoint(t);
      tPos.setX(i, pt.x + (tPos.getX(i) - pt.x) * scaleT);
      tPos.setZ(i, pt.z + (tPos.getZ(i) - pt.z) * scaleT);
    }
    tuskGeo.computeVertexNormals();
    const tusk = new THREE.Mesh(tuskGeo, tuskMat);
    addInkOutline(tusk, 1.05);
    group.add(tusk);
  });

  // Bristled dorsal fur tufts (curved ExtrudeGeometry fins)
  for (let i = 0; i < 4; i++) {
    const tuftShape = new THREE.Shape();
    tuftShape.moveTo(0, 0);
    tuftShape.quadraticCurveTo(0.08, 0.18, -0.08, 0.32);
    tuftShape.quadraticCurveTo(-0.14, 0.14, -0.18, 0);
    tuftShape.closePath();
    const tuftGeo = new THREE.ExtrudeGeometry(tuftShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    tuftGeo.center();
    tuftGeo.rotateY(Math.PI / 2);
    const spine = new THREE.Mesh(tuftGeo, bristleMat);
    spine.position.set(0, 1.05, 0.32 - i * 0.25);
    addInkOutline(spine, 1.05);
    group.add(spine);
  }

  // Beveled Iron Armor Plates for the Barn Alpha Mini-Boss
  if (isAlpha) {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x767c8a,
      roughness: 0.28,
      metalness: 0.9,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf0b840,
      roughness: 0.22,
      metalness: 0.92,
    });

    const plateShape = new THREE.Shape();
    plateShape.moveTo(-0.48, 0);
    plateShape.lineTo(-0.42, 0.28);
    plateShape.lineTo(0, 0.38);
    plateShape.lineTo(0.42, 0.28);
    plateShape.lineTo(0.48, 0);
    plateShape.closePath();

    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.65,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    plateGeo.translate(0, 0.72, -0.1);
    const crestPlate = new THREE.Mesh(plateGeo, armorMat);
    addInkOutline(crestPlate, 1.04);
    group.add(crestPlate);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 10), goldMat);
    horn.position.set(0, 1.12, 0.6);
    horn.rotation.x = 0.55;
    addInkOutline(horn, 1.05);
    group.add(horn);
  }

  // Stylized Painted Angry Eye Plates that glow bright red during charge telegraphs
  const eyeMat = createCelMaterial(0xffe066, {
    emissive: 0xff2200,
    emissiveIntensity: 0.45,
  });
  const eyeMeshes: THREE.Mesh[] = [];
  [-1, 1].forEach((side) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.31, 0.7, 0.62);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), eyeMat.clone());
    eye.scale.set(1, 0.85, 0.55);
    eyeGroup.add(eye);
    eyeMeshes.push(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.06), bristleMat);
    brow.position.set(0, 0.08, 0.03);
    brow.rotation.z = -side * 0.38;
    eyeGroup.add(brow);

    group.add(eyeGroup);
  });

  // 4 Animated legs
  const legGroups: THREE.Object3D[] = [];
  const legCoords = [
    [-0.3, 0.38],
    [0.3, 0.38],
    [-0.3, -0.38],
    [0.3, -0.38],
  ];
  legCoords.forEach(([lx, lz]) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.28, lz);
    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 8), bristleMat);
    legMesh.position.y = -0.12;
    addInkOutline(legMesh, 1.05);
    legPivot.add(legMesh);
    group.add(legPivot);
    legGroups.push(legPivot);
  });

  return { group, eyeMeshes, legGroups };
}

// 6. Forest Imp Enemy Model (Curved Pointed TubeGeometry Ears, Ragged Scalloped Cape, Painted Chibi Imp Face)
export function createForestImpModel(): {
  group: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  legGroups: THREE.Object3D[];
} {
  const group = new THREE.Group();
  addContactShadow(group, 0.62);

  const skinMat = createCelMaterial(0x3d734f);
  const capeMat = createCelMaterial(0x52234d, { side: THREE.DoubleSide });

  // Legs
  const legGroups: THREE.Object3D[] = [];
  [-0.14, 0.14].forEach((lx) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.25, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 6, 8), skinMat);
    leg.position.y = -0.1;
    addInkOutline(leg, 1.05);
    pivot.add(leg);
    group.add(pivot);
    legGroups.push(pivot);
  });

  // Ragged Scalloped Imp Cape & Tunic (LatheGeometry)
  const capePts = [
    new THREE.Vector2(0.36, 0.22),
    new THREE.Vector2(0.29, 0.48),
    new THREE.Vector2(0.22, 0.76),
  ];
  const torso = new THREE.Mesh(
    createScallopedLatheCloak(capePts, 20, 7, 0.05, 0.35),
    capeMat
  );
  torso.castShadow = true;
  addInkOutline(torso, 1.045);
  group.add(torso);

  // Painted Chibi Imp Head (with glowing amber eyes & fanged grin)
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.98;
  group.add(headGroup);

  const paintedFace = createPaintedChibiHead('IMP', 'angry', 0.33, {
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
  });
  headGroup.add(paintedFace.headMesh);

  // Curved Pointed Ears using TubeGeometry
  [-1, 1].forEach((side) => {
    const earCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.28, 0.02, 0),
      new THREE.Vector3(side * 0.48, 0.08, -0.04),
      new THREE.Vector3(side * 0.64, 0.22, -0.1),
    ]);
    const earGeo = new THREE.TubeGeometry(earCurve, 10, 0.075, 8, false);
    const ePos = earGeo.attributes.position;
    for (let i = 0; i < ePos.count; i++) {
      const x = Math.abs(ePos.getX(i));
      const t = THREE.MathUtils.clamp((x - 0.28) / 0.38, 0, 1);
      const s = Math.max(0.08, 1 - t * 0.9);
      const pt = earCurve.getPoint(t);
      ePos.setY(i, pt.y + (ePos.getY(i) - pt.y) * s);
      ePos.setZ(i, pt.z + (ePos.getZ(i) - pt.z) * s);
    }
    earGeo.computeVertexNormals();
    const ear = new THREE.Mesh(earGeo, skinMat);
    addInkOutline(ear, 1.05);
    headGroup.add(ear);
  });

  // Gnarled Imp Club
  const clubMat = createCelMaterial(0x54341d);
  const clubPts = [
    new THREE.Vector2(0.025, 0),
    new THREE.Vector2(0.04, 0.25),
    new THREE.Vector2(0.095, 0.48),
    new THREE.Vector2(0.01, 0.56),
  ];
  const club = new THREE.Mesh(new THREE.LatheGeometry(clubPts, 10), clubMat);
  club.position.set(0.36, 0.36, 0.18);
  club.rotation.x = 0.55;
  addInkOutline(club, 1.05);
  group.add(club);

  return { group, eyeMeshes: [paintedFace.headMesh], legGroups };
}
