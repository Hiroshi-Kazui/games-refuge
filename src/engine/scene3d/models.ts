import * as THREE from 'three';
import type { DemonAttribute, DemonEntity, PlayerState } from '../../core/types';
import { ATTRIBUTE_META } from '../../data/attributes';
import type { DemonActor3D, HeroActor3D } from './types3d';

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map<string, THREE.Texture>();

function getSpriteTexture(path: string): THREE.Texture {
  const existing = textureCache.get(path);
  if (existing) return existing;
  const tex = textureLoader.load(path);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(path, tex);
  return tex;
}

function createShadowDisc(radius: number, opacity = 0.58): { mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.Material } {
  const geo = new THREE.CircleGeometry(radius, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x02040a,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.05;
  return { mesh, geo, mat };
}

function createRingMesh(
  innerR: number,
  outerR: number,
  color: number | string,
  opacity: number,
): { mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.MeshBasicMaterial } {
  const geo = new THREE.RingGeometry(innerR, outerR, 40);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, geo, mat };
}

export function createHeroActor3D(): HeroActor3D {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const shadow = createShadowDisc(1.25, 0.62);
  root.add(shadow.mesh);
  disposables.push(shadow.geo, shadow.mat);

  const footRing = createRingMesh(1.05, 1.38, 0xfacc15, 0.85);
  footRing.mesh.position.y = 0.08;
  root.add(footRing.mesh);
  disposables.push(footRing.geo, footRing.mat);

  const innerRing = createRingMesh(0.65, 0.82, 0xfef9c3, 0.52);
  innerRing.mesh.position.y = 0.09;
  root.add(innerRing.mesh);
  disposables.push(innerRing.geo, innerRing.mat);

  const directionGroup = new THREE.Group();
  directionGroup.position.y = 0.12;
  const arrowGeo = new THREE.ConeGeometry(0.36, 0.76, 3);
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  arrowMesh.position.z = -1.68;
  directionGroup.add(arrowMesh);
  root.add(directionGroup);
  disposables.push(arrowGeo, arrowMat);

  const heroTex = getSpriteTexture('./assets/hero-back.png');
  const cardGeo = new THREE.PlaneGeometry(3.6, 3.6);
  const cardMat = new THREE.MeshBasicMaterial({
    map: heroTex,
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
  });
  const cardMesh = new THREE.Mesh(cardGeo, cardMat);
  cardMesh.position.y = 1.85;
  root.add(cardMesh);
  disposables.push(cardGeo, cardMat);

  const dashHaloGeo = new THREE.TorusGeometry(1.35, 0.09, 10, 32);
  const dashHaloMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dashHalo = new THREE.Mesh(dashHaloGeo, dashHaloMat);
  dashHalo.position.y = 1.5;
  dashHalo.rotation.x = Math.PI / 2;
  root.add(dashHalo);
  disposables.push(dashHaloGeo, dashHaloMat);

  const shieldSphereGeo = new THREE.SphereGeometry(2.15, 22, 16);
  const shieldSphereMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.22,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldSphere = new THREE.Mesh(shieldSphereGeo, shieldSphereMat);
  shieldSphere.position.y = 1.7;
  shieldSphere.visible = false;
  root.add(shieldSphere);
  disposables.push(shieldSphereGeo, shieldSphereMat);

  const lanternLight = new THREE.PointLight(0xfde047, 5.2, 18, 1.4);
  lanternLight.position.set(0.4, 2.3, 0.4);
  root.add(lanternLight);

  return {
    root,
    update(
      player: PlayerState,
      cameraPos: THREE.Vector3,
      timeSec: number,
      dt: number,
      graceActive: boolean,
      faithShieldActive: boolean,
    ) {
      const speed = Math.hypot(player.vx, player.vy);
      const airborne = player.jumpHeight > 0.04;

      const camYaw = Math.atan2(cameraPos.x - root.position.x, cameraPos.z - root.position.z);
      cardMesh.rotation.y = camYaw;
      directionGroup.rotation.y = -player.yaw;

      const runBob = airborne
        ? 0
        : speed > 1
          ? Math.abs(Math.sin(timeSec * 14)) * 0.24
          : Math.sin(timeSec * 3.2) * 0.06;

      const squashY = airborne
        ? 1 + Math.min(0.14, Math.abs(player.jumpVel) * 0.008)
        : 1 - player.landingBounce * 0.16;
      const squashX = airborne
        ? 1 - Math.min(0.08, Math.abs(player.jumpVel) * 0.005)
        : 1 + player.landingBounce * 0.14;

      cardMesh.position.y = 1.85 + player.jumpHeight + runBob - player.landingBounce * 0.22;
      cardMesh.scale.x = squashX * (player.dashTimer > 0 ? 1.14 : 1);
      cardMesh.scale.y = squashY * (player.dashTimer > 0 ? 0.92 : 1);
      cardMesh.rotation.z = player.dashTimer > 0 ? -player.turnRate * 0.22 : -player.turnRate * 0.14;

      const heightFactor = Math.max(0.35, 1 - player.jumpHeight * 0.16);
      shadow.mesh.scale.setScalar(heightFactor);
      (shadow.mat as THREE.MeshBasicMaterial).opacity = 0.62 * heightFactor;

      const invulnBlink = player.invulnTimer > 0 && player.dashTimer <= 0 && Math.floor(timeSec * 20) % 2 === 0;
      cardMat.opacity = invulnBlink ? 0.42 : 1;

      if (graceActive) {
        footRing.mat.color.setHex(0xfef08a);
        footRing.mat.opacity = 0.95;
        footRing.mesh.scale.setScalar(1.22 + Math.sin(timeSec * 12) * 0.08);
        lanternLight.intensity = 9.5;
      } else if (player.slowedTimer > 0) {
        footRing.mat.color.setHex(0x60a5fa);
        footRing.mat.opacity = 0.9;
        footRing.mesh.scale.setScalar(1.05);
        lanternLight.intensity = 3.5;
      } else {
        footRing.mat.color.setHex(0xfacc15);
        footRing.mat.opacity = 0.78 + Math.sin(timeSec * 5) * 0.12;
        footRing.mesh.scale.setScalar(1 + Math.sin(timeSec * 4) * 0.04);
        lanternLight.intensity = 5.4 + Math.sin(timeSec * 7) * 0.5;
      }

      lanternLight.position.y = 2.3 + player.jumpHeight;
      innerRing.mesh.rotation.y += dt * 2.2;

      dashHalo.position.y = 1.5 + player.jumpHeight;
      if (player.dashTimer > 0) {
        dashHaloMat.opacity = 0.88;
        dashHaloMat.color.setHex(graceActive ? 0xfde047 : 0x38bdf8);
        dashHalo.scale.setScalar(1.1 + Math.sin(timeSec * 30) * 0.12);
        dashHalo.rotation.z += dt * 12;
      } else {
        dashHaloMat.opacity = Math.max(0, dashHaloMat.opacity - dt * 5);
      }

      shieldSphere.position.y = 1.7 + player.jumpHeight;
      shieldSphere.visible = faithShieldActive;
      if (faithShieldActive) {
        shieldSphere.rotation.y += dt * 1.4;
        shieldSphere.rotation.x = Math.sin(timeSec * 1.8) * 0.18;
        shieldSphereMat.opacity = 0.22 + Math.sin(timeSec * 5) * 0.08;
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function createDemonActor3D(
  initialAttr: DemonAttribute,
  isBoss: boolean,
  isFinalBoss: boolean,
): DemonActor3D {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let currentAttr = initialAttr;

  const baseSize = isFinalBoss ? 11.4 : isBoss ? 7.8 : 5.4;
  const hoverHeight = isFinalBoss ? 5.6 : isBoss ? 4.0 : 2.95;
  const meta = ATTRIBUTE_META[initialAttr];

  const shadow = createShadowDisc(baseSize * 0.36, isFinalBoss ? 0.78 : 0.62);
  root.add(shadow.mesh);
  disposables.push(shadow.geo, shadow.mat);

  const groundRing = createRingMesh(baseSize * 0.32, baseSize * 0.44, meta.color, 0.82);
  groundRing.mesh.position.y = 0.08;
  root.add(groundRing.mesh);
  disposables.push(groundRing.geo, groundRing.mat);

  const spritePath = isFinalBoss ? './assets/demons/boss.png' : meta.spritePath;
  const cardGeo = new THREE.PlaneGeometry(baseSize, baseSize);
  const cardMat = new THREE.MeshBasicMaterial({
    map: getSpriteTexture(spritePath),
    transparent: true,
    alphaTest: 0.06,
    side: THREE.DoubleSide,
  });
  const cardMesh = new THREE.Mesh(cardGeo, cardMat);
  cardMesh.position.y = hoverHeight;
  root.add(cardMesh);
  disposables.push(cardGeo, cardMat);

  const auraGroup = new THREE.Group();
  auraGroup.position.y = hoverHeight;
  root.add(auraGroup);

  const auraRings: THREE.Mesh[] = [];
  const ringMats: THREE.MeshBasicMaterial[] = [];
  const ringCount = isFinalBoss ? 3 : 2;
  for (let i = 0; i < ringCount; i++) {
    const r = baseSize * (0.38 + i * 0.14);
    const tube = isFinalBoss ? 0.14 : 0.075;
    const tGeo = new THREE.TorusGeometry(r, tube, 10, 36);
    const tMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(i === 0 ? meta.color : meta.glowColor),
      transparent: true,
      opacity: isFinalBoss ? 0.62 : 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tMesh = new THREE.Mesh(tGeo, tMat);
    tMesh.rotation.x = Math.PI * (0.35 + i * 0.25);
    tMesh.rotation.y = i * 0.9;
    auraGroup.add(tMesh);
    auraRings.push(tMesh);
    ringMats.push(tMat);
    disposables.push(tGeo, tMat);
  }

  const orbGroup = new THREE.Group();
  auraGroup.add(orbGroup);
  const orbMats: THREE.MeshBasicMaterial[] = [];
  const orbCount = isFinalBoss ? 8 : 5;
  const orbGeo =
    initialAttr === 'despair'
      ? new THREE.OctahedronGeometry(baseSize * 0.08, 0)
      : initialAttr === 'wrath'
        ? new THREE.TetrahedronGeometry(baseSize * 0.09, 0)
        : new THREE.SphereGeometry(baseSize * 0.065, 10, 10);
  disposables.push(orbGeo);

  for (let i = 0; i < orbCount; i++) {
    const oMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(meta.glowColor),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orb = new THREE.Mesh(orbGeo, oMat);
    const angle = (i / orbCount) * Math.PI * 2;
    const rad = baseSize * 0.46;
    orb.position.set(Math.cos(angle) * rad, Math.sin(angle * 2) * (baseSize * 0.18), Math.sin(angle) * rad);
    orbGroup.add(orb);
    orbMats.push(oMat);
    disposables.push(oMat);
  }

  const demonLight = new THREE.PointLight(
    new THREE.Color(meta.color),
    isFinalBoss ? 14 : isBoss ? 9 : 4.5,
    isFinalBoss ? 30 : 16,
    1.5,
  );
  demonLight.position.set(0, hoverHeight * 0.75, 0);
  root.add(demonLight);

  const actor: DemonActor3D = {
    root,
    attribute: currentAttr,
    isBoss,
    isFinalBoss,
    headHeight: hoverHeight + baseSize * 0.54,
    setAttributeVisual(nextAttr: DemonAttribute) {
      currentAttr = nextAttr;
      actor.attribute = nextAttr;
      const nextMeta = ATTRIBUTE_META[nextAttr];
      const nextColor = new THREE.Color(nextMeta.color);
      const nextGlow = new THREE.Color(nextMeta.glowColor);
      groundRing.mat.color.copy(nextColor);
      demonLight.color.copy(nextColor);
      ringMats.forEach((m, idx) => m.color.copy(idx === 0 ? nextColor : nextGlow));
      orbMats.forEach((m) => m.color.copy(nextGlow));
      if (!isFinalBoss) {
        cardMat.map = getSpriteTexture(nextMeta.spritePath);
        cardMat.needsUpdate = true;
      }
    },
    update(demon: DemonEntity, cameraPos: THREE.Vector3, timeSec: number, dt: number) {
      const yaw = Math.atan2(cameraPos.x - root.position.x, cameraPos.z - root.position.z);
      cardMesh.rotation.y = yaw;

      const bob = Math.sin(timeSec * 3.8 + demon.animPhase) * (isFinalBoss ? 0.55 : 0.34);
      const wingBreath = 1 + Math.sin(timeSec * 6.0 + demon.animPhase) * 0.05;

      let scaleX = demon.scale * wingBreath;
      let scaleY = demon.scale * (2 - wingBreath);
      let extraY = 0;

      if (demon.state === 'windup') {
        extraY = 0.55;
        scaleX *= 1.12;
        scaleY *= 1.06;
        cardMesh.position.x = Math.sin(timeSec * 48) * 0.16;
        demonLight.intensity = isFinalBoss ? 22 : 11;
      } else if (demon.state === 'attack') {
        extraY = -0.35;
        scaleX *= 1.24;
        scaleY *= 1.18;
        cardMesh.position.x = 0;
        demonLight.intensity = isFinalBoss ? 25 : 13;
      } else {
        cardMesh.position.x = 0;
        demonLight.intensity = isFinalBoss ? 14 : isBoss ? 9 : 4.6;
      }

      if (demon.state === 'purifying') {
        const p = Math.min(1, demon.purifyProgress);
        extraY = p * 5.2;
        scaleX *= 1 + p * 0.45;
        scaleY *= 1 + p * 0.9;
        cardMat.opacity = Math.max(0, 1 - p);
        cardMat.color.setHex(0xfef08a);
        groundRing.mat.opacity = (1 - p) * 0.85;
        ringMats.forEach((m) => (m.opacity = (1 - p) * 0.7));
        orbMats.forEach((m) => (m.opacity = 1 - p));
        demonLight.color.setHex(0xfde047);
        demonLight.intensity = (1 - p) * 18;
      } else {
        cardMat.opacity = 1;
        if (demon.hitFlash > 0.06) {
          cardMat.color.setRGB(1 + demon.hitFlash, 1 + demon.hitFlash * 0.9, 1 + demon.hitFlash * 0.5);
        } else {
          cardMat.color.setHex(0xffffff);
        }
        groundRing.mat.opacity = 0.78 + Math.sin(timeSec * 5 + demon.animPhase) * 0.16;
      }

      cardMesh.position.y = hoverHeight + bob + extraY;
      cardMesh.scale.set(scaleX, scaleY, 1);

      auraGroup.position.y = cardMesh.position.y;
      auraRings.forEach((ring, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        ring.rotation.z += dt * (demon.state === 'windup' ? 5.2 : 2.1) * dir;
        ring.rotation.x += dt * 0.7 * dir;
      });
      orbGroup.rotation.y += dt * (demon.state === 'windup' ? 4.4 : 1.8);
      groundRing.mesh.rotation.y -= dt * 1.4;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };

  return actor;
}
