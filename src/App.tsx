/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  DoorTrigger,
  FloatingDamage,
  GameMode,
  HUDState,
  LootModalInfo,
  RelicDef,
  SceneId,
  WeaponDef,
  WeaponId,
} from './types/game';
import { soundEngine } from './engine/audio';
import { createChibiGhostHero, ChibiGhostHeroModel } from './engine/models';
import { runCollisionResolutionPass } from './engine/physics';
import { getRadialGlowTexture } from './engine/textures';
import {
  buildIntroCutsceneStage,
  CutsceneStage,
  INTRO_CUTSCENE_SHOTS,
} from './scenes/cutscene';
import { buildLevelScene, BuiltLevel } from './scenes/levels';
import { MedievalHUD } from './ui/medievalHUD';

const INITIAL_WEAPONS: WeaponDef[] = [
  {
    id: 1,
    name: 'Ectoplasm Pulse',
    title: 'Pulse',
    description: 'Wide 360° spectral wave that damages and pushes back surrounding beasts.',
    damage: 18,
    range: 2.75,
    arcAngle: Math.PI * 2,
    cooldown: 0.36,
    knockback: 4.5,
    unlocked: true,
    color: '#6beeff',
  },
  {
    id: 2,
    name: 'Spirit Pitchfork',
    title: 'Pitchfork',
    description: 'Long forward spectral thrust with high damage and heavy knockback.',
    damage: 34,
    range: 3.9,
    arcAngle: Math.PI * 0.65,
    cooldown: 0.42,
    knockback: 8.5,
    unlocked: false,
    color: '#aef6ff',
  },
  {
    id: 3,
    name: 'Briar Lantern',
    title: 'Lantern',
    description: 'Unlocks in Wing 2 (Whispering Woods).',
    damage: 40,
    range: 3.5,
    arcAngle: Math.PI,
    cooldown: 0.45,
    knockback: 5,
    unlocked: false,
    color: '#10b981',
  },
  {
    id: 4,
    name: 'Bastion Halberd',
    title: 'Halberd',
    description: 'Unlocks in Wing 3 (Stone Bastion).',
    damage: 50,
    range: 4.2,
    arcAngle: Math.PI * 0.8,
    cooldown: 0.5,
    knockback: 9,
    unlocked: false,
    color: '#3b82f6',
  },
  {
    id: 5,
    name: 'Royal Scepter',
    title: 'Scepter',
    description: 'Unlocks beyond the Grand Final Gate.',
    damage: 65,
    range: 4.5,
    arcAngle: Math.PI * 2,
    cooldown: 0.4,
    knockback: 10,
    unlocked: false,
    color: '#c084fc',
  },
];

const INITIAL_RELICS: RelicDef[] = [
  {
    id: 'wind_stride',
    name: 'Wind-Stride Charm',
    description: '+25% Move Speed & halved Ghost Dash cooldown.',
    unlocked: false,
    color: '#38bdf8',
  },
  {
    id: 'golden_heart',
    name: 'Golden Heart Vessel',
    description: '+2 Max Spirit Hearts & full restoration.',
    unlocked: false,
    color: '#fbbf24',
  },
];

// Reusable math scratch objects outside animation loop (Zero GC)
const _projVec = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 1.5, 0);

interface SpriteParticleBurst {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  age: number;
  maxAge: number;
}

interface SwingEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [hud, setHud] = useState<HUDState>({
    mode: 'MENU',
    sceneId: 'CASTLE_HUB',
    sceneTitle: 'Central Castle Sanctuary',
    questText: 'Enter Wing 1 (Farmland Wing) on the left wall to ignite the Amber Seal.',
    hp: 6,
    maxHp: 6,
    equippedWeapon: 1,
    weapons: INITIAL_WEAPONS,
    relics: INITIAL_RELICS,
    crystals: { amber: false, emerald: false, sapphire: false },
    CompletedDoors: { door1_1: false, door1_2: false, door1_3: false },
    nearbyDoor: null,
    activeSpeechBubble: null,
    bossHp: null,
    cutsceneShot: 0,
    cutsceneTypedText: INTRO_CUTSCENE_SHOTS[0].text,
    cutsceneFullText: INTRO_CUTSCENE_SHOTS[0].text,
    cutsceneSpeaker: INTRO_CUTSCENE_SHOTS[0].speaker,
    cutsceneRole: INTRO_CUTSCENE_SHOTS[0].speakerRole,
    lootModal: null,
    statusBanner: null,
    isMuted: false,
    showTouchControls: false,
    dashCooldownRatio: 0,
    attackCooldownRatio: 0,
  });

  const [screenDamages, setScreenDamages] = useState<
    Array<{ id: number; text: string; screenX: number; screenY: number; color: string; isCrit?: boolean }>
  >([]);

  const engineRef = useRef<{
    mode: GameMode;
    sceneId: SceneId;
    hp: number;
    maxHp: number;
    equippedWeapon: WeaponId;
    weapons: WeaponDef[];
    relics: RelicDef[];
    crystals: { amber: boolean; emerald: boolean; sapphire: boolean };
    completedDoors: { door1_1: boolean; door1_2: boolean; door1_3: boolean };
    playerPos: { x: number; z: number; radius: number; rotY: number };
    playerVel: { vx: number; vz: number };
    keys: Record<string, boolean>;
    touchMove: { dx: number; dz: number };
    dashTimer: number;
    dashCooldown: number;
    attackTimer: number;
    attackCooldown: number;
    invulnTimer: number;
    heroExprTimer: number;
    screenShake: number;
    introPanTimer: number;
    amberBeamTimer: number;
    cutsceneShotIndex: number;
    cutsceneCharCount: number;
    statusBannerTimer: number;
    floatingDamages: FloatingDamage[];
    nextDamageId: number;
    loadScene: (targetScene: SceneId) => void;
    startCutscene: () => void;
    advanceCutscene: () => void;
    skipCutscene: () => void;
    triggerAttack: () => void;
    triggerDash: () => void;
    triggerDoor: () => void;
    selectWeapon: (id: WeaponId) => void;
    respawnTrial: () => void;
  } | null>(null);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // Software WebGL Guard
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // Renderer Setup
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Lightweight procedural studio environment map (PMREMGenerator + RoomEnvironment)
    // so brass door trim, iron portcullis bars, and weapon blades catch real highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Cinematic 3rd-person angled camera (fov: 50)
    const camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      150
    );
    camera.position.set(0, 7.5, 13.5);

    // Real Post-Processing Glow Pipeline (EffectComposer + RenderPass + UnrealBloomPass + OutputPass)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.55, // strength
      0.4,  // radius
      0.78  // threshold
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    // Build Chibi Ghost Hero
    const hero: ChibiGhostHeroModel = createChibiGhostHero();
    scene.add(hero.group);

    let activeLevel: BuiltLevel | null = null;
    let cutsceneStage: CutsceneStage | null = null;
    const particleBursts: SpriteParticleBurst[] = [];
    const swingEffects: SwingEffect[] = [];

    // Soft circular radial-gradient CanvasTexture sprite bursts (NO sphere/cube particles!)
    function spawnSmokePoof(
      x: number,
      y: number,
      z: number,
      colorHex: number,
      count: number = 12,
      baseScale: number = 0.55
    ) {
      const glowTex = getRadialGlowTexture();
      for (let i = 0; i < count; i++) {
        const mat = new THREE.SpriteMaterial({
          map: glowTex,
          color: colorHex,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        sp.position.set(x, y, z);
        const s = baseScale * (0.75 + Math.random() * 0.5);
        sp.scale.setScalar(s);
        scene.add(sp);
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 1.6 + Math.random() * 2.6;
        particleBursts.push({
          sprite: sp,
          vx: Math.cos(angle) * spd,
          vy: 1.4 + Math.random() * 2.1,
          vz: Math.sin(angle) * spd,
          baseScale: s,
          age: 0,
          maxAge: 0.48 + Math.random() * 0.2,
        });
      }
    }

    // Glowing weapon slash trail / thrust wave (high emissiveIntensity 2.2 for UnrealBloomPass)
    function spawnWeaponSwingVFX(x: number, z: number, rotY: number, weaponId: WeaponId) {
      if (weaponId === 1) {
        // Ectoplasm Pulse 360 blooming wave ring
        const ringGeo = new THREE.RingGeometry(0.45, 2.75, 32);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshStandardMaterial({
          color: 0x8ef5ff,
          emissive: 0x38d8ff,
          emissiveIntensity: 2.2,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(ringGeo, ringMat);
        mesh.position.set(x, 0.55, z);
        mesh.scale.set(0.25, 0.25, 0.25);
        scene.add(mesh);
        swingEffects.push({ mesh, age: 0, maxAge: 0.24 });
      } else {
        // Spirit Pitchfork forward blooming trident wave
        const spearGeo = new THREE.ConeGeometry(0.75, 3.8, 14);
        spearGeo.rotateX(Math.PI / 2);
        spearGeo.translate(0, 0, 1.9);
        const spearMat = new THREE.MeshStandardMaterial({
          color: 0xc4f9ff,
          emissive: 0x38d8ff,
          emissiveIntensity: 2.3,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(spearGeo, spearMat);
        mesh.position.set(x, 0.72, z);
        mesh.rotation.y = rotY;
        scene.add(mesh);
        swingEffects.push({ mesh, age: 0, maxAge: 0.22 });
      }
    }

    const state = {
      mode: 'MENU' as GameMode,
      sceneId: 'CASTLE_HUB' as SceneId,
      hp: 6,
      maxHp: 6,
      equippedWeapon: 1 as WeaponId,
      weapons: INITIAL_WEAPONS.map((w) => ({ ...w })),
      relics: INITIAL_RELICS.map((r) => ({ ...r })),
      crystals: { amber: false, emerald: false, sapphire: false },
      completedDoors: { door1_1: false, door1_2: false, door1_3: false },
      playerPos: { x: 2.6, z: 3.5, radius: 0.55, rotY: -2.65 },
      playerVel: { vx: 0, vz: 0 },
      keys: {} as Record<string, boolean>,
      touchMove: { dx: 0, dz: 0 },
      dashTimer: 0,
      dashCooldown: 0,
      attackTimer: 0,
      attackCooldown: 0,
      invulnTimer: 0,
      heroExprTimer: 0,
      screenShake: 0,
      introPanTimer: 0,
      amberBeamTimer: 0,
      cutsceneShotIndex: 0,
      cutsceneCharCount: 0,
      statusBannerTimer: 0,
      floatingDamages: [] as FloatingDamage[],
      nextDamageId: 1,

      showBanner(msg: string, duration: number = 3.0) {
        this.statusBannerTimer = duration;
        setHud((prev) => ({ ...prev, statusBanner: msg }));
      },

      addFloatingDamage(text: string, x: number, y: number, z: number, color: string, isCrit = false) {
        this.floatingDamages.push({
          id: this.nextDamageId++,
          text,
          x,
          y,
          z,
          color,
          age: 0,
          isCrit,
        });
      },

      loadScene(targetScene: SceneId) {
        if (cutsceneStage) {
          cutsceneStage.dispose();
          cutsceneStage = null;
        }
        if (activeLevel) {
          activeLevel.dispose();
          activeLevel = null;
        }

        this.sceneId = targetScene;
        activeLevel = buildLevelScene(scene, renderer, isSoftwareGl, targetScene, {
          amberIgnited: this.crystals.amber,
          door1_1Done: this.completedDoors.door1_1,
          door1_2Done: this.completedDoors.door1_2,
          door1_3Done: this.completedDoors.door1_3,
        });

        hero.group.visible = true;
        hero.setExpression('normal');
        if (this.mode === 'MENU' && targetScene === 'CASTLE_HUB') {
          this.playerPos.x = 2.6;
          this.playerPos.z = 2.8;
          this.playerPos.rotY = -2.75;
        } else {
          this.playerPos.x = activeLevel.playerSpawn.x;
          this.playerPos.z = activeLevel.playerSpawn.z;
          this.playerPos.rotY = activeLevel.playerSpawn.rotY;
        }
        hero.group.position.set(this.playerPos.x, 0, this.playerPos.z);
        hero.group.rotation.y = this.playerPos.rotY;

        this.introPanTimer = activeLevel.introPanTarget ? activeLevel.introPanTarget.duration : 0;

        setHud((prev) => ({
          ...prev,
          sceneId: targetScene,
          sceneTitle: activeLevel!.title,
          questText: activeLevel!.questText,
          nearbyDoor: null,
          activeSpeechBubble: null,
          bossHp:
            targetScene === 'DOOR_1_3' && activeLevel!.enemies[0]
              ? {
                  name: activeLevel!.enemies[0].name,
                  hp: activeLevel!.enemies[0].hp,
                  maxHp: activeLevel!.enemies[0].maxHp,
                }
              : null,
        }));
      },

      startCutscene() {
        soundEngine.startAmbientDrone();
        soundEngine.playUIClick();
        if (activeLevel) {
          activeLevel.dispose();
          activeLevel = null;
        }
        if (cutsceneStage) {
          cutsceneStage.dispose();
        }
        hero.group.visible = false;
        this.mode = 'CUTSCENE';
        this.cutsceneShotIndex = 0;
        this.cutsceneCharCount = 0;
        cutsceneStage = buildIntroCutsceneStage(scene, renderer, isSoftwareGl);
        cutsceneStage.setShot(0);

        const s0 = INTRO_CUTSCENE_SHOTS[0];
        camera.position.set(...s0.camPos);
        _currentLookAt.set(...s0.camLook);
        camera.lookAt(_currentLookAt);

        setHud((prev) => ({
          ...prev,
          mode: 'CUTSCENE',
          cutsceneShot: 0,
          cutsceneTypedText: '',
          cutsceneFullText: s0.text,
          cutsceneSpeaker: s0.speaker,
          cutsceneRole: s0.speakerRole,
        }));
      },

      advanceCutscene() {
        if (this.mode !== 'CUTSCENE') return;
        const shot = INTRO_CUTSCENE_SHOTS[this.cutsceneShotIndex];
        if (this.cutsceneCharCount < shot.text.length) {
          this.cutsceneCharCount = shot.text.length;
          setHud((prev) => ({ ...prev, cutsceneTypedText: shot.text }));
          soundEngine.playUIClick();
          return;
        }

        const nextIdx = this.cutsceneShotIndex + 1;
        if (nextIdx >= INTRO_CUTSCENE_SHOTS.length) {
          this.skipCutscene();
          return;
        }

        soundEngine.playUIClick();
        this.cutsceneShotIndex = nextIdx;
        this.cutsceneCharCount = 0;
        const nextShot = INTRO_CUTSCENE_SHOTS[nextIdx];
        if (cutsceneStage) {
          const fx = cutsceneStage.setShot(nextIdx);
          if (fx.triggerShake) this.screenShake = 0.45;
          if (fx.triggerBlastAudio) soundEngine.playWitchDarkBlast();
        }

        setHud((prev) => ({
          ...prev,
          cutsceneShot: nextIdx,
          cutsceneTypedText: '',
          cutsceneFullText: nextShot.text,
          cutsceneSpeaker: nextShot.speaker,
          cutsceneRole: nextShot.speakerRole,
        }));
      },

      skipCutscene() {
        soundEngine.playDoorEnter();
        if (cutsceneStage) {
          cutsceneStage.dispose();
          cutsceneStage = null;
        }
        this.mode = 'PLAYING';
        this.loadScene('CASTLE_HUB');
        setHud((prev) => ({ ...prev, mode: 'PLAYING' }));
      },

      selectWeapon(id: WeaponId) {
        const w = this.weapons.find((item) => item.id === id);
        if (!w || !w.unlocked) return;
        this.equippedWeapon = id;
        hero.setEquippedWeapon(id);
        soundEngine.playUIClick();
        setHud((prev) => ({ ...prev, equippedWeapon: id }));
      },

      triggerDash() {
        if (this.mode !== 'PLAYING' || this.dashCooldown > 0) return;
        const hasWindCharm = this.relics.find((r) => r.id === 'wind_stride')?.unlocked;
        this.dashTimer = 0.22;
        this.dashCooldown = hasWindCharm ? 0.55 : 1.1;
        this.invulnTimer = 0.26;
        soundEngine.playGhostDash();
        spawnSmokePoof(this.playerPos.x, 0.5, this.playerPos.z, 0x6beeff, 8, 0.48);
      },

      triggerAttack() {
        if (this.mode !== 'PLAYING' || this.attackCooldown > 0 || !activeLevel) return;
        const weapon = this.weapons.find((w) => w.id === this.equippedWeapon) || this.weapons[0];
        this.attackTimer = 0.25;
        this.attackCooldown = weapon.cooldown;
        // Swap ghost face expression to determined 'angry' during attack swing
        hero.setExpression('angry');
        this.heroExprTimer = 0.35;

        if (weapon.id === 1) {
          soundEngine.playEctoplasmPulse();
        } else {
          soundEngine.playPitchforkThrust();
        }

        spawnWeaponSwingVFX(this.playerPos.x, this.playerPos.z, this.playerPos.rotY, weapon.id);

        const forwardX = Math.sin(this.playerPos.rotY);
        const forwardZ = Math.cos(this.playerPos.rotY);

        let hitAny = false;
        activeLevel.enemies.forEach((enemy) => {
          if (enemy.hp <= 0) return;
          const dx = enemy.x - this.playerPos.x;
          const dz = enemy.z - this.playerPos.z;
          const dist = Math.hypot(dx, dz);

          if (dist <= weapon.range + enemy.radius) {
            if (weapon.arcAngle < Math.PI * 1.9 && dist > 0.001) {
              const dot = (dx / dist) * forwardX + (dz / dist) * forwardZ;
              const angle = Math.acos(THREE.MathUtils.clamp(dot, -1, 1));
              if (angle > weapon.arcAngle * 0.5) return;
            }

            hitAny = true;
            enemy.hp -= weapon.damage;
            enemy.hitFlashTimer = 0.14;

            const nx = dist > 0.001 ? dx / dist : forwardX;
            const nz = dist > 0.001 ? dz / dist : forwardZ;
            const kbScale = enemy.kind === 'ALPHA_BOAR' ? 0.45 : 1.0;
            enemy.vx += nx * weapon.knockback * kbScale;
            enemy.vz += nz * weapon.knockback * kbScale;

            this.addFloatingDamage(
              `-${weapon.damage}`,
              enemy.x,
              enemy.kind === 'ALPHA_BOAR' ? 2.2 : 1.4,
              enemy.z,
              weapon.color,
              weapon.id === 2
            );
            spawnSmokePoof(enemy.x, 0.8, enemy.z, 0x8ef5ff, 6, 0.45);
          }
        });

        if (hitAny) {
          soundEngine.playHitImpact(weapon.id === 2);
          this.screenShake = Math.max(this.screenShake, weapon.id === 2 ? 0.25 : 0.15);
        }
      },

      triggerDoor() {
        if (this.mode !== 'PLAYING' || !activeLevel) return;
        let closest: DoorTrigger | null = null;
        let minDist = Infinity;
        for (const d of activeLevel.doors) {
          const dist = Math.hypot(d.x - this.playerPos.x, d.z - this.playerPos.z);
          if (dist <= d.radius && dist < minDist) {
            closest = d;
            minDist = dist;
          }
        }
        if (!closest) return;

        if (closest.locked) {
          soundEngine.playUIClick();
          this.showBanner(closest.lockedMessage || 'This door is currently sealed.');
          return;
        }

        if (closest.targetScene) {
          soundEngine.playDoorEnter();
          this.loadScene(closest.targetScene);
        }
      },

      respawnTrial() {
        this.hp = this.maxHp;
        this.mode = 'PLAYING';
        this.loadScene(this.sceneId);
        setHud((prev) => ({ ...prev, mode: 'PLAYING', hp: this.hp }));
      },
    };

    engineRef.current = state;

    // Initial load: Central Castle Hall for Live 3D Orbiting Main Menu
    state.loadScene('CASTLE_HUB');

    // Keyboard & Touch listeners
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      state.keys[k] = true;

      setHud((prev) => (prev.showTouchControls ? { ...prev, showTouchControls: false } : prev));

      if (state.mode === 'CUTSCENE') {
        if (k === ' ' || k === 'e' || k === 'enter') {
          e.preventDefault();
          state.advanceCutscene();
        } else if (k === 'escape') {
          state.skipCutscene();
        }
        return;
      }

      if (state.mode === 'PLAYING') {
        if (k === ' ') {
          e.preventDefault();
          state.triggerAttack();
        } else if (k === 'shift') {
          e.preventDefault();
          state.triggerDash();
        } else if (k === 'e') {
          e.preventDefault();
          state.triggerDoor();
        } else if (['1', '2', '3', '4', '5'].includes(k)) {
          state.selectWeapon(Number(k) as WeaponId);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      state.keys[e.key.toLowerCase()] = false;
    };

    const onWindowBlur = () => {
      state.keys = {};
    };

    const onFirstTouch = () => {
      setHud((prev) => (!prev.showTouchControls ? { ...prev, showTouchControls: true } : prev));
    };

    const onPointerDown = (e: MouseEvent) => {
      if (state.mode === 'PLAYING' && e.button === 0 && e.target === renderer.domElement) {
        state.triggerAttack();
      }
    };

    // Critical Resize & Performance Rules: update renderer, composer, and bloomPass on window resize
    const onResize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      composer.setSize(width, height);
      bloomPass.setSize(width, height);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('touchstart', onFirstTouch, { passive: true });
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onResize);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let ghostTrailSpawnTimer = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const s = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (s === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = clock.getElapsedTime();

      if (state.statusBannerTimer > 0) {
        state.statusBannerTimer -= dt;
        if (state.statusBannerTimer <= 0) {
          setHud((prev) => ({ ...prev, statusBanner: null }));
        }
      }

      // Reset temporary combat face expression back to normal
      if (state.heroExprTimer > 0) {
        state.heroExprTimer -= dt;
        if (state.heroExprTimer <= 0) {
          hero.setExpression('normal');
        }
      }

      // 1. MENU MODE: Live 3D orbiting shot of the torchlit Medieval Castle Hall
      if (state.mode === 'MENU' && activeLevel) {
        activeLevel.lightingRig.update(elapsed, dt);
        activeLevel.updateDynamicProps?.(elapsed, dt);
        hero.update(elapsed, dt, false, 0);

        const orbitAngle = Math.sin(elapsed * 0.25) * 0.38;
        _camTargetPos.set(
          Math.sin(orbitAngle) * 7.8 + 1.2,
          3.2 + Math.sin(elapsed * 0.4) * 0.25,
          7.6
        );
        _camLookTarget.set(0.8, 2.3, -6.5);
        camera.position.lerp(_camTargetPos, 1 - Math.exp(-3 * dt));
        _currentLookAt.lerp(_camLookTarget, 1 - Math.exp(-3 * dt));
        camera.lookAt(_currentLookAt);
      }

      // 2. CUTSCENE MODE: 5-Shot Animated Intro Cutscene with typewriter & smooth camera lerping
      else if (state.mode === 'CUTSCENE' && cutsceneStage) {
        cutsceneStage.update(elapsed, dt);
        const shot = INTRO_CUTSCENE_SHOTS[state.cutsceneShotIndex];

        if (state.cutsceneCharCount < shot.text.length) {
          state.cutsceneCharCount = Math.min(
            shot.text.length,
            state.cutsceneCharCount + dt * 38
          );
          const sub = shot.text.slice(0, Math.floor(state.cutsceneCharCount));
          setHud((prev) =>
            prev.cutsceneTypedText !== sub ? { ...prev, cutsceneTypedText: sub } : prev
          );
        }

        _camTargetPos.set(...shot.camPos);
        _camLookTarget.set(...shot.camLook);

        if (state.screenShake > 0) {
          state.screenShake = Math.max(0, state.screenShake - dt * 1.4);
          _camTargetPos.x += (Math.random() - 0.5) * state.screenShake;
          _camTargetPos.y += (Math.random() - 0.5) * state.screenShake;
        }

        camera.position.lerp(_camTargetPos, 1 - Math.exp(-3.5 * dt));
        _currentLookAt.lerp(_camLookTarget, 1 - Math.exp(-4.0 * dt));
        camera.lookAt(_currentLookAt);
      }

      // 3. PLAYING MODE: Real-time 3D Medieval Action-Adventure Loop
      else if (state.mode === 'PLAYING' && activeLevel) {
        activeLevel.lightingRig.update(elapsed, dt);
        activeLevel.updateDynamicProps?.(elapsed, dt);

        if (state.dashTimer > 0) state.dashTimer = Math.max(0, state.dashTimer - dt);
        if (state.dashCooldown > 0) state.dashCooldown = Math.max(0, state.dashCooldown - dt);
        if (state.attackTimer > 0) state.attackTimer = Math.max(0, state.attackTimer - dt);
        if (state.attackCooldown > 0) state.attackCooldown = Math.max(0, state.attackCooldown - dt);
        if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
        if (state.introPanTimer > 0) state.introPanTimer = Math.max(0, state.introPanTimer - dt);

        if (state.amberBeamTimer > 0 && activeLevel.amberBeamMesh) {
          state.amberBeamTimer = Math.max(0, state.amberBeamTimer - dt);
          activeLevel.amberBeamMesh.visible = true;
          const pulse = 1 + Math.sin(elapsed * 18) * 0.25;
          activeLevel.amberBeamMesh.scale.set(pulse, 1, pulse);
        }

        // Player Movement Input (Keyboard + Touch Thumbstick)
        let moveX = state.touchMove.dx;
        let moveZ = state.touchMove.dz;
        if (state.keys['w'] || state.keys['arrowup']) moveZ -= 1;
        if (state.keys['s'] || state.keys['arrowdown']) moveZ += 1;
        if (state.keys['a'] || state.keys['arrowleft']) moveX -= 1;
        if (state.keys['d'] || state.keys['arrowright']) moveX += 1;

        const moveLen = Math.hypot(moveX, moveZ);
        if (moveLen > 1) {
          moveX /= moveLen;
          moveZ /= moveLen;
        }

        const hasWindCharm = state.relics.find((r) => r.id === 'wind_stride')?.unlocked;
        const baseSpeed = hasWindCharm ? 7.25 : 5.8;
        const speedMult = state.dashTimer > 0 ? 2.45 : 1.0;

        if (moveLen > 0.05) {
          state.playerPos.x += moveX * baseSpeed * speedMult * dt;
          state.playerPos.z += moveZ * baseSpeed * speedMult * dt;
          const targetAngle = Math.atan2(moveX, moveZ);
          let diff = targetAngle - state.playerPos.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          state.playerPos.rotY += diff * Math.min(1, dt * 14);

          // Soft radial ghost trail sprites when moving or dashing
          ghostTrailSpawnTimer += dt;
          if (ghostTrailSpawnTimer > (state.dashTimer > 0 ? 0.04 : 0.14)) {
            ghostTrailSpawnTimer = 0;
            spawnSmokePoof(state.playerPos.x, 0.38, state.playerPos.z, 0x6beeff, 1, 0.34);
          }
        } else if (state.dashTimer > 0) {
          state.playerPos.x += Math.sin(state.playerPos.rotY) * baseSpeed * speedMult * dt;
          state.playerPos.z += Math.cos(state.playerPos.rotY) * baseSpeed * speedMult * dt;
        }

        state.playerPos.x += state.playerVel.vx * dt;
        state.playerPos.z += state.playerVel.vz * dt;
        state.playerVel.vx *= Math.exp(-10 * dt);
        state.playerVel.vz *= Math.exp(-10 * dt);

        const aliveEnemies = activeLevel.enemies.filter((e) => e.hp > 0);

        for (let i = activeLevel.enemies.length - 1; i >= 0; i--) {
          const enemy = activeLevel.enemies[i];
          if (enemy.hp <= 0) {
            soundEngine.playEnemyDefeat();
            spawnSmokePoof(enemy.x, 0.7, enemy.z, 0xd8c6e6, 14, 0.65);
            if (enemy.telegraphMesh) activeLevel.group.remove(enemy.telegraphMesh);
            activeLevel.group.remove(enemy.mesh);
            activeLevel.enemies.splice(i, 1);

            const remaining = activeLevel.enemies.length;
            if (state.sceneId === 'DOOR_1_1') {
              const defeated = 5 - remaining;
              setHud((prev) => ({
                ...prev,
                questText:
                  remaining > 0
                    ? `Defeat 5 charging Wild Boars (${defeated} / 5) to rescue Farmer Barley!`
                    : 'All 5 Wild Boars defeated! Return through the portal door.',
              }));
              if (remaining === 0) {
                hero.setExpression('happy');
                state.heroExprTimer = 3.0;
                activeLevel.doors[0].locked = false;
                if (activeLevel.npcs[0]) {
                  activeLevel.npcs[0].speech =
                    'Huzzah! My wheat pens are saved! Take my ancestral Spirit Pitchfork, brave ghost!';
                }
                if (!state.completedDoors.door1_1) {
                  state.completedDoors.door1_1 = true;
                  const pitchfork = state.weapons.find((w) => w.id === 2);
                  if (pitchfork) pitchfork.unlocked = true;
                  state.equippedWeapon = 2;
                  hero.setEquippedWeapon(2);
                  soundEngine.playRelicFanfare();
                  const modal: LootModalInfo = {
                    title: 'Spirit Pitchfork',
                    subtitle: 'New Spectral Weapon Unlocked (Key 2)',
                    description:
                      'Forged from spectral farmsteel! Unleashes a long forward thrust with high damage and heavy boar-stopping knockback.',
                    type: 'WEAPON',
                    accentColor: '#6beeff',
                  };
                  setHud((prev) => ({
                    ...prev,
                    equippedWeapon: 2,
                    weapons: state.weapons.map((w) => ({ ...w })),
                    CompletedDoors: { ...state.completedDoors },
                    lootModal: modal,
                  }));
                }
              }
            } else if (state.sceneId === 'DOOR_1_2') {
              const defeated = 6 - remaining;
              setHud((prev) => ({
                ...prev,
                questText:
                  remaining > 0
                    ? `Defeat 6 mischievous Forest Imps (${defeated} / 6) lurking among the torchlit trees!`
                    : 'All 6 Forest Imps vanquished! Return through the portal door.',
              }));
              if (remaining === 0) {
                hero.setExpression('happy');
                state.heroExprTimer = 3.0;
                activeLevel.doors[0].locked = false;
                if (!state.completedDoors.door1_2) {
                  state.completedDoors.door1_2 = true;
                  const charm = state.relics.find((r) => r.id === 'wind_stride');
                  if (charm) charm.unlocked = true;
                  soundEngine.playRelicFanfare();
                  const modal: LootModalInfo = {
                    title: 'Wind-Stride Charm',
                    subtitle: 'Ancient Relic Socketed',
                    description:
                      'Blessed by orchard zephyrs! Permanently grants +25% movement speed and cuts your Ghost Dash cooldown in half.',
                    type: 'RELIC',
                    accentColor: '#38bdf8',
                  };
                  setHud((prev) => ({
                    ...prev,
                    relics: state.relics.map((r) => ({ ...r })),
                    CompletedDoors: { ...state.completedDoors },
                    lootModal: modal,
                  }));
                }
              }
            } else if (state.sceneId === 'DOOR_1_3') {
              if (remaining === 0) {
                hero.setExpression('happy');
                state.heroExprTimer = 4.0;
                activeLevel.doors[0].locked = false;
                state.amberBeamTimer = 12.0;
                if (activeLevel.amberBeamMesh) {
                  activeLevel.amberBeamMesh.visible = true;
                }
                if (!state.completedDoors.door1_3) {
                  state.completedDoors.door1_3 = true;
                  state.crystals.amber = true;
                  const heartRelic = state.relics.find((r) => r.id === 'golden_heart');
                  if (heartRelic && !heartRelic.unlocked) {
                    heartRelic.unlocked = true;
                    state.maxHp += 2;
                  }
                  state.hp = state.maxHp;
                  soundEngine.playRelicFanfare();
                  const modal: LootModalInfo = {
                    title: 'Golden Heart Vessel & Amber Seal',
                    subtitle: 'Wing 1 Cleared · Amber Crystal Ignited!',
                    description:
                      'You felled the Ironhide Barn Alpha! Gain +2 Max Spirit Hearts (Full Heal) as a blazing beam ignites the Amber Crystal on the Grand Final Gate!',
                    type: 'CRYSTAL',
                    accentColor: '#f59e0b',
                  };
                  setHud((prev) => ({
                    ...prev,
                    hp: state.hp,
                    maxHp: state.maxHp,
                    bossHp: null,
                    crystals: { ...state.crystals },
                    relics: state.relics.map((r) => ({ ...r })),
                    CompletedDoors: { ...state.completedDoors },
                    questText: 'Amber Crystal Ignited! Step through the portal to the Central Castle Hall.',
                    lootModal: modal,
                  }));
                }
              }
            }
            continue;
          }

          if (enemy.kind === 'ALPHA_BOAR') {
            setHud((prev) =>
              prev.bossHp && prev.bossHp.hp !== enemy.hp
                ? { ...prev, bossHp: { name: enemy.name, hp: enemy.hp, maxHp: enemy.maxHp } }
                : prev
            );
          }

          // White emissive hit-flash decay
          if (enemy.hitFlashTimer > 0) {
            enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
            enemy.mesh.traverse((child) => {
              if ((child as THREE.Mesh).isMesh && child.name !== 'ink_outline') {
                const mat = (child as THREE.Mesh).material as THREE.MeshToonMaterial;
                if (mat && mat.emissive) {
                  mat.emissive.setHex(enemy.hitFlashTimer > 0 ? 0xffffff : 0x000000);
                  mat.emissiveIntensity = enemy.hitFlashTimer > 0 ? 1.5 : 0;
                }
              }
            });
          }

          enemy.x += enemy.vx * dt;
          enemy.z += enemy.vz * dt;
          enemy.vx *= Math.exp(-9 * dt);
          enemy.vz *= Math.exp(-9 * dt);

          const dx = state.playerPos.x - enemy.x;
          const dz = state.playerPos.z - enemy.z;
          const distToPlayer = Math.hypot(dx, dz);

          enemy.stateTimer -= dt;
          enemy.animTime += dt * (enemy.state === 'CHARGING' ? 16 : 7);

          enemy.legGroups.forEach((leg, lIdx) => {
            leg.rotation.x = Math.sin(enemy.animTime + (lIdx % 2) * Math.PI) * 0.45;
          });

          if (enemy.state === 'CHASE') {
            if (distToPlayer > 0.05) {
              enemy.x += (dx / distToPlayer) * enemy.speed * dt;
              enemy.z += (dz / distToPlayer) * enemy.speed * dt;
              enemy.mesh.rotation.y = Math.atan2(dx, dz);
            }
            if (enemy.telegraphMesh) enemy.telegraphMesh.visible = false;

            if (enemy.stateTimer <= 0 && distToPlayer < 8.5) {
              enemy.state = 'TELEGRAPH_CHARGE';
              enemy.stateTimer = enemy.kind === 'ALPHA_BOAR' ? 0.85 : 0.72;
              const norm = Math.max(0.001, distToPlayer);
              enemy.chargeDirX = dx / norm;
              enemy.chargeDirZ = dz / norm;
              enemy.mesh.rotation.y = Math.atan2(enemy.chargeDirX, enemy.chargeDirZ);
              soundEngine.playBoarGrunt();

              enemy.eyeMeshes.forEach((eye) => {
                const em = eye.material as THREE.MeshToonMaterial;
                if (em && em.emissive) {
                  em.emissive.setHex(0xff1100);
                  em.emissiveIntensity = 2.2;
                }
              });
            }
          } else if (enemy.state === 'TELEGRAPH_CHARGE') {
            if (enemy.telegraphMesh) {
              enemy.telegraphMesh.visible = true;
              enemy.telegraphMesh.position.set(enemy.x, 0.04, enemy.z);
              enemy.telegraphMesh.rotation.y = Math.atan2(enemy.chargeDirX, enemy.chargeDirZ);
            }
            enemy.mesh.position.y = Math.abs(Math.sin(elapsed * 30)) * 0.08;

            if (enemy.stateTimer <= 0) {
              enemy.state = 'CHARGING';
              enemy.stateTimer = enemy.kind === 'ALPHA_BOAR' ? 0.75 : 0.58;
              if (enemy.telegraphMesh) enemy.telegraphMesh.visible = false;
              // Soft radial dust cloud sprite burst when boar launches charge
              spawnSmokePoof(enemy.x, 0.25, enemy.z, 0xd4b58c, 5, 0.55);
            }
          } else if (enemy.state === 'CHARGING') {
            const chargeSpeed = enemy.kind === 'ALPHA_BOAR' ? 11.2 : enemy.kind === 'BOAR' ? 9.5 : 8.2;
            enemy.x += enemy.chargeDirX * chargeSpeed * dt;
            enemy.z += enemy.chargeDirZ * chargeSpeed * dt;

            if (Math.random() < 0.35) {
              spawnSmokePoof(enemy.x, 0.18, enemy.z, 0xc2a37a, 1, 0.38);
            }

            if (enemy.stateTimer <= 0) {
              enemy.state = 'COOLDOWN';
              enemy.stateTimer = 0.8;
              enemy.eyeMeshes.forEach((eye) => {
                const em = eye.material as THREE.MeshToonMaterial;
                if (em && em.emissive) {
                  em.emissiveIntensity = 0.4;
                }
              });
            }
          } else if (enemy.state === 'COOLDOWN') {
            if (enemy.stateTimer <= 0) {
              enemy.state = 'CHASE';
              enemy.stateTimer = 1.6 + Math.random() * 1.2;
            }
          }

          // Contact / Charge damage check against player
          const postDx = state.playerPos.x - enemy.x;
          const postDz = state.playerPos.z - enemy.z;
          const postDist = Math.hypot(postDx, postDz);
          if (postDist <= state.playerPos.radius + enemy.radius + 0.14 && state.invulnTimer <= 0) {
            state.hp = Math.max(0, state.hp - enemy.damage);
            state.invulnTimer = 0.95;
            state.screenShake = 0.35;
            soundEngine.playHitImpact(true);
            hero.setExpression('shocked');
            state.heroExprTimer = 0.85;

            const knorm = Math.max(0.001, postDist);
            state.playerVel.vx = (postDx / knorm) * 7.5;
            state.playerVel.vz = (postDz / knorm) * 7.5;

            state.addFloatingDamage(
              `-${enemy.damage} ♥`,
              state.playerPos.x,
              1.6,
              state.playerPos.z,
              '#fb7185'
            );

            if (state.hp <= 0) {
              state.mode = 'DEFEAT';
              setHud((prev) => ({ ...prev, hp: 0, mode: 'DEFEAT' }));
            } else {
              setHud((prev) => ({ ...prev, hp: state.hp }));
            }
          }
        }

        // STRICT IMPASSABLE COLLISION-RESOLUTION PASS EVERY FRAME
        runCollisionResolutionPass(
          state.playerPos,
          aliveEnemies,
          activeLevel.npcs.map((n) => ({ x: n.x, z: n.z, radius: n.radius, immovable: true })),
          activeLevel.aabbs,
          activeLevel.bounds
        );

        hero.group.position.set(state.playerPos.x, 0, state.playerPos.z);
        hero.group.rotation.y = state.playerPos.rotY;

        const attackProgress = state.attackTimer > 0 ? 1 - state.attackTimer / 0.25 : 0;
        hero.update(elapsed, dt, moveLen > 0.05, attackProgress);

        aliveEnemies.forEach((e) => {
          e.mesh.position.x = e.x;
          e.mesh.position.z = e.z;
        });

        let nearDoor: DoorTrigger | null = null;
        let minDoorDist = Infinity;
        for (const d of activeLevel.doors) {
          const dist = Math.hypot(d.x - state.playerPos.x, d.z - state.playerPos.z);
          if (dist <= d.radius && dist < minDoorDist) {
            nearDoor = d;
            minDoorDist = dist;
          }
        }

        let speechBubble: HUDState['activeSpeechBubble'] = null;
        if (activeLevel.npcs.length > 0) {
          const npc = activeLevel.npcs[0];
          const distToNpc = Math.hypot(npc.x - state.playerPos.x, npc.z - state.playerPos.z);
          if (distToNpc < 9.5 || state.introPanTimer > 0) {
            _projVec.set(npc.x, 2.35, npc.z);
            _projVec.project(camera);
            if (_projVec.z < 1) {
              speechBubble = {
                speaker: npc.name,
                text: npc.speech,
                screenX: (_projVec.x * 0.5 + 0.5) * window.innerWidth,
                screenY: (-_projVec.y * 0.5 + 0.5) * window.innerHeight,
              };
            }
          }
        }

        setHud((prev) => {
          const doorChanged = prev.nearbyDoor?.id !== nearDoor?.id;
          const bubbleChanged =
            prev.activeSpeechBubble?.text !== speechBubble?.text ||
            Math.abs((prev.activeSpeechBubble?.screenX ?? 0) - (speechBubble?.screenX ?? 0)) > 2;
          if (!doorChanged && !bubbleChanged) return prev;
          return {
            ...prev,
            nearbyDoor: nearDoor,
            activeSpeechBubble: speechBubble,
          };
        });

        if (state.introPanTimer > 0 && activeLevel.introPanTarget) {
          _camTargetPos.set(
            activeLevel.introPanTarget.x,
            activeLevel.introPanTarget.y + 4.8,
            activeLevel.introPanTarget.z + 7.2
          );
          _camLookTarget.set(
            activeLevel.introPanTarget.x,
            activeLevel.introPanTarget.y,
            activeLevel.introPanTarget.z
          );
        } else {
          _camTargetPos.set(state.playerPos.x, 7.2, state.playerPos.z + 9.2);
          _camLookTarget.set(state.playerPos.x, 1.1, state.playerPos.z - 0.8);
        }

        if (state.screenShake > 0) {
          state.screenShake = Math.max(0, state.screenShake - dt * 1.8);
          _camTargetPos.x += (Math.random() - 0.5) * state.screenShake;
          _camTargetPos.y += (Math.random() - 0.5) * state.screenShake;
        }

        camera.position.lerp(_camTargetPos, 1 - Math.exp(-5.5 * dt));
        _currentLookAt.lerp(_camLookTarget, 1 - Math.exp(-7.0 * dt));
        camera.lookAt(_currentLookAt);
      }

      // Update soft circular radial-gradient sprite bursts
      for (let i = particleBursts.length - 1; i >= 0; i--) {
        const p = particleBursts[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          scene.remove(p.sprite);
          p.sprite.material.dispose();
          particleBursts.splice(i, 1);
          continue;
        }
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        const ratio = 1 - p.age / p.maxAge;
        p.sprite.scale.setScalar(p.baseScale * ratio);
        p.sprite.material.opacity = ratio * 0.88;
      }

      // Update weapon swing VFX
      for (let i = swingEffects.length - 1; i >= 0; i--) {
        const sw = swingEffects[i];
        sw.age += dt;
        if (sw.age >= sw.maxAge) {
          scene.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          (sw.mesh.material as THREE.Material).dispose();
          swingEffects.splice(i, 1);
          continue;
        }
        const t = sw.age / sw.maxAge;
        sw.mesh.scale.setScalar(0.35 + t * 0.75);
        (sw.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.88;
      }

      // Update floating medieval damage numbers
      if (state.floatingDamages.length > 0) {
        const projected: Array<{
          id: number;
          text: string;
          screenX: number;
          screenY: number;
          color: string;
          isCrit?: boolean;
        }> = [];
        for (let i = state.floatingDamages.length - 1; i >= 0; i--) {
          const fd = state.floatingDamages[i];
          fd.age += dt;
          fd.y += dt * 1.45;
          if (fd.age >= 0.85) {
            state.floatingDamages.splice(i, 1);
            continue;
          }
          _projVec.set(fd.x, fd.y, fd.z);
          _projVec.project(camera);
          if (_projVec.z < 1) {
            projected.push({
              id: fd.id,
              text: fd.text,
              screenX: (_projVec.x * 0.5 + 0.5) * window.innerWidth,
              screenY: (-_projVec.y * 0.5 + 0.5) * window.innerHeight,
              color: fd.color,
              isCrit: fd.isCrit,
            });
          }
        }
        setScreenDamages(projected);
      } else {
        setScreenDamages((prev) => (prev.length > 0 ? [] : prev));
      }

      // Render with EffectComposer + UnrealBloomPass on GPU, or direct fallback on software WebGL
      if (isSoftwareGl) {
        renderer.render(scene, camera);
        afterDraw(tick);
      } else {
        composer.render();
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('touchstart', onFirstTouch);
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onResize);
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e0a0d]">
      {/* Dedicated WebGL Canvas Container outside React re-rendering tree */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full z-0" />

      {/* Medieval Main Menu, 5-Shot Cutscene Bar & RPG HUD */}
      <MedievalHUD
        hud={hud}
        floatingDamages={screenDamages}
        onStartQuest={() => engineRef.current?.startCutscene()}
        onToggleMute={() => {
          const muted = soundEngine.toggleMute();
          setHud((prev) => ({ ...prev, isMuted: muted }));
        }}
        onAdvanceCutscene={() => engineRef.current?.advanceCutscene()}
        onSkipCutscene={() => engineRef.current?.skipCutscene()}
        onSelectWeapon={(id) => engineRef.current?.selectWeapon(id)}
        onTriggerAttack={() => engineRef.current?.triggerAttack()}
        onTriggerDash={() => engineRef.current?.triggerDash()}
        onTriggerDoor={() => engineRef.current?.triggerDoor()}
        onTouchJoystickMove={(dx, dz) => {
          if (engineRef.current) {
            engineRef.current.touchMove = { dx, dz };
          }
        }}
        onDismissLootModal={() => {
          soundEngine.playUIClick();
          setHud((prev) => ({ ...prev, lootModal: null }));
        }}
        onRespawnOrRetry={() => engineRef.current?.respawnTrial()}
        onReturnToSanctuary={() => {
          if (engineRef.current) {
            engineRef.current.hp = engineRef.current.maxHp;
            engineRef.current.mode = 'PLAYING';
            engineRef.current.loadScene('CASTLE_HUB');
            setHud((prev) => ({ ...prev, mode: 'PLAYING', hp: engineRef.current!.hp }));
          }
        }}
      />
    </main>
  );
}
