import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  computeRoomCeilingLightTarget,
  getLightingConfig,
  type LightingConfig,
  type LightingMode,
} from '../domain/lightingUtils';
import type { RoomStatus, RoomWithDerivedStatus } from '../types/classroom';
import {
  buildBuildingInteriorEnvironment,
  buildWalkingPerson,
  type WalkingCharacterHandle,
} from './indoorEnvironment';
import {
  INDOOR_WALK_ROUTES,
  computeClosedPathLength,
  computeWalkingLimbAngles,
  sampleClosedLoopPose,
  shortestAngleLerp,
} from './pedestrianSystem';
import {
  createRoomPlaqueElement,
  createRoomStatusTagElement,
  updateRoomPlaqueElement,
  type RoomPlaqueDomRefs,
} from './css2dLabels';

export type CameraPreset = 'overview' | 'top' | 'left' | 'right' | 'focus';

export interface SceneCallbacks {
  onSelectRoom: (roomId: string) => void;
  onHoverRoom: (roomId: string | null, screenPos?: { x: number; y: number }) => void;
}

type AnimatedPartKind =
  | 'teacher-body'
  | 'teacher-head'
  | 'teacher-arm-r'
  | 'teacher-arm-l'
  | 'teacher-bubble'
  | 'student-head'
  | 'student-talk-head'
  | 'student-arm-l'
  | 'student-arm-r'
  | 'student-hand'
  | 'student-bubble';

interface AnimatedPart {
  mesh: THREE.Object3D;
  baseY: number;
  baseRotY: number;
  phase: number;
  kind: AnimatedPartKind;
}

interface RoomVisualHandle {
  room: RoomWithDerivedStatus;
  group: THREE.Group;
  hitbox: THREE.Mesh;
  archMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
  ceilingPanelMat: THREE.MeshStandardMaterial;
  ceilingSpotLight: THREE.SpotLight;
  selectionRing: THREE.Mesh;
  reservedSign: THREE.Group;
  maintenanceCone: THREE.Group;
  charactersGroup: THREE.Group;
  animatedParts: AnimatedPart[];
  plaqueRefs: RoomPlaqueDomRefs;
  bookedTagEl: HTMLDivElement;
}

const STATUS_COLORS: Record<RoomStatus, number> = {
  AVAILABLE: 0x10b981,
  BOOKED: 0xf59e0b,
  IN_USE: 0x2563eb,
  MAINTENANCE: 0x64748b,
};

const STUDENT_SHIRT_COLORS = [0x38bdf8, 0xf472b6, 0xfbbf24, 0x34d399, 0xa78bfa, 0xfb7185];
const HAIR_COLORS = [0x292524, 0x451a03, 0x78350f, 0x1e293b];

// Pre-allocated scratch vectors/colors to avoid per-frame GC
const _mouse = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _targetKeyPos = new THREE.Vector3();
const _bubbleWorldPos = new THREE.Vector3();
const _bubbleLookTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBoardTexture(code: string, subtitle: string, accentHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 1024, 48);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 132px "Plus Jakarta Sans", "IBM Plex Sans Thai", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`ห้อง ${code}`, 512, 260);

  ctx.fillStyle = '#475569';
  ctx.font = '600 56px "Plus Jakarta Sans", "IBM Plex Sans Thai", sans-serif';
  ctx.fillText(subtitle, 512, 376);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createMonitorScreenTexture(variant: 'code' | 'slides' | 'studio', maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'code') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 0, 56, 160);
    const barColors = ['#38BDF8', '#34D399', '#FBBF24', '#F472B6', '#A78BFA'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = barColors[i % barColors.length];
      ctx.fillRect(72, 22 + i * 20, 60 + ((i * 37) % 100), 10);
    }
  } else if (variant === 'studio') {
    ctx.fillStyle = '#1E1B4B';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#EC4899';
    ctx.fillRect(20, 20, 140, 82);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(172, 20, 64, 82);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(20, 114, 216, 24);
  } else {
    ctx.fillStyle = '#EFF6FF';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(0, 0, 256, 30);
    ctx.fillStyle = '#93C5FD';
    ctx.fillRect(22, 48, 120, 82);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(156, 48, 76, 36);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(156, 94, 76, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildComputerWorkstation(
  screenMat: THREE.MeshStandardMaterial,
  withTower: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const standMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.45 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.15 });
  const keyBaseMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
  const keyDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

  // Monitor stand base & neck
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.22), standMat);
  base.position.set(0, 0.012, 0);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.05), standMat);
  neck.position.set(-0.03, 0.09, 0);

  // Monitor body (faces +X direction by default)
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.28, 0.48),
    [screenMat, frameMat, frameMat, frameMat, frameMat, frameMat],
  );
  bezel.position.set(0.01, 0.23, 0);
  bezel.castShadow = true;

  // Keyboard & mouse on desk
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.32), keyBaseMat);
  keyboard.position.set(0.18, 0.01, -0.04);
  const keyGrid = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.28), keyDarkMat);
  keyGrid.position.set(0.18, 0.022, -0.04);

  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.055), keyDarkMat);
  mouse.position.set(0.18, 0.012, 0.2);

  group.add(base, neck, bezel, keyboard, keyGrid, mouse);

  if (withTower) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.16), frameMat);
    tower.position.set(0.02, 0.17, -0.36);
    tower.castShadow = true;
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.2, 0.03),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      }),
    );
    ledStrip.position.set(0.185, 0.18, -0.36);
    group.add(tower, ledStrip);
  }

  return group;
}

function buildSpeechBubble(dotColorHex: number): THREE.Group {
  const bubble = new THREE.Group();
  const borderMat = new THREE.MeshStandardMaterial({
    color: dotColorHex,
    emissive: dotColorHex,
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.28,
    roughness: 0.3,
  });
  const dotMat = new THREE.MeshStandardMaterial({
    color: dotColorHex,
    emissive: dotColorHex,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });

  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.31, 0.06), borderMat);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.25, 0.085), bodyMat);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.12, 4), bodyMat);
  tail.rotation.z = Math.PI;
  tail.position.set(-0.09, -0.17, 0);
  bubble.add(rim, panel, tail);

  [-0.14, 0, 0.14].forEach((dx) => {
    const dot = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.115), dotMat);
    dot.position.set(dx, 0, 0);
    bubble.add(dot);
  });

  bubble.rotation.y = Math.PI / 4;
  return bubble;
}

function createContactShadow(radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 16);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  return mesh;
}

function buildTeacherCharacter(): {
  group: THREE.Group;
  bodyBounce: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  pointerArm: THREE.Group;
  speechBubble: THREE.Group;
} {
  const group = new THREE.Group();
  group.add(createContactShadow(0.36));

  const bodyBounce = new THREE.Group();
  group.add(bodyBounce);

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, flatShading: true });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.65, flatShading: true });
  const blazerMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.75, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.9, flatShading: true });
  const glassesMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.5 });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.14, 0.42, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.1, 0.21, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.1, 0.21, 0);
  bodyBounce.add(leftLeg, rightLeg);

  // Torso + blazer trim
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.26), blazerMat);
  torso.position.y = 0.68;
  torso.castShadow = true;
  bodyBounce.add(torso);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.27), shirtMat);
  collar.position.set(0, 0.74, 0.01);
  bodyBounce.add(collar);

  // Separate animated headGroup
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), skinMat);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.15, 0.37), hairMat);
  hair.position.set(0, 0.16, -0.02);
  const hairBun = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), hairMat);
  hairBun.position.set(0, 0.25, -0.18);
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.04), glassesMat);
  glasses.position.set(0, 0.01, 0.18);
  headGroup.add(head, hair, hairBun, glasses);
  bodyBounce.add(headGroup);

  // Left arm (conversational gesture pivot)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.29, 0.84, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.14), blazerMat);
  leftArm.position.set(0, -0.16, 0.06);
  leftArm.rotation.x = -0.45;
  leftArmPivot.add(leftArm);
  bodyBounce.add(leftArmPivot);

  // Right arm + pointer stick
  const pointerArm = new THREE.Group();
  pointerArm.position.set(0.29, 0.84, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.14), blazerMat);
  rightArm.position.set(0, -0.16, 0.08);
  rightArm.rotation.x = -0.6;
  const pointerStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.45, 6),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.2 }),
  );
  pointerStick.rotation.x = Math.PI / 2.4;
  pointerStick.position.set(0, -0.22, 0.35);
  pointerArm.add(rightArm, pointerStick);
  bodyBounce.add(pointerArm);

  const speechBubble = buildSpeechBubble(0x2563eb);
  speechBubble.position.set(0, 1.72, 0);
  group.add(speechBubble);

  return { group, bodyBounce, headGroup, leftArmPivot, pointerArm, speechBubble };
}

function buildStudentCharacter(
  colorIdx: number,
  role: 'hand' | 'talk-left' | 'talk-right' | 'listen',
): {
  group: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  handArm: THREE.Object3D | null;
  speechBubble: THREE.Group | null;
} {
  const group = new THREE.Group();
  const shirtColor = STUDENT_SHIRT_COLORS[colorIdx % STUDENT_SHIRT_COLORS.length];
  const hairColor = HAIR_COLORS[colorIdx % HAIR_COLORS.length];

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.68, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.75, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.9, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });

  // Seated torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.22), shirtMat);
  torso.position.y = 0.62;
  torso.castShadow = true;
  group.add(torso);

  // Backpack on back
  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.28, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.8 }),
  );
  bag.position.set(0, 0.6, -0.15);
  group.add(bag);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.98;
  if (role === 'talk-left') headGroup.rotation.y = 0.42;
  if (role === 'talk-right') headGroup.rotation.y = -0.42;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.28), skinMat);
  head.castShadow = true;
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.12, 0.31), hairMat);
  hairTop.position.set(0, 0.13, -0.01);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), eyeMat);
  eyeL.position.set(-0.07, 0.01, 0.145);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), eyeMat);
  eyeR.position.set(0.07, 0.01, 0.145);
  headGroup.add(head, hairTop, eyeL, eyeR);
  group.add(headGroup);

  // Left arm pivot
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.22, 0.74, 0.02);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.11), shirtMat);
  leftArm.position.set(0, -0.12, 0.08);
  leftArm.rotation.x = -0.65;
  leftArmPivot.add(leftArm);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.22, 0.74, 0.02);
  let handArm: THREE.Object3D | null = null;
  if (role === 'hand') {
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.11), shirtMat);
    armMesh.position.y = 0.16;
    const handTip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), skinMat);
    handTip.position.y = 0.36;
    rightArmPivot.add(armMesh, handTip);
    handArm = rightArmPivot;
  } else {
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.11), shirtMat);
    rightArm.position.set(0, -0.12, 0.08);
    rightArm.rotation.x = -0.65;
    rightArmPivot.add(rightArm);
  }
  group.add(rightArmPivot);

  let speechBubble: THREE.Group | null = null;
  if (role === 'talk-left' || role === 'hand') {
    speechBubble = buildSpeechBubble(0x10b981);
    speechBubble.position.set(0, 1.44, 0);
    speechBubble.scale.setScalar(0.85);
    group.add(speechBubble);
  }

  return { group, headGroup, leftArmPivot, rightArmPivot, handArm, speechBubble };
}

export class ClassroomScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private raycaster = new THREE.Raycaster();
  private hitboxes: THREE.Mesh[] = [];
  private roomHandles = new Map<string, RoomVisualHandle>();
  private selectedRoomId: string | null = null;
  private hoveredRoomId: string | null = null;
  private frameId = 0;
  private disposed = false;
  private startTimeMs = performance.now();
  private lastTickMs = performance.now();
  private isCameraTransitioning = false;
  private lastHoverRaycast = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private lightingMode: LightingMode = 'auto';
  private targetLighting: LightingConfig = getLightingConfig('auto');
  private lastAutoCheckMs = 0;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private screenMaterials: THREE.MeshStandardMaterial[] = [];
  private groundMat!: THREE.MeshStandardMaterial;
  private walkers: WalkingCharacterHandle[] = [];

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.targetLighting.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(width, height);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.top = '0';
    this.labelRenderer.domElement.style.left = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    this.labelRenderer.domElement.style.zIndex = '1';
    container.appendChild(this.labelRenderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.targetLighting.skyHex);
    this.scene.fog = new THREE.Fog(this.targetLighting.fogHex, 38, 96);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = this.targetLighting.envIntensity;
    pmrem.dispose();

    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 54 : 42, aspect, 0.1, 140);
    if (aspect < 0.85) {
      this.camera.position.set(24.5, 24.5, 29.5);
    } else {
      this.camera.position.set(18.0, 16.0, 22.0);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2.18;
    this.controls.minPolarAngle = 0.22;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 44;
    this.controls.target.set(0, 0.8, 0.8);
    this.controls.addEventListener('start', () => {
      this.isCameraTransitioning = false;
    });

    this.raycaster.layers.set(1);

    this.setupLighting();
    this.buildCampusEnvironment();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  public setLightingMode(mode: LightingMode): void {
    this.lightingMode = mode;
    this.targetLighting = getLightingConfig(mode, new Date());
  }

  private setupLighting(): void {
    const cfg = this.targetLighting;
    this.hemiLight = new THREE.HemisphereLight(cfg.hemiSkyHex, cfg.hemiGroundHex, cfg.hemiIntensity);
    this.hemiLight.position.set(0, 25, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(cfg.keyColorHex, cfg.keyIntensity);
    this.keyLight.position.set(...cfg.keyPosition);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 50;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(cfg.rimColorHex, cfg.rimIntensity);
    this.rimLight.position.set(-14, 10, -14);
    this.scene.add(this.rimLight);
  }

  private buildCampusEnvironment(): void {
    this.groundMat = new THREE.MeshStandardMaterial({
      color: this.targetLighting.groundHex,
      roughness: 0.9,
      metalness: 0.04,
    });

    buildBuildingInteriorEnvironment(this.scene, this.groundMat, this.maxAnisotropy);

    // Spawn walking students/teachers inside the building and in front of classrooms
    INDOOR_WALK_ROUTES.forEach((route, idx) => {
      const walker = buildWalkingPerson(route, idx * 1.15);
      const totalLen = computeClosedPathLength(route.waypoints);
      walker.distance = route.initialProgress * totalLen;
      const pose = sampleClosedLoopPose(route.waypoints, walker.distance);
      walker.currentYaw = pose.yaw;
      walker.group.position.set(pose.x, 0.12, pose.z);
      walker.group.rotation.y = pose.yaw;
      this.scene.add(walker.group);
      this.walkers.push(walker);
    });
  }

  public syncRooms(rooms: RoomWithDerivedStatus[], selectedRoomId: string | null): void {
    this.selectedRoomId = selectedRoomId;

    rooms.forEach((room) => {
      let handle = this.roomHandles.get(room.room_id);
      if (!handle) {
        handle = this.createRoomModule(room);
        this.roomHandles.set(room.room_id, handle);
        this.scene.add(handle.group);
        this.hitboxes.push(handle.hitbox);
      }
      this.updateRoomVisualState(handle, room);
    });
  }

  private createRoomModule(room: RoomWithDerivedStatus): RoomVisualHandle {
    const group = new THREE.Group();
    group.position.set(room.grid_x, 0.1, room.grid_z);

    const isLeft = room.wing === 'LEFT';
    const roomW = 6.2;
    const roomD = 4.9;
    const wallH = 2.05;
    const wallT = 0.18;

    // Room floor pad
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(roomW, 0.06, roomD),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }),
    );
    floorMesh.position.y = 0.03;
    floorMesh.receiveShadow = true;
    group.add(floorMesh);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(room.accent_color),
      roughness: 0.45,
    });

    // Outer back wall (facing away from corridor)
    const outerX = isLeft ? -roomW / 2 + wallT / 2 : roomW / 2 - wallT / 2;
    const outerWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, roomD), wallMat);
    outerWall.position.set(outerX, wallH / 2 + 0.06, 0);
    outerWall.castShadow = true;
    outerWall.receiveShadow = true;
    group.add(outerWall);

    // Outer accent top trim
    const outerTrim = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, 0.14, roomD + 0.04), trimMat);
    outerTrim.position.set(outerX, wallH + 0.12, 0);
    group.add(outerTrim);

    // Side walls (north/south)
    const sideWallGeo = new THREE.BoxGeometry(roomW, wallH * 0.72, wallT);
    const northWall = new THREE.Mesh(sideWallGeo, wallMat);
    northWall.position.set(0, (wallH * 0.72) / 2 + 0.06, -roomD / 2 + wallT / 2);
    northWall.castShadow = true;
    const southWall = new THREE.Mesh(sideWallGeo, wallMat);
    southWall.position.set(0, (wallH * 0.72) / 2 + 0.06, roomD / 2 - wallT / 2);
    southWall.castShadow = true;
    group.add(northWall, southWall);

    // Corridor-facing status doorway arch
    const doorX = isLeft ? roomW / 2 - 0.1 : -roomW / 2 + 0.1;
    const archMat = new THREE.MeshStandardMaterial({
      color: STATUS_COLORS[room.derivedStatus],
      roughness: 0.4,
    });
    const postGeo = new THREE.BoxGeometry(0.22, 1.85, 0.24);
    const post1 = new THREE.Mesh(postGeo, archMat);
    post1.position.set(doorX, 0.96, -0.95);
    const post2 = new THREE.Mesh(postGeo, archMat);
    post2.position.set(doorX, 0.96, 0.95);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 2.2), archMat);
    lintel.position.set(doorX, 1.92, 0);
    group.add(post1, post2, lintel);

    // Floating corner status beacon + crisp CSS2D room number & status plaque
    const beaconMat = new THREE.MeshStandardMaterial({
      color: STATUS_COLORS[room.derivedStatus],
      emissive: STATUS_COLORS[room.derivedStatus],
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), beaconMat);
    beacon.position.set(doorX, 2.3, 0);
    group.add(beacon);

    const plaqueRefs = createRoomPlaqueElement(room);
    const plaqueObj = new CSS2DObject(plaqueRefs.root);
    plaqueObj.position.set(doorX, 2.58, 0);
    plaqueObj.center.set(0.5, 1);
    plaqueObj.renderOrder = 10;
    group.add(plaqueObj);

    // Whiteboard on outer wall (face texture only on inner face)
    const boardTex = createBoardTexture(room.room_code, room.room_type, room.accent_color, this.maxAnisotropy);
    const boardFaceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: boardTex, roughness: 0.35 });
    const boardFrameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.15, 2.5),
      [
        isLeft ? boardFaceMat : boardFrameMat,
        isLeft ? boardFrameMat : boardFaceMat,
        boardFrameMat,
        boardFrameMat,
        boardFrameMat,
        boardFrameMat,
      ],
    );
    board.position.set(isLeft ? outerX + 0.12 : outerX - 0.12, 1.25, 0);
    group.add(board);

    // Teacher podium desk near whiteboard + Teacher Computer Workstation
    const podiumX = isLeft ? -1.85 : 1.85;
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.72, 1.35),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 }),
    );
    podium.position.set(podiumX, 0.42, 0);
    podium.castShadow = true;
    group.add(podium);

    const teacherScreenTex = createMonitorScreenTexture('slides', this.maxAnisotropy);
    const teacherScreenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: teacherScreenTex,
      emissive: 0x38bdf8,
      emissiveMap: teacherScreenTex,
      emissiveIntensity: this.targetLighting.screenEmissiveIntensity,
      roughness: 0.25,
    });
    this.screenMaterials.push(teacherScreenMat);
    const teacherPc = buildComputerWorkstation(teacherScreenMat, true);
    teacherPc.position.set(podiumX, 0.78, -0.25);
    if (isLeft) teacherPc.rotation.y = Math.PI;
    group.add(teacherPc);

    // Warm classroom ceiling lamp fixture on corridor-side lintel
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: room.derivedStatus === 'IN_USE' ? 0.95 : 0.03,
      roughness: 0.3,
    });
    const ceilingLamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.2), lampMat);
    ceilingLamp.position.set(doorX + (isLeft ? -0.35 : 0.35), 1.84, 0);
    group.add(ceilingLamp);

    // Suspended overhead ceiling light fixture (anchored to north side wall so whiteboard stays clear) + THREE.SpotLight (IN_USE only)
    const lightCenterX = isLeft ? -0.25 : 0.25;
    const northWallZ = -roomD / 2 + wallT / 2;
    const trackArmMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.4 });
    const trackArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, Math.abs(northWallZ)), trackArmMat);
    trackArm.position.set(lightCenterX, 2.24, northWallZ / 2);
    const northMount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.1), trackArmMat);
    northMount.position.set(lightCenterX, 1.9, northWallZ);

    const ceilingPanelMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff3c4,
      emissiveIntensity: room.derivedStatus === 'IN_USE' ? 1.5 : 0.04,
      roughness: 0.22,
    });
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 1.05), trackArmMat);
    housing.position.set(lightCenterX, 2.24, 0);
    const ceilingPanel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 1.09), ceilingPanelMat);
    ceilingPanel.position.set(lightCenterX, 2.19, 0);

    const initialSpotIntensity = computeRoomCeilingLightTarget(room.derivedStatus, this.targetLighting);
    const ceilingSpotLight = new THREE.SpotLight(
      0xfff1c2,
      initialSpotIntensity,
      12.5,
      Math.PI / 2.08,
      0.68,
      1.0,
    );
    ceilingSpotLight.position.set(lightCenterX, 2.14, 0);
    ceilingSpotLight.target.position.set(lightCenterX, 0.08, 0);
    ceilingSpotLight.castShadow = false;
    group.add(northMount, trackArm, housing, ceilingPanel, ceilingSpotLight, ceilingSpotLight.target);

    // "BOOKED" placard on podium + crisp CSS2D tag (only visible when status === 'BOOKED')
    const reservedSign = new THREE.Group();
    const signStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.32, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }),
    );
    signStand.position.set(podiumX, 0.94, 0.36);
    const bookedTagEl = createRoomStatusTagElement('booked', room.room_code);
    const bookedTagObj = new CSS2DObject(bookedTagEl);
    bookedTagObj.position.set(podiumX, 1.08, 0.85);
    bookedTagObj.center.set(0.5, 1);
    bookedTagObj.renderOrder = 1;
    reservedSign.add(signStand, bookedTagObj);
    reservedSign.visible = false;
    group.add(reservedSign);

    // Maintenance safety cone + crisp CSS2D tag (only visible when MAINTENANCE)
    const maintenanceCone = new THREE.Group();
    const coneBody = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 }),
    );
    coneBody.position.set(doorX, 0.38, 0);
    const coneBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.08, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }),
    );
    coneBase.position.set(doorX, 0.1, 0);
    const maintTagObj = new CSS2DObject(createRoomStatusTagElement('maintenance', room.room_code));
    maintTagObj.position.set(doorX, 0.92, 0);
    maintTagObj.center.set(0.5, 1);
    maintenanceCone.add(coneBody, coneBase, maintTagObj);
    maintenanceCone.visible = false;
    group.add(maintenanceCone);

    // Student desks + chairs (4 desks arranged in 2x2 grid facing whiteboard)
    const deskPositions: [number, number][] = isLeft
      ? [
          [0.05, -1.15],
          [0.05, 1.15],
          [1.45, -1.15],
          [1.45, 1.15],
        ]
      : [
          [-0.05, -1.15],
          [-0.05, 1.15],
          [-1.45, -1.15],
          [-1.45, 1.15],
        ];

    const deskTopMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.35 });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7 });

    const isComputerLab = room.room_code === '102' || room.room_code === '106';
    const hasStudentWorkstations = isComputerLab || room.room_code === '101' || room.room_code === '104';
    const screenVariant = room.room_code === '104' ? 'studio' : isComputerLab ? 'code' : 'slides';
    const deskScreenTex = createMonitorScreenTexture(screenVariant, this.maxAnisotropy);
    const deskScreenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: deskScreenTex,
      emissive: 0x38bdf8,
      emissiveMap: deskScreenTex,
      emissiveIntensity: this.targetLighting.screenEmissiveIntensity,
      roughness: 0.25,
    });
    this.screenMaterials.push(deskScreenMat);

    deskPositions.forEach(([dx, dz]) => {
      const desk = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.05), deskTopMat);
      top.position.y = 0.56;
      top.castShadow = true;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.85), legMat);
      leg.position.y = 0.28;
      desk.add(top, leg);

      // Detailed Low-Poly Desktop Computers on student desks
      if (hasStudentWorkstations) {
        const pc = buildComputerWorkstation(deskScreenMat, isComputerLab);
        pc.position.set(isLeft ? -0.1 : 0.1, 0.6, 0);
        if (!isLeft) pc.rotation.y = Math.PI;
        desk.add(pc);
      }

      const chairOffset = isLeft ? 0.52 : -0.52;
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.42), chairMat);
      chair.position.set(chairOffset, 0.24, 0);
      desk.add(chair);

      desk.position.set(dx, 0.04, dz);
      group.add(desk);
    });

    // Cute potted plant in corner
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.32, 7),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.8 }),
    );
    pot.position.set(isLeft ? -2.35 : 2.35, 0.22, -1.85);
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75, flatShading: true }),
    );
    foliage.position.set(isLeft ? -2.35 : 2.35, 0.54, -1.85);
    group.add(pot, foliage);

    // Selection highlight ring
    const ringGeo = new THREE.RingGeometry(3.2, 3.45, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const selectionRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide }),
    );
    selectionRing.position.y = 0.08;
    selectionRing.visible = false;
    group.add(selectionRing);

    // Characters Group (ONLY visible when room.derivedStatus === 'IN_USE')
    const charactersGroup = new THREE.Group();
    const animatedParts: AnimatedPart[] = [];

    const teacher = buildTeacherCharacter();
    teacher.group.position.set(isLeft ? -2.3 : 2.3, 0.06, 0);
    teacher.group.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
    charactersGroup.add(teacher.group);
    animatedParts.push(
      { mesh: teacher.bodyBounce, baseY: 0, baseRotY: 0, phase: 0.4, kind: 'teacher-body' },
      { mesh: teacher.headGroup, baseY: teacher.headGroup.position.y, baseRotY: 0, phase: 0.2, kind: 'teacher-head' },
      { mesh: teacher.pointerArm, baseY: teacher.pointerArm.position.y, baseRotY: 0, phase: 0.5, kind: 'teacher-arm-r' },
      { mesh: teacher.leftArmPivot, baseY: teacher.leftArmPivot.position.y, baseRotY: 0, phase: 1.3, kind: 'teacher-arm-l' },
      { mesh: teacher.speechBubble, baseY: teacher.speechBubble.position.y, baseRotY: teacher.speechBubble.rotation.y, phase: 0, kind: 'teacher-bubble' },
    );

    const studentRoles: ('hand' | 'talk-left' | 'talk-right' | 'listen')[] = [
      'talk-right',
      'hand',
      'talk-left',
      'listen',
    ];

    deskPositions.forEach(([dx, dz], idx) => {
      const role = studentRoles[idx % studentRoles.length];
      const student = buildStudentCharacter(idx + Number(room.room_code.slice(-1)), role);
      student.group.position.set(isLeft ? dx + 0.52 : dx - 0.52, 0.04, dz);
      student.group.rotation.y = isLeft ? -Math.PI / 2 : Math.PI / 2;
      charactersGroup.add(student.group);
      animatedParts.push({
        mesh: student.headGroup,
        baseY: student.headGroup.position.y,
        baseRotY: student.headGroup.rotation.y,
        phase: idx * 1.15,
        kind: role === 'talk-left' || role === 'talk-right' ? 'student-talk-head' : 'student-head',
      });
      animatedParts.push({
        mesh: student.leftArmPivot,
        baseY: student.leftArmPivot.position.y,
        baseRotY: 0,
        phase: idx * 0.9,
        kind: 'student-arm-l',
      });
      if (student.handArm) {
        animatedParts.push({
          mesh: student.handArm,
          baseY: student.handArm.position.y,
          baseRotY: 0,
          phase: idx * 0.8,
          kind: 'student-hand',
        });
      } else {
        animatedParts.push({
          mesh: student.rightArmPivot,
          baseY: student.rightArmPivot.position.y,
          baseRotY: 0,
          phase: idx * 1.3,
          kind: 'student-arm-r',
        });
      }
      if (student.speechBubble) {
        animatedParts.push({
          mesh: student.speechBubble,
          baseY: student.speechBubble.position.y,
          baseRotY: student.speechBubble.rotation.y,
          phase: idx * 1.4,
          kind: 'student-bubble',
        });
      }
    });

    charactersGroup.visible = room.derivedStatus === 'IN_USE';
    group.add(charactersGroup);

    // Simplified invisible hitbox on layer 1 for fast raycasting
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(roomW + 0.2, 2.8, roomD + 0.2),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = 1.3;
    hitbox.layers.set(1);
    hitbox.userData.roomId = room.room_id;
    group.add(hitbox);

    return {
      room,
      group,
      hitbox,
      archMat,
      beaconMat,
      lampMat,
      ceilingPanelMat,
      ceilingSpotLight,
      selectionRing,
      reservedSign,
      maintenanceCone,
      charactersGroup,
      animatedParts,
      plaqueRefs,
      bookedTagEl,
    };
  }

  private updateRoomVisualState(handle: RoomVisualHandle, room: RoomWithDerivedStatus): void {
    handle.room = room;
    const colorHex = STATUS_COLORS[room.derivedStatus];
    handle.archMat.color.setHex(colorHex);
    handle.beaconMat.color.setHex(colorHex);
    handle.beaconMat.emissive.setHex(colorHex);

    updateRoomPlaqueElement(handle.plaqueRefs, room, this.selectedRoomId === room.room_id);
    handle.bookedTagEl.textContent = room.activeBooking
      ? `จองแล้ว · ${room.activeBooking.start_time}-${room.activeBooking.end_time}`
      : 'จองแล้ว';

    // Crucial rule: decorative characters ONLY appear in IN_USE rooms, never in AVAILABLE or BOOKED
    handle.charactersGroup.visible = room.derivedStatus === 'IN_USE';
    handle.reservedSign.visible = room.derivedStatus === 'BOOKED';
    handle.maintenanceCone.visible = room.derivedStatus === 'MAINTENANCE';
    handle.selectionRing.visible = this.selectedRoomId === room.room_id;
  }

  public setCameraPreset(preset: CameraPreset, focusRoomId?: string): void {
    if (preset === 'overview') {
      _targetCamPos.set(18.0, 16.0, 22.0);
      _targetLookAt.set(0, 0.8, 0.8);
    } else if (preset === 'top') {
      _targetCamPos.set(0, 27, 5.0);
      _targetLookAt.set(0, 0.2, 0.4);
    } else if (preset === 'left') {
      _targetCamPos.set(-14.5, 11.5, 11.5);
      _targetLookAt.set(-5.5, 0.8, 0);
    } else if (preset === 'right') {
      _targetCamPos.set(14.5, 11.5, 11.5);
      _targetLookAt.set(5.5, 0.8, 0);
    } else if (preset === 'focus') {
      const targetId = focusRoomId ?? this.selectedRoomId;
      const handle = targetId ? this.roomHandles.get(targetId) : undefined;
      if (handle) {
        const rx = handle.room.grid_x;
        const rz = handle.room.grid_z;
        const dirX = rx < 0 ? 6.2 : -6.2;
        _targetCamPos.set(rx + dirX, 7.6, rz + 7.8);
        _targetLookAt.set(rx, 0.9, rz);
      }
    }
    this.isCameraTransitioning = true;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // drag orbit, not click

      const rect = dom.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(_mouse, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitboxes, false);
      if (hits.length > 0) {
        const roomId = hits[0].object.userData.roomId as string;
        if (roomId) {
          this.callbacks.onSelectRoom(roomId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - this.lastHoverRaycast < 45) return;
      this.lastHoverRaycast = now;

      const rect = dom.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(_mouse, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitboxes, false);
      if (hits.length > 0) {
        const roomId = hits[0].object.userData.roomId as string;
        dom.style.cursor = 'pointer';
        if (this.hoveredRoomId !== roomId) {
          this.hoveredRoomId = roomId;
        }
        const handle = this.roomHandles.get(roomId);
        if (handle) {
          _projVec.set(handle.room.grid_x, 3.0, handle.room.grid_z).project(this.camera);
          const sx = ((_projVec.x + 1) / 2) * rect.width;
          const sy = ((-_projVec.y + 1) / 2) * rect.height;
          this.callbacks.onHoverRoom(roomId, { x: sx, y: sy });
        }
      } else {
        dom.style.cursor = 'grab';
        if (this.hoveredRoomId !== null) {
          this.hoveredRoomId = null;
          this.callbacks.onHoverRoom(null);
        }
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 320);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.labelRenderer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointermove', onPointerMove);
    window.addEventListener('resize', onResize);

    const resizeObserver = new ResizeObserver(() => onResize());
    resizeObserver.observe(this.container);

    // Cleanup hook stored on instance
    this.cleanupEvents = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();
    };
  }

  private cleanupEvents: () => void = () => {};

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const delta = Math.min((nowMs - this.lastTickMs) / 1000, 0.28);
    const elapsed = (nowMs - this.startTimeMs) / 1000;
    this.lastTickMs = nowMs;

    // Periodically refresh auto time-of-day target
    if (this.lightingMode === 'auto' && nowMs - this.lastAutoCheckMs > 15000) {
      this.lastAutoCheckMs = nowMs;
      this.targetLighting = getLightingConfig('auto', new Date());
    }

    // Smoothly interpolate time-of-day lighting
    const lightLerp = 1 - Math.exp(-5.0 * delta);
    const cfg = this.targetLighting;
    if (this.scene.background instanceof THREE.Color) {
      _tmpColor.setHex(cfg.skyHex);
      this.scene.background.lerp(_tmpColor, lightLerp);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      _tmpColor.setHex(cfg.fogHex);
      this.scene.fog.color.lerp(_tmpColor, lightLerp);
    }
    if (this.groundMat) {
      _tmpColor.setHex(cfg.groundHex);
      this.groundMat.color.lerp(_tmpColor, lightLerp);
    }
    _tmpColor.setHex(cfg.hemiSkyHex);
    this.hemiLight.color.lerp(_tmpColor, lightLerp);
    _tmpColor.setHex(cfg.hemiGroundHex);
    this.hemiLight.groundColor.lerp(_tmpColor, lightLerp);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, cfg.hemiIntensity, lightLerp);

    _tmpColor.setHex(cfg.keyColorHex);
    this.keyLight.color.lerp(_tmpColor, lightLerp);
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, cfg.keyIntensity, lightLerp);
    _targetKeyPos.set(...cfg.keyPosition);
    this.keyLight.position.lerp(_targetKeyPos, lightLerp);

    _tmpColor.setHex(cfg.rimColorHex);
    this.rimLight.color.lerp(_tmpColor, lightLerp);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, cfg.rimIntensity, lightLerp);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.scene.environmentIntensity,
      cfg.envIntensity,
      lightLerp,
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(this.renderer.toneMappingExposure, cfg.exposure, lightLerp);

    this.screenMaterials.forEach((mat) => {
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, cfg.screenEmissiveIntensity, lightLerp);
    });
    this.roomHandles.forEach((handle) => {
      const isInUse = handle.room.derivedStatus === 'IN_USE';
      const targetCeilingIntensity = computeRoomCeilingLightTarget(handle.room.derivedStatus, cfg);
      handle.ceilingSpotLight.intensity = THREE.MathUtils.lerp(
        handle.ceilingSpotLight.intensity,
        targetCeilingIntensity,
        lightLerp,
      );
      handle.ceilingPanelMat.emissiveIntensity = THREE.MathUtils.lerp(
        handle.ceilingPanelMat.emissiveIntensity,
        isInUse ? 1.5 : 0.04,
        lightLerp,
      );
      handle.lampMat.emissiveIntensity = THREE.MathUtils.lerp(
        handle.lampMat.emissiveIntensity,
        isInUse ? 0.95 : 0.03,
        lightLerp,
      );
    });

    // Advance walking pedestrians inside building concourse & in front of classrooms
    this.walkers.forEach((walker) => {
      walker.distance += walker.spec.speed * delta;
      const pose = sampleClosedLoopPose(walker.spec.waypoints, walker.distance);
      walker.currentYaw = shortestAngleLerp(walker.currentYaw, pose.yaw, Math.min(1, delta * 9));
      walker.group.position.set(pose.x, 0.12, pose.z);
      walker.group.rotation.y = walker.currentYaw;

      const angles = computeWalkingLimbAngles(walker.distance, walker.phaseOffset);
      walker.leftLegPivot.rotation.x = angles.leftLegRotX;
      walker.rightLegPivot.rotation.x = angles.rightLegRotX;
      walker.leftArmPivot.rotation.x = angles.leftArmRotX;
      walker.rightArmPivot.rotation.x = angles.rightArmRotX;
      walker.bodyGroup.position.y = angles.bobY;
      walker.headGroup.rotation.y = angles.headYaw;
    });

    if (this.isCameraTransitioning) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 5.5, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 5.5, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 5.5, delta);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _targetLookAt.x, 5.5, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _targetLookAt.y, 5.5, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _targetLookAt.z, 5.5, delta);

      if (this.camera.position.distanceTo(_targetCamPos) < 0.08) {
        this.isCameraTransitioning = false;
      }
    }

    // Lively classroom dialogue & discussion animations in IN_USE rooms
    this.roomHandles.forEach((handle) => {
      if (!handle.charactersGroup.visible) return;
      const teacherTurn = Math.sin(elapsed * 2.2) > -0.15;

      handle.animatedParts.forEach((part) => {
        if (part.kind === 'teacher-body') {
          part.mesh.position.y = part.baseY + Math.abs(Math.sin(elapsed * 2.8 + part.phase)) * 0.03;
        } else if (part.kind === 'teacher-head') {
          part.mesh.rotation.y = Math.sin(elapsed * 1.15 + part.phase) * 0.42;
          part.mesh.rotation.x = Math.sin(elapsed * 4.8 + part.phase) * 0.09;
        } else if (part.kind === 'teacher-arm-r') {
          part.mesh.rotation.x = Math.sin(elapsed * 3.6 + part.phase) * 0.28;
        } else if (part.kind === 'teacher-arm-l') {
          part.mesh.rotation.x = Math.cos(elapsed * 3.2 + part.phase) * 0.24;
          part.mesh.rotation.z = -0.1 - Math.abs(Math.sin(elapsed * 2.4)) * 0.18;
        } else if (part.kind === 'teacher-bubble') {
          part.mesh.visible = teacherTurn;
          part.mesh.position.y = part.baseY + Math.sin(elapsed * 4.0) * 0.05;
          if (part.mesh.visible) {
            part.mesh.getWorldPosition(_bubbleWorldPos);
            _bubbleLookTarget.set(this.camera.position.x, _bubbleWorldPos.y, this.camera.position.z);
            part.mesh.lookAt(_bubbleLookTarget);
          }
        } else if (part.kind === 'student-head') {
          part.mesh.rotation.x = Math.sin(elapsed * 3.2 + part.phase) * 0.11;
          part.mesh.rotation.y = part.baseRotY + Math.sin(elapsed * 1.4 + part.phase) * 0.16;
        } else if (part.kind === 'student-talk-head') {
          part.mesh.rotation.y = part.baseRotY + Math.sin(elapsed * 2.0 + part.phase) * 0.24;
          part.mesh.rotation.x = Math.sin(elapsed * 5.2 + part.phase) * 0.12;
        } else if (part.kind === 'student-arm-l') {
          part.mesh.rotation.x = Math.sin(elapsed * 4.0 + part.phase) * 0.22;
        } else if (part.kind === 'student-arm-r') {
          part.mesh.rotation.x = Math.cos(elapsed * 3.8 + part.phase) * 0.22;
        } else if (part.kind === 'student-hand') {
          part.mesh.rotation.z = Math.sin(elapsed * 4.2 + part.phase) * 0.22;
          part.mesh.rotation.x = Math.sin(elapsed * 2.6 + part.phase) * 0.12;
        } else if (part.kind === 'student-bubble') {
          part.mesh.visible = !teacherTurn;
          part.mesh.position.y = part.baseY + Math.sin(elapsed * 4.4 + part.phase) * 0.05;
          if (part.mesh.visible) {
            part.mesh.getWorldPosition(_bubbleWorldPos);
            _bubbleLookTarget.set(this.camera.position.x, _bubbleWorldPos.y, this.camera.position.z);
            part.mesh.lookAt(_bubbleLookTarget);
          }
        }
      });
    });

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupEvents();
    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof CSS2DObject && obj.element.parentNode) {
        obj.element.parentNode.removeChild(obj.element);
      }
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.labelRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.labelRenderer.domElement);
    }
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
