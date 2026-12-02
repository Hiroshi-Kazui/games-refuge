import * as THREE from 'three';
import { CITY_HALF_EXTENT, type CityBlock, type ClueSpot, type ExplorationState } from '../../core/exploration';
import { computeSafeRadiusRatio } from '../../core/sanctuary';
import type { OpenWorldEnvironment3D } from './types3d';

function createCityGroundTexture(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#182032';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 14})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#1f293d';
  ctx.fillRect(0, 210, 512, 92);
  ctx.fillRect(210, 0, 92, 512);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.44)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(168, 220 + i * 13, 30, 7);
    ctx.fillRect(314, 220 + i * 13, 30, 7);
    ctx.fillRect(220 + i * 13, 168, 7, 30);
    ctx.fillRect(220 + i * 13, 314, 7, 30);
  }

  ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
  for (let p = 10; p < 155; p += 36) {
    ctx.fillRect(254, p, 4, 20);
    ctx.fillRect(254, 512 - p - 20, 4, 20);
    ctx.fillRect(p, 254, 20, 4);
    ctx.fillRect(512 - p - 20, 254, 20, 4);
  }

  const rc = document.createElement('canvas');
  rc.width = 256;
  rc.height = 256;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#888888';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 44; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const pr = 12 + Math.random() * 34;
    const g = rctx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, '#141414');
    g.addColorStop(1, 'rgba(136,136,136,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.arc(px, py, pr, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(12, 12);

  return { map, roughnessMap };
}

function createBuildingFacadeTexture(style: CityBlock['style']): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  const baseBg =
    style === 'shop' ? '#1e273a' : style === 'office' ? '#172338' : style === 'ruin' ? '#1d222e' : '#1b2436';
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 384; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const cols = style === 'office' ? 6 : 4;
  const rows = style === 'shop' ? 5 : 6;
  const padX = 16;
  const cellW = (256 - padX * 2) / cols;
  const cellH = 44;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const wx = padX + col * cellW + 5;
      const wy = 24 + r * cellH;
      const ww = cellW - 10;
      const wh = 26;
      const roll = ((r * 13 + col * 7 + (style.length * 5)) % 11) / 11;
      if (roll < 0.34) {
        ctx.fillStyle = '#fde68a';
      } else if (roll < 0.5) {
        ctx.fillStyle = '#7dd3fc';
      } else if (roll < 0.62) {
        ctx.fillStyle = '#fb923c';
      } else {
        ctx.fillStyle = '#0f172a';
      }
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }

  if (style === 'shop') {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(10, 304, 236, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('非常時 商店街', 128, 326);

    ctx.fillStyle = '#334155';
    ctx.fillRect(18, 342, 220, 42);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    ctx.fillRect(28, 348, 72, 30);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(96, 332, 64, 52);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.fillRect(104, 340, 48, 22);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(
  bgHex: string,
  title: string,
  sub: string,
  textHex = '#ffffff',
  borderHex = '#93c5fd',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 76px "Yu Gothic UI", sans-serif';
  ctx.fillText(title, 256, 78);

  ctx.font = '700 25px "Yu Gothic UI", sans-serif';
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText(sub, 256, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDarkWallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, 'rgba(10, 4, 24, 0.9)');
  grad.addColorStop(0.45, 'rgba(34, 14, 66, 0.52)');
  grad.addColorStop(0.85, 'rgba(14, 6, 30, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * 256;
    const h = 110 + Math.sin(i * 1.7) * 55;
    const g = ctx.createLinearGradient(x, 256, x, 256 - h);
    g.addColorStop(0, 'rgba(139, 92, 246, 0.35)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 256 - h, 8, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  return tex;
}

interface ClueVisual {
  id: string;
  group: THREE.Group;
  orb: THREE.Mesh;
  pillarMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
}

export function createOpenWorldEnvironment3D(scene: THREE.Scene): OpenWorldEnvironment3D {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const dynamicWorldGroup = new THREE.Group();
  root.add(dynamicWorldGroup);
  const dynamicDisposables: Array<{ dispose: () => void }> = [];

  const fog = new THREE.FogExp2(0x0d162c, 0.0082);
  scene.fog = fog;
  scene.background = new THREE.Color(0x0b1326);

  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.45);
  root.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xdbeafe, 1.5);
  dirLight.position.set(28, 52, 26);
  root.add(dirLight);

  const lightningLight = new THREE.DirectionalLight(0xf0f9ff, 0);
  lightningLight.position.set(-34, 68, -42);
  root.add(lightningLight);

  const { map: groundMap, roughnessMap: groundRough } = createCityGroundTexture();
  disposables.push(groundMap, groundRough);

  const groundGeo = new THREE.PlaneGeometry(CITY_HALF_EXTENT * 2.6, CITY_HALF_EXTENT * 2.6);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundMap,
    roughnessMap: groundRough,
    roughness: 0.38,
    metalness: 0.28,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);
  disposables.push(groundGeo, groundMat);

  const skyGeo = new THREE.CylinderGeometry(235, 250, 95, 28, 1, true);
  const skyMat = new THREE.MeshBasicMaterial({
    color: 0x0a1122,
    side: THREE.BackSide,
    fog: false,
  });
  const skyRing = new THREE.Mesh(skyGeo, skyMat);
  skyRing.position.y = 42;
  root.add(skyRing);
  disposables.push(skyGeo, skyMat);

  const facadeMaterials: Record<CityBlock['style'], THREE.MeshStandardMaterial> = {
    apartment: new THREE.MeshStandardMaterial({
      map: createBuildingFacadeTexture('apartment'),
      emissive: 0x1e293b,
      emissiveIntensity: 0.55,
      roughness: 0.72,
    }),
    shop: new THREE.MeshStandardMaterial({
      map: createBuildingFacadeTexture('shop'),
      emissive: 0x1e293b,
      emissiveIntensity: 0.68,
      roughness: 0.65,
    }),
    office: new THREE.MeshStandardMaterial({
      map: createBuildingFacadeTexture('office'),
      emissive: 0x172554,
      emissiveIntensity: 0.58,
      roughness: 0.45,
      metalness: 0.35,
    }),
    ruin: new THREE.MeshStandardMaterial({
      map: createBuildingFacadeTexture('ruin'),
      emissive: 0x111827,
      emissiveIntensity: 0.45,
      roughness: 0.85,
    }),
  };
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  Object.values(facadeMaterials).forEach((m) => {
    if (m.map) disposables.push(m.map);
    disposables.push(m);
  });
  disposables.push(roofMat);

  const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 8.6, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.38 });
  const lampConeGeo = new THREE.ConeGeometry(4.4, 8.4, 16, 1, true);
  const lampConeMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bulbGeo = new THREE.SphereGeometry(0.45, 10, 10);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const redBulbMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const tentSignTex = createSignTexture('#1e40af', '物資配布所', 'RELIEF SUPPLIES', '#ffffff', '#60a5fa');
  const tentMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.72 });
  const tentRoofGeo = new THREE.ConeGeometry(4.2, 2.0, 4);
  tentRoofGeo.rotateY(Math.PI / 4);
  const tentPillarGeo = new THREE.CylinderGeometry(0.1, 0.1, 2.7, 6);
  const tentBannerGeo = new THREE.PlaneGeometry(5.2, 1.4);
  const tentBannerMat = new THREE.MeshBasicMaterial({ map: tentSignTex, side: THREE.DoubleSide });
  disposables.push(
    poleGeo,
    poleMat,
    lampConeGeo,
    lampConeMat,
    bulbGeo,
    bulbMat,
    redBulbMat,
    tentSignTex,
    tentMat,
    tentRoofGeo,
    tentPillarGeo,
    tentBannerGeo,
    tentBannerMat,
  );

  const lampCoords = [-56, -16, 16, 56];
  const spinningBeacons: THREE.Mesh[] = [];
  for (const lx of lampCoords) {
    for (const lz of lampCoords) {
      if (Math.abs(lx) === 56 && Math.abs(lz) === 56) continue;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(lx, 4.3, lz);
      root.add(pole);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lx, 8.5, lz);
      root.add(bulb);

      const cone = new THREE.Mesh(lampConeGeo, lampConeMat);
      cone.position.set(lx, 4.2, lz);
      root.add(cone);

      if (Math.abs(lx) === 16 && Math.abs(lz) === 16) {
        const rb = new THREE.Mesh(bulbGeo, redBulbMat);
        rb.position.set(lx + (lx > 0 ? 1.5 : -1.5), 2.1, lz);
        root.add(rb);
        spinningBeacons.push(rb);
      }
    }
  }

  const tent = new THREE.Group();
  tent.position.set(-15, 0, -9);
  for (const [px, pz] of [
    [-2.5, -2.5],
    [2.5, -2.5],
    [-2.5, 2.5],
    [2.5, 2.5],
  ] as const) {
    const leg = new THREE.Mesh(tentPillarGeo, poleMat);
    leg.position.set(px, 1.35, pz);
    tent.add(leg);
  }
  const tRoof = new THREE.Mesh(tentRoofGeo, tentMat);
  tRoof.position.y = 3.55;
  tent.add(tRoof);
  const tBanner = new THREE.Mesh(tentBannerGeo, tentBannerMat);
  tBanner.position.set(0, 2.35, 2.62);
  tent.add(tBanner);
  root.add(tent);

  const shelterGroup = new THREE.Group();
  root.add(shelterGroup);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3f24, roughness: 0.75 });
  const warmDoorMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const shelterSignTex = createSignTexture('#1d4ed8', '避難所', 'EVACUATION SHELTER / REFUGE');
  const shelterSignMat = new THREE.MeshBasicMaterial({ map: shelterSignTex });
  disposables.push(stoneMat, woodMat, warmDoorMat, shelterSignTex, shelterSignMat);

  const sBaseGeo = new THREE.BoxGeometry(22, 1.4, 16);
  const sWallGeo = new THREE.BoxGeometry(18, 9.6, 12);
  const sRoofGeo = new THREE.ConeGeometry(14.5, 6.4, 4);
  sRoofGeo.rotateY(Math.PI / 4);
  const sDoorGeo = new THREE.PlaneGeometry(7.2, 6.8);
  const sSignGeo = new THREE.PlaneGeometry(14, 4.6);
  const sBeaconGeo = new THREE.CylinderGeometry(2.8, 5.4, 180, 20, 1, true);
  const sBeaconMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sShieldGeo = new THREE.SphereGeometry(14, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const sShieldMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.3,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(sBaseGeo, sWallGeo, sRoofGeo, sDoorGeo, sSignGeo, sBeaconGeo, sBeaconMat, sShieldGeo, sShieldMat);

  const sBase = new THREE.Mesh(sBaseGeo, stoneMat);
  sBase.position.y = 0.7;
  shelterGroup.add(sBase);

  const bedrockGeo = new THREE.DodecahedronGeometry(8.5, 0);
  const bedrockMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 });
  disposables.push(bedrockGeo, bedrockMat);
  for (const [rx, rz, rs] of [
    [-9.5, -1, 1.05],
    [9.5, -1, 1.05],
    [0, -7, 1.2],
  ] as const) {
    const rock = new THREE.Mesh(bedrockGeo, bedrockMat);
    rock.scale.set(rs * 1.15, rs * 0.42, rs);
    rock.position.set(rx, 1.2, rz);
    shelterGroup.add(rock);
  }
  const sWall = new THREE.Mesh(sWallGeo, stoneMat);
  sWall.position.set(0, 5.9, -1.5);
  shelterGroup.add(sWall);
  const sRoof = new THREE.Mesh(sRoofGeo, roofMat);
  sRoof.position.set(0, 13.6, -1.5);
  shelterGroup.add(sRoof);
  const sDoor = new THREE.Mesh(sDoorGeo, warmDoorMat);
  sDoor.position.set(0, 4.5, 4.56);
  shelterGroup.add(sDoor);
  const sSign = new THREE.Mesh(sSignGeo, shelterSignMat);
  sSign.position.set(0, 10.9, 4.7);
  shelterGroup.add(sSign);
  const sBeacon = new THREE.Mesh(sBeaconGeo, sBeaconMat);
  sBeacon.position.set(0, 90, 1);
  shelterGroup.add(sBeacon);
  const sShield = new THREE.Mesh(sShieldGeo, sShieldMat);
  sShield.position.set(0, 0, 2);
  sShield.visible = false;
  shelterGroup.add(sShield);
  const shelterLight = new THREE.PointLight(0xfbbf24, 30, 88, 1.2);
  shelterLight.position.set(0, 7.5, 10);
  shelterGroup.add(shelterLight);

  const trailGroup = new THREE.Group();
  root.add(trailGroup);
  const trailOrbGeo = new THREE.SphereGeometry(0.45, 10, 10);
  const trailOrbMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(trailOrbGeo, trailOrbMat);
  const trailOrbs: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(trailOrbGeo, trailOrbMat);
    trailGroup.add(m);
    trailOrbs.push(m);
  }

  const darknessGroup = new THREE.Group();
  root.add(darknessGroup);
  const darkWallTex = createDarkWallTexture();
  disposables.push(darkWallTex);

  const darkCylGeo = new THREE.CylinderGeometry(1, 1, 16, 40, 1, true);
  const darkCylMat = new THREE.MeshBasicMaterial({
    map: darkWallTex,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const darkCyl = new THREE.Mesh(darkCylGeo, darkCylMat);
  darkCyl.position.y = 8;
  darknessGroup.add(darkCyl);
  disposables.push(darkCylGeo, darkCylMat);

  const boundaryRingGeo = new THREE.RingGeometry(0.955, 1.0, 48);
  boundaryRingGeo.rotateX(-Math.PI / 2);
  const boundaryRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const boundaryRing = new THREE.Mesh(boundaryRingGeo, boundaryRingMat);
  boundaryRing.position.y = 0.1;
  darknessGroup.add(boundaryRing);
  disposables.push(boundaryRingGeo, boundaryRingMat);

  const rainCount = 920;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainMeta: Array<{ ox: number; oy: number; oz: number; speed: number; len: number }> = [];
  for (let i = 0; i < rainCount; i++) {
    rainMeta.push({
      ox: (Math.random() - 0.5) * 74,
      oy: Math.random() * 28,
      oz: (Math.random() - 0.5) * 76 - 10,
      speed: 26 + Math.random() * 14,
      len: 1.5 + Math.random() * 1.4,
    });
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  root.add(rainLines);
  disposables.push(rainGeo, rainMat);

  const boltGeo = new THREE.BufferGeometry();
  const boltPts = new Float32Array(12 * 3);
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPts, 3));
  const boltMat = new THREE.LineBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0 });
  const boltLine = new THREE.Line(boltGeo, boltMat);
  boltLine.frustumCulled = false;
  root.add(boltLine);
  disposables.push(boltGeo, boltMat);

  let clueVisuals: ClueVisual[] = [];
  let wideArchMat: THREE.MeshBasicMaterial | null = null;
  let wideCrowdMeshes: Array<{ mesh: THREE.Group; baseOffset: number }> = [];
  let narrowArchMat: THREE.MeshBasicMaterial | null = null;
  let sandHouseGroup: THREE.Group | null = null;
  let shieldVisuals: Array<{ id: string; group: THREE.Group; emblem: THREE.Mesh }> = [];
  let oasisRingMesh: THREE.Mesh | null = null;
  let oasisRingMat: THREE.MeshBasicMaterial | null = null;
  let lastBoltTrigger = 0;

  function clearDynamicWorld(): void {
    while (dynamicWorldGroup.children.length > 0) {
      dynamicWorldGroup.remove(dynamicWorldGroup.children[0]!);
    }
    dynamicDisposables.forEach((d) => d.dispose());
    dynamicDisposables.length = 0;
    clueVisuals = [];
    wideArchMat = null;
    wideCrowdMeshes = [];
    narrowArchMat = null;
    sandHouseGroup = null;
    shieldVisuals = [];
    oasisRingMesh = null;
    oasisRingMat = null;
  }

  function buildClueMesh(clue: ClueSpot): ClueVisual {
    const isScripture = clue.kind.startsWith('scripture_');
    const accent = isScripture ? 0xfacc15 : 0x38bdf8;
    const g = new THREE.Group();
    g.position.set(clue.x, 0, clue.z);

    const pedGeo = new THREE.CylinderGeometry(0.85, 1.1, 2.2, 8);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.3 });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = 1.1;
    g.add(ped);

    const orbGeo = isScripture ? new THREE.OctahedronGeometry(0.95, 0) : new THREE.BoxGeometry(1.4, 1.2, 0.25);
    const orbMat = new THREE.MeshBasicMaterial({ color: accent });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.y = 3.2;
    g.add(orb);

    const pillarGeo = new THREE.CylinderGeometry(0.28, 0.52, 26, 12, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 13;
    g.add(pillar);

    const ringGeo = new THREE.RingGeometry(2.4, 3.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.12;
    g.add(ring);

    const light = new THREE.PointLight(accent, 8, 22, 1.4);
    light.position.y = 3.8;
    g.add(light);

    dynamicDisposables.push(pedGeo, pedMat, orbGeo, orbMat, pillarGeo, pillarMat, ringGeo, ringMat);
    return { id: clue.id, group: g, orb, pillarMat, ringMat, light };
  }

  return {
    root,
    configureWorld(exploration: ExplorationState) {
      clearDynamicWorld();

      shelterGroup.position.set(exploration.shelterPos.x, 0, exploration.shelterPos.y);
      shelterGroup.rotation.y = Math.atan2(-exploration.shelterPos.x, -exploration.shelterPos.y);

      for (const blk of exploration.blocks) {
        const w = blk.maxX - blk.minX;
        const d = blk.maxZ - blk.minZ;
        const bGeo = new THREE.BoxGeometry(w, blk.height, d);
        dynamicDisposables.push(bGeo);
        const sideMat = facadeMaterials[blk.style];
        const bMesh = new THREE.Mesh(bGeo, [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat]);
        bMesh.position.set((blk.minX + blk.maxX) / 2, blk.height / 2, (blk.minZ + blk.maxZ) / 2);
        dynamicWorldGroup.add(bMesh);
      }

      for (const clue of exploration.clues) {
        const cv = buildClueMesh(clue);
        dynamicWorldGroup.add(cv.group);
        clueVisuals.push(cv);
      }

      const wideGroup = new THREE.Group();
      wideGroup.position.set(exploration.wideRoadGate.x, 0, exploration.wideRoadGate.z);
      const widePillarGeo = new THREE.BoxGeometry(1.4, 9.2, 1.4);
      const wideBeamGeo = new THREE.BoxGeometry(16.8, 1.6, 1.8);
      wideArchMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
      const wideSignTex = createSignTexture('#be185d', '広い道', 'WIDE ROAD — 多くの人が向かう道', '#fff1f2', '#fda4af');
      const wideSignGeo = new THREE.PlaneGeometry(13.2, 3.6);
      const wideSignMat = new THREE.MeshBasicMaterial({ map: wideSignTex, side: THREE.DoubleSide });
      dynamicDisposables.push(widePillarGeo, wideBeamGeo, wideArchMat, wideSignTex, wideSignGeo, wideSignMat);

      for (const sx of [-7.6, 7.6]) {
        const p = new THREE.Mesh(widePillarGeo, wideArchMat);
        p.position.set(sx, 4.6, 0);
        wideGroup.add(p);
      }
      const wideBeam = new THREE.Mesh(wideBeamGeo, wideArchMat);
      wideBeam.position.set(0, 9.2, 0);
      wideGroup.add(wideBeam);
      const wideSign = new THREE.Mesh(wideSignGeo, wideSignMat);
      wideSign.position.set(0, 11.4, 0.95);
      wideGroup.add(wideSign);

      const wideLight = new THREE.PointLight(0xf43f5e, 14, 34, 1.3);
      wideLight.position.set(0, 7.5, 2);
      wideGroup.add(wideLight);

      const crowdBodyGeo = new THREE.CapsuleGeometry(0.42, 1.2, 4, 8);
      const crowdHeadGeo = new THREE.SphereGeometry(0.36, 8, 8);
      const crowdMat = new THREE.MeshBasicMaterial({
        color: 0xfda4af,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      dynamicDisposables.push(crowdBodyGeo, crowdHeadGeo, crowdMat);
      for (let i = 0; i < 8; i++) {
        const fig = new THREE.Group();
        const body = new THREE.Mesh(crowdBodyGeo, crowdMat);
        body.position.y = 1.1;
        const head = new THREE.Mesh(crowdHeadGeo, crowdMat);
        head.position.y = 2.15;
        fig.add(body, head);
        fig.position.set(((i % 4) - 1.5) * 3.1, 0, 6 - Math.floor(i / 4) * 5);
        wideGroup.add(fig);
        wideCrowdMeshes.push({ mesh: fig, baseOffset: i * 1.4 });
      }
      dynamicWorldGroup.add(wideGroup);

      const narrowGroup = new THREE.Group();
      narrowGroup.position.set(exploration.narrowRoadGate.x, 0, exploration.narrowRoadGate.z);
      const narrowPillarGeo = new THREE.BoxGeometry(1.1, 5.8, 1.3);
      const narrowBeamGeo = new THREE.BoxGeometry(6.8, 1.2, 1.4);
      narrowArchMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x475569,
        emissiveIntensity: 0.35,
        roughness: 0.9,
      }) as unknown as THREE.MeshBasicMaterial;
      const narrowSignTex = createSignTexture('#1e293b', '狭い門', 'NARROW GATE', '#fde68a', '#94a3b8');
      const narrowSignGeo = new THREE.PlaneGeometry(5.6, 2.1);
      const narrowSignMat = new THREE.MeshBasicMaterial({ map: narrowSignTex, side: THREE.DoubleSide });
      dynamicDisposables.push(narrowPillarGeo, narrowBeamGeo, narrowArchMat, narrowSignTex, narrowSignGeo, narrowSignMat);

      for (const sx of [-2.9, 2.9]) {
        const p = new THREE.Mesh(narrowPillarGeo, narrowArchMat);
        p.position.set(sx, 2.9, 0);
        narrowGroup.add(p);
      }
      const narrowBeam = new THREE.Mesh(narrowBeamGeo, narrowArchMat);
      narrowBeam.position.set(0, 5.8, 0);
      narrowGroup.add(narrowBeam);
      const narrowSign = new THREE.Mesh(narrowSignGeo, narrowSignMat);
      narrowSign.position.set(0, 7.2, 0.78);
      narrowGroup.add(narrowSign);
      dynamicWorldGroup.add(narrowGroup);

      sandHouseGroup = new THREE.Group();
      sandHouseGroup.position.set(exploration.sandShelter.x, 0, exploration.sandShelter.z);
      const sandBaseGeo = new THREE.CylinderGeometry(8.5, 9.5, 1.2, 16);
      const sandMat = new THREE.MeshStandardMaterial({ color: 0x927248, roughness: 0.96 });
      const sandWallGeo = new THREE.BoxGeometry(10, 5.6, 8);
      const sandRoofGeo = new THREE.ConeGeometry(8.2, 3.6, 4);
      sandRoofGeo.rotateY(Math.PI / 4);
      const sandSignTex = createSignTexture('#78350f', '仮設避難所', 'UNSTABLE SAND BASE', '#fef3c7', '#fbbf24');
      const sandSignGeo = new THREE.PlaneGeometry(7.6, 2.4);
      const sandSignMat = new THREE.MeshBasicMaterial({ map: sandSignTex, side: THREE.DoubleSide });
      dynamicDisposables.push(sandBaseGeo, sandMat, sandWallGeo, sandRoofGeo, sandSignTex, sandSignGeo, sandSignMat);

      const sandBase = new THREE.Mesh(sandBaseGeo, sandMat);
      sandBase.position.y = 0.6;
      sandHouseGroup.add(sandBase);
      const sandWall = new THREE.Mesh(sandWallGeo, stoneMat);
      sandWall.position.y = 3.6;
      sandHouseGroup.add(sandWall);
      const sandRoof = new THREE.Mesh(sandRoofGeo, woodMat);
      sandRoof.position.y = 8.1;
      sandHouseGroup.add(sandRoof);
      const sandSign = new THREE.Mesh(sandSignGeo, sandSignMat);
      sandSign.position.set(0, 6.2, 4.1);
      sandHouseGroup.add(sandSign);
      dynamicWorldGroup.add(sandHouseGroup);

      const shieldEmblemGeo = new THREE.OctahedronGeometry(1.3, 0);
      const shieldEmblemMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const shieldRingGeo = new THREE.RingGeometry(1.8, 2.3, 28);
      shieldRingGeo.rotateX(-Math.PI / 2);
      const shieldRingMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      dynamicDisposables.push(shieldEmblemGeo, shieldEmblemMat, shieldRingGeo, shieldRingMat);

      for (const sh of exploration.faithShields) {
        const sg = new THREE.Group();
        sg.position.set(sh.x, 0, sh.z);
        const emblem = new THREE.Mesh(shieldEmblemGeo, shieldEmblemMat);
        emblem.scale.set(0.95, 1.35, 0.35);
        emblem.position.y = 2.6;
        sg.add(emblem);
        const sRing = new THREE.Mesh(shieldRingGeo, shieldRingMat);
        sRing.position.y = 0.14;
        sg.add(sRing);
        const sLight = new THREE.PointLight(0xfacc15, 9, 20, 1.4);
        sLight.position.y = 3;
        sg.add(sLight);
        dynamicWorldGroup.add(sg);
        shieldVisuals.push({ id: sh.id, group: sg, emblem });
      }

      const oasisGeo = new THREE.CircleGeometry(exploration.restOasis.radius, 36);
      oasisGeo.rotateX(-Math.PI / 2);
      const oasisMat = new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const oasisWater = new THREE.Mesh(oasisGeo, oasisMat);
      oasisWater.position.set(exploration.restOasis.x, 0.08, exploration.restOasis.z);
      dynamicWorldGroup.add(oasisWater);

      const oasisRingGeo = new THREE.RingGeometry(exploration.restOasis.radius * 0.86, exploration.restOasis.radius, 36);
      oasisRingGeo.rotateX(-Math.PI / 2);
      oasisRingMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      oasisRingMesh = new THREE.Mesh(oasisRingGeo, oasisRingMat);
      oasisRingMesh.position.set(exploration.restOasis.x, 0.11, exploration.restOasis.z);
      dynamicWorldGroup.add(oasisRingMesh);

      const oasisLight = new THREE.PointLight(0x38bdf8, 10, 24, 1.4);
      oasisLight.position.set(exploration.restOasis.x, 3.2, exploration.restOasis.z);
      dynamicWorldGroup.add(oasisLight);
      dynamicDisposables.push(oasisGeo, oasisMat, oasisRingGeo, oasisRingMat);
    },
    update(params) {
      const { dt, timeSec, playerX, playerZ, sanctuaryPct, rainIntensity, lightningFlash, slowMo, endless, bossShieldActive, exploration } = params;

      shelterGroup.visible = !endless;
      sBeacon.visible = !endless && (exploration.beaconRevealed || exploration.exactShelterRevealed);
      sShield.visible = bossShieldActive;
      if (bossShieldActive) sShield.rotation.y += dt * 0.85;
      sBeacon.rotation.y += dt * 0.45;
      shelterLight.intensity = 28 + Math.sin(timeSec * 5) * 5;

      spinningBeacons.forEach((b, idx) => {
        b.scale.setScalar(0.85 + Math.sin(timeSec * 9 + idx) * 0.35);
      });

      for (const cv of clueVisuals) {
        const clue = exploration.clues.find((c) => c.id === cv.id);
        if (!clue) continue;
        cv.orb.rotation.y += dt * (clue.discovered ? 0.5 : 2.4);
        cv.orb.position.y = 3.2 + Math.sin(timeSec * 3.5 + cv.group.position.x) * 0.32;
        if (clue.discovered) {
          cv.pillarMat.opacity = 0.05;
          cv.ringMat.opacity = 0.16;
          cv.light.intensity = 1.5;
        } else {
          cv.pillarMat.opacity = 0.28 + Math.sin(timeSec * 4) * 0.08;
          cv.ringMat.opacity = 0.65 + Math.sin(timeSec * 5) * 0.2;
          cv.light.intensity = 8.5;
        }
      }

      if (wideArchMat) {
        wideArchMat.color.setHex(exploration.wideRoadGate.triggered ? 0xdc2626 : 0xf43f5e);
      }
      for (const entry of wideCrowdMeshes) {
        const cycle = ((timeSec * 2.4 + entry.baseOffset) % 14);
        entry.mesh.position.z = 7 - cycle;
        entry.mesh.position.y = Math.abs(Math.sin(timeSec * 6 + entry.baseOffset)) * 0.18;
      }

      if (narrowArchMat) {
        const matStd = narrowArchMat as unknown as THREE.MeshStandardMaterial;
        if (exploration.narrowRoadGate.triggered) {
          matStd.emissive.setHex(0xfacc15);
          matStd.emissiveIntensity = 0.95;
        }
      }

      if (sandHouseGroup && exploration.sandShelter.collapsed) {
        const p = exploration.sandShelter.collapseProgress;
        sandHouseGroup.rotation.z = p * 0.42;
        sandHouseGroup.position.y = -p * 3.4;
      }

      for (const sv of shieldVisuals) {
        const spot = exploration.faithShields.find((s) => s.id === sv.id);
        if (!spot) continue;
        sv.group.visible = !spot.collected;
        if (!spot.collected) {
          sv.emblem.rotation.y += dt * 2.6;
          sv.emblem.position.y = 2.6 + Math.sin(timeSec * 4) * 0.3;
        }
      }

      if (oasisRingMesh && oasisRingMat) {
        oasisRingMesh.scale.setScalar(0.95 + Math.sin(timeSec * 3.2) * 0.05);
        oasisRingMat.opacity = exploration.restOasis.used ? 0.18 : 0.72 + Math.sin(timeSec * 4) * 0.18;
      }

      const showTrail = !endless && (exploration.lightTrailTimer > 0 || exploration.exactShelterRevealed);
      if (showTrail) {
        const dx = exploration.shelterPos.x - playerX;
        const dz = exploration.shelterPos.y - playerZ;
        const dist = Math.hypot(dx, dz) || 1;
        const nx = dx / dist;
        const nz = dz / dist;
        const flow = (timeSec * 14) % 4;
        trailOrbMat.opacity = exploration.exactShelterRevealed ? 0.72 : Math.min(0.88, exploration.lightTrailTimer * 0.4);
        for (let i = 0; i < trailOrbs.length; i++) {
          const stepDist = 4 + i * 3.6 + flow;
          const orb = trailOrbs[i]!;
          orb.visible = stepDist < dist - 4;
          orb.position.set(playerX + nx * stepDist, 0.55 + Math.sin(timeSec * 6 + i) * 0.22, playerZ + nz * stepDist);
          orb.scale.setScalar(0.8 + (1 - i / trailOrbs.length) * 0.6);
        }
      } else {
        trailOrbMat.opacity = 0;
      }

      const safeRadius = 11 + computeSafeRadiusRatio(sanctuaryPct) * 32;
      darknessGroup.position.set(playerX, 0, playerZ);
      darkCyl.scale.set(safeRadius, 1, safeRadius);
      darkWallTex.offset.x += dt * 0.08;
      darkCylMat.opacity = 0.22 + ((100 - sanctuaryPct) / 100) * 0.64;

      boundaryRing.scale.setScalar(safeRadius);
      if (sanctuaryPct <= 30) {
        boundaryRingMat.color.setHex(0xef4444);
        boundaryRingMat.opacity = 0.68 + Math.sin(timeSec * 12) * 0.26;
      } else if (sanctuaryPct <= 60) {
        boundaryRingMat.color.setHex(0xfb923c);
        boundaryRingMat.opacity = 0.56;
      } else {
        boundaryRingMat.color.setHex(0xfacc15);
        boundaryRingMat.opacity = 0.34;
      }

      const rainScale = slowMo ? 0.22 : 1;
      rainMat.opacity = 0.22 + rainIntensity * 0.24;
      const posArr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        const m = rainMeta[i]!;
        m.oy -= m.speed * dt * rainScale;
        m.ox -= m.speed * 0.16 * dt * rainScale;
        if (m.oy < 0) {
          m.oy = 24 + Math.random() * 6;
          m.ox = (Math.random() - 0.5) * 74;
          m.oz = (Math.random() - 0.5) * 76 - 10;
        }
        const wx = playerX + m.ox;
        const wz = playerZ + m.oz;
        const idx = i * 6;
        rainPositions[idx] = wx;
        rainPositions[idx + 1] = m.oy;
        rainPositions[idx + 2] = wz;
        rainPositions[idx + 3] = wx - m.len * 0.18;
        rainPositions[idx + 4] = m.oy - m.len;
        rainPositions[idx + 5] = wz;
      }
      posArr.needsUpdate = true;

      lightningLight.intensity = lightningFlash * 4.5;
      if (lightningFlash > 0.55 && timeSec - lastBoltTrigger > 1.2) {
        lastBoltTrigger = timeSec;
        let bx = playerX + (Math.random() - 0.5) * 85;
        const bz = playerZ - 55 - Math.random() * 35;
        for (let k = 0; k < 12; k++) {
          boltPts[k * 3] = bx;
          boltPts[k * 3 + 1] = 48 - k * 4.2;
          boltPts[k * 3 + 2] = bz;
          bx += (Math.random() - 0.5) * 5.5;
        }
        (boltGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
      boltMat.opacity = lightningFlash > 0.3 ? (lightningFlash - 0.3) * 1.4 : 0;
    },
    dispose() {
      clearDynamicWorld();
      disposables.forEach((d) => d.dispose());
    },
  };
}
