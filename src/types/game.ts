import * as THREE from 'three';

export type GameMode = 'MENU' | 'CUTSCENE' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export type SceneId =
  | 'CUTSCENE'
  | 'CASTLE_HUB'
  | 'WING1_CORRIDOR'
  | 'DOOR_1_1'
  | 'DOOR_1_2'
  | 'DOOR_1_3';

export type WeaponId = 1 | 2 | 3 | 4 | 5;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  title: string;
  description: string;
  damage: number;
  range: number;
  arcAngle: number; // radians
  cooldown: number;
  knockback: number;
  unlocked: boolean;
  color: string;
}

export interface RelicDef {
  id: 'wind_stride' | 'golden_heart' | 'ember_crest';
  name: string;
  description: string;
  unlocked: boolean;
  color: string;
}

export interface AABBBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface DoorTrigger {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  targetScene?: SceneId;
  locked: boolean;
  lockedMessage?: string;
  completed?: boolean;
  portalColor: number;
}

export type EnemyKind = 'BOAR' | 'IMP' | 'ALPHA_BOAR';

export type EnemyState =
  | 'IDLE'
  | 'CHASE'
  | 'TELEGRAPH_CHARGE'
  | 'CHARGING'
  | 'TELEGRAPH_SLAM'
  | 'SLAMMING'
  | 'COOLDOWN'
  | 'HURT';

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  name: string;
  mesh: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  state: EnemyState;
  stateTimer: number;
  chargeDirX: number;
  chargeDirZ: number;
  hitFlashTimer: number;
  animTime: number;
  telegraphMesh?: THREE.Mesh;
  eyeMeshes: THREE.Mesh[];
  legGroups: THREE.Object3D[];
}

export interface NPCEntity {
  id: string;
  name: string;
  mesh: THREE.Group;
  x: number;
  z: number;
  radius: number;
  speech: string;
}

export interface FloatingDamage {
  id: number;
  text: string;
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  isCrit?: boolean;
}

export interface LootModalInfo {
  title: string;
  subtitle: string;
  description: string;
  type: 'WEAPON' | 'RELIC' | 'CRYSTAL';
  accentColor: string;
}

export interface CutsceneShot {
  index: number;
  title: string;
  speaker: string;
  speakerRole: 'HERO' | 'WITCH' | 'SANCTUARY';
  text: string;
  camPos: [number, number, number];
  camLook: [number, number, number];
}

export interface HUDState {
  mode: GameMode;
  sceneId: SceneId;
  sceneTitle: string;
  questText: string;
  hp: number;
  maxHp: number;
  equippedWeapon: WeaponId;
  weapons: WeaponDef[];
  relics: RelicDef[];
  crystals: {
    amber: boolean;
    emerald: boolean;
    sapphire: boolean;
  };
  CompletedDoors: {
    door1_1: boolean;
    door1_2: boolean;
    door1_3: boolean;
  };
  nearbyDoor: DoorTrigger | null;
  activeSpeechBubble: {
    speaker: string;
    text: string;
    screenX: number;
    screenY: number;
  } | null;
  bossHp: {
    name: string;
    hp: number;
    maxHp: number;
  } | null;
  cutsceneShot: number;
  cutsceneTypedText: string;
  cutsceneFullText: string;
  cutsceneSpeaker: string;
  cutsceneRole: 'HERO' | 'WITCH' | 'SANCTUARY';
  lootModal: LootModalInfo | null;
  statusBanner: string | null;
  isMuted: boolean;
  showTouchControls: boolean;
  dashCooldownRatio: number;
  attackCooldownRatio: number;
}
