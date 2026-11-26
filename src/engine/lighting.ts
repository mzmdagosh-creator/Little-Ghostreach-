import * as THREE from 'three';
import { getRadialGlowTexture, getToonGradientTexture } from './textures';

export interface TorchFixture {
  group: THREE.Group;
  light: THREE.PointLight;
  flameMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  embers: THREE.Sprite[];
  baseIntensity: number;
  phase: number;
}

export interface LightingRig {
  group: THREE.Group;
  torches: TorchFixture[];
  dustMotes: THREE.Points | null;
  skyShaderMat: THREE.ShaderMaterial | null;
  update: (time: number, dt: number) => void;
}

export function createWallTorch(
  x: number,
  y: number,
  z: number,
  rotY: number = 0,
  withPointLight: boolean = true
): TorchFixture {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  // Wrought iron wall sconce with curved S-bracket (TubeGeometry)
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x26252f,
    roughness: 0.36,
    metalness: 0.88,
  });

  // Escutcheon backplate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.08), ironMat);
  plate.castShadow = true;
  group.add(plate);

  // Curved S-scroll wrought-iron arm
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, 0.04),
    new THREE.Vector3(0, 0.05, 0.28),
    new THREE.Vector3(0, 0.28, 0.44),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 12, 0.036, 8, false);
  const armMesh = new THREE.Mesh(armGeo, ironMat);
  armMesh.castShadow = true;
  group.add(armMesh);

  // Flared iron torch basket (LatheGeometry)
  const cupPoints = [
    new THREE.Vector2(0.02, 0),
    new THREE.Vector2(0.05, 0.14),
    new THREE.Vector2(0.13, 0.34),
    new THREE.Vector2(0.16, 0.42),
  ];
  const cupGeo = new THREE.LatheGeometry(cupPoints, 10);
  const cup = new THREE.Mesh(cupGeo, ironMat);
  cup.position.set(0, 0.16, 0.44);
  group.add(cup);

  // Glowing stylized cel-shaded flame core (high emissiveIntensity 2.2 for UnrealBloomPass)
  const flamePoints = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11, 0.12),
    new THREE.Vector2(0.08, 0.28),
    new THREE.Vector2(0.0, 0.44),
  ];
  const flameGeo = new THREE.LatheGeometry(flamePoints, 10);
  const flameMat = new THREE.MeshToonMaterial({
    color: 0xffd166,
    gradientMap: getToonGradientTexture(),
    emissive: 0xff7b1c,
    emissiveIntensity: 2.2,
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.position.set(0, 0.54, 0.45);
  group.add(flameMesh);

  // Soft circular radial-gradient glow halo sprite
  const spriteMat = new THREE.SpriteMaterial({
    map: getRadialGlowTexture(),
    color: 0xff9233,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloSprite = new THREE.Sprite(spriteMat);
  haloSprite.position.set(0, 0.68, 0.46);
  haloSprite.scale.set(1.45, 1.45, 1.45);
  group.add(haloSprite);

  // PointLight (#ff8c2b)
  const light = new THREE.PointLight(0xff8c2b, withPointLight ? 2.2 : 0, 13, 1.6);
  light.position.set(0, 0.72, 0.58);
  group.add(light);

  // Rising soft circular radial-gradient ember sprites (NO sphere/cube particles)
  const embers: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const emberMat = new THREE.SpriteMaterial({
      map: getRadialGlowTexture(),
      color: i % 2 === 0 ? 0xffbe55 : 0xff6a1a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ember = new THREE.Sprite(emberMat);
    ember.position.set(
      (Math.random() - 0.5) * 0.16,
      0.65 + i * 0.22,
      0.45 + (Math.random() - 0.5) * 0.14
    );
    ember.scale.setScalar(0.14 - i * 0.02);
    group.add(ember);
    embers.push(ember);
  }

  return {
    group,
    light,
    flameMesh,
    haloSprite,
    embers,
    baseIntensity: withPointLight ? 2.2 : 0,
    phase: Math.random() * Math.PI * 2,
  };
}

export function createWindowGodRay(x: number, y: number, z: number, rotZ: number = -0.35): THREE.Mesh {
  const geo = new THREE.ConeGeometry(1.8, 8.5, 16, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x7ba4ff,
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rotZ;
  return mesh;
}

// Custom vertical-gradient dusk/night sky shader dome with twinkling stars and a glowing full moon
function createStylizedSkyDome(isOrchardDusk: boolean): {
  skyGroup: THREE.Group;
  skyShaderMat: THREE.ShaderMaterial;
} {
  const skyGroup = new THREE.Group();

  const topColor = isOrchardDusk ? new THREE.Color(0x0b081a) : new THREE.Color(0x130d26);
  const midColor = isOrchardDusk ? new THREE.Color(0x231942) : new THREE.Color(0x3a244f);
  const horizonColor = isOrchardDusk ? new THREE.Color(0x4b3366) : new THREE.Color(0x8c4f56);

  const skyShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: topColor },
      uMidColor: { value: midColor },
      uHorizonColor: { value: horizonColor },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth stylized vertical dusk/night gradient
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.32, h));
        col = mix(col, uTopColor, smoothstep(0.32, 0.85, h));

        // Procedural twinkling starfield in upper sky
        if (h > 0.12) {
          vec3 grid = floor(dir * 170.0);
          float n = hash(grid);
          if (n > 0.992) {
            float twinkle = 0.55 + 0.45 * sin(uTime * 3.5 + n * 120.0);
            float fade = smoothstep(0.12, 0.35, h);
            col += vec3(1.0, 0.96, 0.86) * twinkle * fade * 1.35;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(82, 28, 20), skyShaderMat);
  skyGroup.add(domeMesh);

  // Glowing Full Moon with soft outer radial halo
  const moonPos = new THREE.Vector3(-24, 34, -52);
  const moonDiscMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49e,
    emissiveIntensity: 2.1, // Blooms gently via UnrealBloomPass
    roughness: 0.2,
  });
  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(3.6, 20, 20), moonDiscMat);
  moonDisc.position.copy(moonPos);
  skyGroup.add(moonDisc);

  const moonHaloMat = new THREE.SpriteMaterial({
    map: getRadialGlowTexture(),
    color: 0xffdfa0,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.position.copy(moonPos);
  moonHalo.scale.set(22, 22, 1);
  skyGroup.add(moonHalo);

  return { skyGroup, skyShaderMat };
}

export function setupCastleInteriorLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  torchPositions: Array<{ x: number; y: number; z: number; rotY: number; activeLight?: boolean }>
): LightingRig {
  const group = new THREE.Group();
  scene.background = new THREE.Color(0x0d0e18);
  scene.fog = new THREE.FogExp2(0x0d0e18, 0.022);

  // Stylized dusk/night sky dome visible through open moonlit road & high arches
  const { skyGroup, skyShaderMat } = createStylizedSkyDome(true);
  group.add(skyGroup);

  // Dim cool-indigo HemisphereLight (#3e4f82 / #1a1410, intensity 0.65)
  const hemi = new THREE.HemisphereLight(0x4b5f9e, 0x1e1712, 0.68);
  group.add(hemi);

  // Moonlit DirectionalLight with soft shadows
  const dirLight = new THREE.DirectionalLight(0x9bb6ff, 0.92);
  dirLight.position.set(10, 22, 12);
  dirLight.castShadow = !isSoftwareGl;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 60;
  const d = 24;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  group.add(dirLight);

  const torches: TorchFixture[] = [];
  torchPositions.forEach((tp) => {
    const t = createWallTorch(tp.x, tp.y, tp.z, tp.rotY, tp.activeLight ?? true);
    group.add(t.group);
    torches.push(t);
  });

  // Soft circular radial-gradient floating dust motes
  const moteCount = 95;
  const positions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 24;
    positions[i * 3 + 1] = 0.6 + Math.random() * 6.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: getRadialGlowTexture(),
    color: 0xffe4b5,
    size: 0.28,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  group.add(dustMotes);

  scene.add(group);

  return {
    group,
    torches,
    dustMotes,
    skyShaderMat,
    update(time: number, dt: number) {
      skyShaderMat.uniforms.uTime.value = time;
      torches.forEach((t) => {
        const flicker =
          Math.sin(time * 9.5 + t.phase) * 0.15 +
          Math.cos(time * 16.2 + t.phase * 1.7) * 0.08;
        if (t.baseIntensity > 0) {
          t.light.intensity = t.baseIntensity + flicker;
        }
        t.flameMesh.scale.set(
          1 + flicker * 0.25,
          1 + Math.sin(time * 12 + t.phase) * 0.18,
          1 + flicker * 0.25
        );
        t.embers.forEach((e, idx) => {
          e.position.y += dt * (0.48 + idx * 0.12);
          e.position.x = Math.sin(time * 5 + idx * 1.7 + t.phase) * 0.08;
          if (e.position.y > 1.45) {
            e.position.y = 0.58;
          }
        });
      });
      if (dustMotes) {
        dustMotes.rotation.y = time * 0.025;
      }
    },
  };
}

export function setupOutdoorArenaLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  theme: 'GOLDEN_HOUR' | 'DUSK_ORCHARD',
  torchPositions: Array<{ x: number; y: number; z: number; rotY: number }> = []
): LightingRig {
  const group = new THREE.Group();

  const isOrchard = theme === 'DUSK_ORCHARD';
  const fogColor = isOrchard ? 0x24193c : 0x3b2646;
  scene.background = new THREE.Color(fogColor);
  scene.fog = new THREE.FogExp2(fogColor, 0.017);

  // Stylized custom shader sky dome with twinkling stars and glowing full moon
  const { skyGroup, skyShaderMat } = createStylizedSkyDome(isOrchard);
  group.add(skyGroup);

  // Sky / ground HemisphereLight
  const hemi = new THREE.HemisphereLight(
    isOrchard ? 0x7464b0 : 0xffbe78,
    0x2a3b1e,
    isOrchard ? 0.82 : 1.0
  );
  group.add(hemi);

  // Warm golden-hour / dusk directional sunlight with shadows
  const sun = new THREE.DirectionalLight(isOrchard ? 0xcab5ff : 0xffc278, isOrchard ? 1.25 : 1.65);
  sun.position.set(-16, 22, -12);
  sun.castShadow = !isSoftwareGl;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  const d = 24;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  group.add(sun);

  const torches: TorchFixture[] = [];
  torchPositions.forEach((tp) => {
    const t = createWallTorch(tp.x, tp.y, tp.z, tp.rotY, true);
    group.add(t.group);
    torches.push(t);
  });

  // Outdoor drifting firefly / dust mote sprites
  const moteCount = 65;
  const positions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 24;
    positions[i * 3 + 1] = 0.5 + Math.random() * 4.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: getRadialGlowTexture(),
    color: isOrchard ? 0xaef6ff : 0xffe299,
    size: 0.32,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  group.add(dustMotes);

  scene.add(group);

  return {
    group,
    torches,
    dustMotes,
    skyShaderMat,
    update(time: number, dt: number) {
      skyShaderMat.uniforms.uTime.value = time;
      torches.forEach((t) => {
        const flicker = Math.sin(time * 10 + t.phase) * 0.16;
        t.light.intensity = t.baseIntensity + flicker;
        t.flameMesh.scale.set(1 + flicker * 0.2, 1 + flicker * 0.25, 1 + flicker * 0.2);
        t.embers.forEach((e, idx) => {
          e.position.y += dt * (0.48 + idx * 0.12);
          e.position.x = Math.sin(time * 5 + idx * 1.5 + t.phase) * 0.08;
          if (e.position.y > 1.45) e.position.y = 0.58;
        });
      });
      if (dustMotes) {
        dustMotes.rotation.y = time * 0.03;
      }
    },
  };
}
