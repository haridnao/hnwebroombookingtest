import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { buildBuildingSignElement } from './css2dLabels';
import type { PedestrianRouteSpec } from './pedestrianSystem';

export interface WalkingCharacterHandle {
  spec: PedestrianRouteSpec;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  distance: number;
  currentYaw: number;
  phaseOffset: number;
}

export function createTileFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 7);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createIndoorTerrazzoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E5EAF2';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural tile seams
  ctx.strokeStyle = '#CFD8E4';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Deterministic terrazzo mineral flecks
  const flecks = ['#CBD5E1', '#94A3B8', '#F8FAFC', '#BFDBFE'];
  for (let i = 0; i < 140; i++) {
    const x = (i * 97 + 23) % 506;
    const y = (i * 151 + 41) % 506;
    ctx.fillStyle = flecks[i % flecks.length];
    ctx.fillRect(x, y, 4 + (i % 3), 4 + ((i + 1) % 3));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 11);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createKioskScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(0, 0, 256, 56);
  ctx.fillStyle = '#E0F2FE';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BUILDING 1', 20, 36);

  const colors = ['#10B981', '#F59E0B', '#38BDF8'];
  for (let i = 0; i < 6; i++) {
    const col = i < 3 ? 24 : 138;
    const row = i % 3;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(col, 80 + row * 82, 92, 62);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildIndoorPottedPlant(scale: number): THREE.Group {
  const group = new THREE.Group();

  const potMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.68, flatShading: true });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.44, 8), potMat);
  pot.position.y = 0.22;
  pot.castShadow = true;

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 8), rimMat);
  rim.position.y = 0.45;

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 8), soilMat);
  soil.position.y = 0.43;

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.72, 6), stemMat);
  stem.position.y = 0.78;

  const leafOffsets: [number, number, number, number][] = [
    [0, 1.24, 0, 0.34],
    [0.2, 1.04, 0.14, 0.25],
    [-0.19, 1.0, 0.15, 0.24],
    [0.05, 0.96, -0.22, 0.24],
  ];
  leafOffsets.forEach(([lx, ly, lz, r]) => {
    const cluster = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), leafMat);
    cluster.scale.set(1.15, 0.75, 1.15);
    cluster.position.set(lx, ly, lz);
    cluster.castShadow = true;
    group.add(cluster);
  });

  group.add(pot, rim, soil, stem);
  group.scale.setScalar(scale);
  return group;
}

function buildInteriorWallSegment(
  width: number,
  height: number,
  depth: number,
  withWindow: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.68, depth), wainscotMat);
  base.position.y = 0.34;
  base.receiveShadow = true;
  group.add(base);

  if (withWindow && width >= 4.2) {
    // Lower wall + side piers + frosted clerestory window panes
    const sill = new THREE.Mesh(new THREE.BoxGeometry(width, 0.38, depth), plasterMat);
    sill.position.y = 0.87;
    const header = new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, depth), plasterMat);
    header.position.y = height - 0.21;

    const glassW = width - 1.2;
    const glassH = height - 1.48;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(glassW, glassH, depth * 0.32), glassMat);
    glass.position.y = 1.06 + glassH / 2;

    const leftPier = new THREE.Mesh(new THREE.BoxGeometry(0.6, glassH, depth), plasterMat);
    leftPier.position.set(-width / 2 + 0.3, 1.06 + glassH / 2, 0);
    const rightPier = new THREE.Mesh(new THREE.BoxGeometry(0.6, glassH, depth), plasterMat);
    rightPier.position.set(width / 2 - 0.3, 1.06 + glassH / 2, 0);

    // Center mullion
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, glassH, depth * 0.72), trimMat);
    mullion.position.set(0, 1.06 + glassH / 2, 0);

    group.add(sill, header, glass, leftPier, rightPier, mullion);
  } else {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.68, depth), plasterMat);
    upper.position.y = 0.68 + (height - 0.68) / 2;
    upper.receiveShadow = true;
    group.add(upper);
  }

  const coping = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.1, depth + 0.06), trimMat);
  coping.position.y = height + 0.04;
  group.add(coping);

  return group;
}

export function buildBuildingInteriorEnvironment(
  scene: THREE.Scene,
  groundMat: THREE.MeshStandardMaterial,
  maxAnisotropy: number,
): void {
  // Seamless outer building floor slab with tiled interior finish matching fog horizon
  const outerFloorTex = createIndoorTerrazzoTexture(maxAnisotropy);
  outerFloorTex.repeat.set(95, 95);
  groundMat.map = outerFloorTex;
  groundMat.needsUpdate = true;

  const outerSlabGeo = new THREE.PlaneGeometry(260, 260);
  outerSlabGeo.rotateX(-Math.PI / 2);
  const outerSlab = new THREE.Mesh(outerSlabGeo, groundMat);
  outerSlab.receiveShadow = true;
  scene.add(outerSlab);

  // Main indoor academic building hall floor (27.4m x 26.2m)
  const terrazzoTex = createIndoorTerrazzoTexture(maxAnisotropy);
  const hallFloor = new THREE.Mesh(
    new THREE.BoxGeometry(27.4, 0.14, 26.2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terrazzoTex,
      roughness: 0.56,
      metalness: 0.04,
    }),
  );
  hallFloor.position.set(0, 0.02, 0.4);
  hallFloor.receiveShadow = true;
  scene.add(hallFloor);

  // Central classroom corridor tile carpet (connects lobby to rooms 101-106)
  const corridorTex = createTileFloorTexture(maxAnisotropy);
  const corridor = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.04, 19.4),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: corridorTex,
      roughness: 0.52,
    }),
  );
  corridor.position.set(0, 0.11, 0.3);
  corridor.receiveShadow = true;
  scene.add(corridor);

  // Corridor border strips
  const borderMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 });
  [-2.68, 2.68].forEach((bx) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 19.4), borderMat);
    strip.position.set(bx, 0.112, 0.3);
    scene.add(strip);
  });

  // Perimeter interior building walls (cutaway 2.55m height with clerestory windows)
  const wallH = 2.55;
  const wallThick = 0.28;

  // Back building wall (north, z = -12.4)
  [-6.8, 0, 6.8].forEach((wx, idx) => {
    const seg = buildInteriorWallSegment(6.6, wallH, wallThick, idx !== 1);
    seg.position.set(wx, 0.09, -12.4);
    scene.add(seg);
  });

  // West & East building outer walls (x = ±13.4) with corridor windows
  [-6.4, 0.4, 7.2].forEach((wz) => {
    const westWall = buildInteriorWallSegment(6.4, wallH, wallThick, true);
    westWall.rotation.y = Math.PI / 2;
    westWall.position.set(-13.4, 0.09, wz);
    scene.add(westWall);

    const eastWall = buildInteriorWallSegment(6.4, wallH, wallThick, true);
    eastWall.rotation.y = Math.PI / 2;
    eastWall.position.set(13.4, 0.09, wz);
    scene.add(eastWall);
  });

  // Front building foyer facade (south, z = +13.2) with wide open glass atrium entrance in center
  [-8.6, 8.6].forEach((wx) => {
    const frontSeg = buildInteriorWallSegment(8.8, wallH, wallThick, true);
    frontSeg.position.set(wx, 0.09, 13.2);
    scene.add(frontSeg);
  });

  // Structural columns around the building perimeter + soffit perimeter beams (no camera obstruction)
  const colGeo = new THREE.BoxGeometry(0.56, 2.75, 0.56);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
  const plinthGeo = new THREE.BoxGeometry(0.68, 0.22, 0.68);
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });

  const columnCoords: [number, number][] = [
    [-13.1, -12.1],
    [-13.1, -3.2],
    [-13.1, 3.8],
    [-13.1, 12.9],
    [13.1, -12.1],
    [13.1, -3.2],
    [13.1, 3.8],
    [13.1, 12.9],
    [-3.6, 12.9],
    [3.6, 12.9],
  ];
  columnCoords.forEach(([cx, cz]) => {
    const col = new THREE.Mesh(colGeo, colMat);
    col.position.set(cx, 1.46, cz);
    col.castShadow = true;
    const base = new THREE.Mesh(plinthGeo, plinthMat);
    base.position.set(cx, 0.2, cz);
    scene.add(col, base);
  });

  // Overhead open-grid ceiling perimeter beams (frames building interior from isometric view)
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
  const northBeam = new THREE.Mesh(new THREE.BoxGeometry(26.8, 0.2, 0.36), beamMat);
  northBeam.position.set(0, 2.78, -12.1);
  const westBeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 25.4), beamMat);
  westBeam.position.set(-13.1, 2.78, 0.4);
  const eastBeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 25.4), beamMat);
  eastBeam.position.set(13.1, 2.78, 0.4);
  const portalHeader = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.26, 0.38), beamMat);
  portalHeader.position.set(0, 2.72, 12.9);
  scene.add(northBeam, westBeam, eastBeam, portalHeader);

  // Classroom Wing Portal inside the building (z = 9.65) + crisp CSS2D sign
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0.1, 9.65);
  const pillarGeo = new THREE.BoxGeometry(0.42, 2.55, 0.42);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-2.45, 1.28, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(2.45, 1.28, 0);
  rightPillar.castShadow = true;

  const signSolidMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
  const signTrimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.46, 0.24), signSolidMat);
  signBoard.position.set(0, 2.48, 0);
  const signTrim = new THREE.Mesh(new THREE.BoxGeometry(5.54, 0.08, 0.28), signTrimMat);
  signTrim.position.set(0, 2.24, 0);

  const buildingSignObj = new CSS2DObject(buildBuildingSignElement('อาคาร 1 — อาคารเรียนนวัตกรรม'));
  buildingSignObj.position.set(0, 2.75, 0);
  buildingSignObj.center.set(0.5, 1);

  gateGroup.add(leftPillar, rightPillar, signBoard, signTrim, buildingSignObj);
  scene.add(gateGroup);

  // Indoor Reception Desk in West Front Lobby (x = -7.2, z = 12.25)
  const reception = new THREE.Group();
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  const woodTopMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.92, 0.72), deskMat);
  counterBase.position.y = 0.46;
  counterBase.castShadow = true;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.08, 0.86), woodTopMat);
  counterTop.position.y = 0.94;
  const counterAccent = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.14, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.35 }),
  );
  counterAccent.position.set(0, 0.62, 0.38);
  const recMonitor = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.36, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }),
  );
  recMonitor.position.set(-0.5, 1.18, 0);
  reception.add(counterBase, counterTop, counterAccent, recMonitor);
  reception.position.set(-7.2, 0.09, 12.25);
  scene.add(reception);

  // Digital Building Directory Kiosk in East Front Lobby (x = 7.4, z = 12.25)
  const kiosk = new THREE.Group();
  const kioskStand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.85, 0.32), deskMat);
  kioskStand.position.y = 0.925;
  kioskStand.castShadow = true;
  const kioskScreenTex = createKioskScreenTexture(maxAnisotropy);
  const kioskScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 1.12, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kioskScreenTex,
      emissive: 0x38bdf8,
      emissiveMap: kioskScreenTex,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    }),
  );
  kioskScreen.position.set(0, 1.18, 0.16);
  kiosk.add(kioskStand, kioskScreen);
  kiosk.position.set(7.4, 0.09, 12.25);
  scene.add(kiosk);

  // Indoor Student Lockers tucked along East & West perimeter walls (clear of outer walkways)
  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.55 });
  const lockerTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.5 });
  [-12.85, 12.85].forEach((lx) => {
    const lockerBank = new THREE.Group();
    const bank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 3.6), lockerBodyMat);
    bank.position.y = 0.775;
    bank.castShadow = true;
    lockerBank.add(bank);
    for (let i = -1.2; i <= 1.25; i += 0.8) {
      const doorLine = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.38, 0.06), lockerTrimMat);
      doorLine.position.set(0, 0.78, i);
      lockerBank.add(doorLine);
    }
    lockerBank.position.set(lx, 0.09, -0.4);
    scene.add(lockerBank);
  });

  // Indoor potted plants flanking the entrance portal & corridor corners (replacing outdoor pine trees)
  const planterCoords: [number, number, number][] = [
    [-3.15, 9.75, 0.95],
    [3.15, 9.75, 0.95],
    [-12.4, -11.4, 1.05],
    [12.4, -11.4, 1.05],
    [-12.4, 11.9, 1.0],
    [12.4, 11.9, 1.0],
    [-2.5, 12.3, 0.88],
    [2.5, 12.3, 0.88],
  ];
  planterCoords.forEach(([px, pz, scale]) => {
    const planter = buildIndoorPottedPlant(scale);
    planter.position.set(px, 0.09, pz);
    scene.add(planter);
  });

  // Cute indoor corridor benches (x = 0, z = ±3.2)
  [-3.2, 3.2].forEach((zPos) => {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.1, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58 }),
    );
    seat.position.y = 0.38;
    seat.castShadow = true;
    const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.14), legMat);
    leg1.position.set(0, 0.175, -0.7);
    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.14), legMat);
    leg2.position.set(0, 0.175, 0.7);
    bench.add(seat, leg1, leg2);
    bench.position.set(0, 0.12, zPos);
    scene.add(bench);
  });
}

export function buildWalkingPerson(spec: PedestrianRouteSpec, phaseOffset: number): WalkingCharacterHandle {
  const group = new THREE.Group();

  // Soft radial contact shadow on indoor floor
  const shadowGeo = new THREE.CircleGeometry(0.32, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  shadow.position.y = 0.015;
  group.add(shadow);

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const pantsMat = new THREE.MeshStandardMaterial({ color: spec.pantsHex, roughness: 0.85, flatShading: true });
  const shirtMat = new THREE.MeshStandardMaterial({ color: spec.shirtHex, roughness: 0.65, flatShading: true });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.75, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hairHex, roughness: 0.9, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });

  const makeLeg = (offsetX: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(offsetX, 0.44, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.14), pantsMat);
    leg.position.y = -0.19;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.2), shoeMat);
    shoe.position.set(0, -0.4, 0.03);
    pivot.add(leg, shoe);
    return pivot;
  };

  const leftLegPivot = makeLeg(-0.09);
  const rightLegPivot = makeLeg(0.09);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.22), shirtMat);
  torso.position.y = 0.68;
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (spec.hasBackpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.78 }),
    );
    pack.position.set(0, 0.68, -0.16);
    pack.castShadow = true;
    bodyGroup.add(pack);
  } else if (spec.role === 'teacher') {
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.3, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55 }),
    );
    tie.position.set(0, 0.72, 0.01);
    bodyGroup.add(tie);
  } else {
    const lanyard = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 }),
    );
    lanyard.position.set(0, 0.74, 0.01);
    bodyGroup.add(lanyard);
  }

  const makeArm = (offsetX: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(offsetX, 0.85, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.11), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), skinMat);
    hand.position.y = -0.31;
    pivot.add(sleeve, hand);
    return pivot;
  };

  const leftArmPivot = makeArm(-0.24);
  const rightArmPivot = makeArm(0.24);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.09;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.3), skinMat);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.13, 0.33), hairMat);
  hair.position.set(0, 0.14, -0.01);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), eyeMat);
  eyeL.position.set(-0.07, 0.01, 0.155);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), eyeMat);
  eyeR.position.set(0.07, 0.01, 0.155);
  headGroup.add(head, hair, eyeL, eyeR);
  bodyGroup.add(headGroup);

  return {
    spec,
    group,
    bodyGroup,
    headGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    distance: 0,
    currentYaw: 0,
    phaseOffset,
  };
}
