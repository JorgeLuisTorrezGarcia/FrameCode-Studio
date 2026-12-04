import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
} from '../engine/remotionContext';
import {
  sampleSpeechAmplitude,
  useAudioSpeechEnvelope,
} from '../engine/speechAudioEnvelope';

export interface Avatar3DProps {
  src?: string;
  audioSrc?: string;
  audioOffsetFrames?: number;
  speaking?: boolean;
  talkIntensity?: number;
  gestureStrength?: number;
  cameraPreset?: 'closeup' | 'bust' | 'full';
  positionPreset?: 'center' | 'right' | 'left' | 'bottom-right' | 'bottom-left';
  scale?: number;
  rotationY?: number;
  accentColor?: string;
  rimLightColor?: string;
  showBackdropCard?: boolean;
  showSpeechRing?: boolean;
  animationName?: string;
  syncRender?: boolean;
  renderNonce?: number;
  onFrameDrawn?: (info: {
    renderNonce: number;
    src: string;
    frame: number;
    ok: boolean;
    error?: string;
  }) => void;
}

interface RigBinding {
  root: THREE.Object3D;
  modelHeight: number;
  mouthPrimaryMorphs: Array<{ mesh: THREE.Mesh; idx: number; base: number }>;
  mouthSecondaryMorphs: Array<{ mesh: THREE.Mesh; idx: number; base: number }>;
  blinkMorphs: Array<{ mesh: THREE.Mesh; idx: number; base: number }>;
  jawNodes: Array<{ obj: THREE.Object3D; baseRotX: number }>;
  headNodes: Array<{
    obj: THREE.Object3D;
    baseRotX: number;
    baseRotY: number;
    baseRotZ: number;
  }>;
  mixer: THREE.AnimationMixer | null;
  activeClip: THREE.AnimationClip | null;
  proceduralJawPivot: THREE.Object3D | null;
  proceduralVisorMat: THREE.MeshStandardMaterial | null;
  speechRingMesh: THREE.Mesh | null;
  speechHaloMesh: THREE.Mesh | null;
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

let cachedIsSoftwareGl: boolean | null = null;

function detectSoftwareWebGL(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedIsSoftwareGl;
  } catch {
    cachedIsSoftwareGl = true;
    return true;
  }
}

function disposeObjectTree(obj: THREE.Object3D | null, forceShared = false) {
  if (!obj) return;
  obj.traverse((child) => {
    if (!forceShared && child.userData?.__sharedCacheAsset) return;
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        disposeMaterialTextures(m);
        m.dispose();
      });
    } else if (mat) {
      disposeMaterialTextures(mat);
      mat.dispose();
    }
  });
}

function disposeMaterialTextures(mat: THREE.Material) {
  const std = mat as THREE.MeshStandardMaterial;
  std.map?.dispose();
  std.normalMap?.dispose();
  std.roughnessMap?.dispose();
  std.metalnessMap?.dispose();
  std.emissiveMap?.dispose();
  std.aoMap?.dispose();
}

interface CachedGltfAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const gltfAssetCache = new Map<string, Promise<CachedGltfAsset>>();
const MAX_GLTF_CACHE_ENTRIES = 12;

function loadCachedGltf(url: string): Promise<CachedGltfAsset> {
  const existing = gltfAssetCache.get(url);
  if (existing) {
    gltfAssetCache.delete(url);
    gltfAssetCache.set(url, existing);
    return existing;
  }

  const task = new Promise<CachedGltfAsset>((resolve, reject) => {
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/vendor/draco/');
    loader.setDRACOLoader(dracoLoader);

    loader.load(
      url,
      (gltf: GLTF) => {
        dracoLoader.dispose();
        gltf.scene.traverse((obj) => {
          obj.userData.__sharedCacheAsset = true;
        });
        resolve({
          scene: gltf.scene,
          animations: gltf.animations || [],
        });
      },
      undefined,
      (err) => {
        dracoLoader.dispose();
        gltfAssetCache.delete(url);
        reject(
          err instanceof Error
            ? err
            : new Error('No se pudo cargar el modelo .glb')
        );
      }
    );
  });

  if (gltfAssetCache.size >= MAX_GLTF_CACHE_ENTRIES) {
    const oldestKey = gltfAssetCache.keys().next().value;
    if (oldestKey) {
      const oldPromise = gltfAssetCache.get(oldestKey);
      gltfAssetCache.delete(oldestKey);
      oldPromise
        ?.then((asset) => disposeObjectTree(asset.scene, true))
        .catch(() => {});
    }
  }

  gltfAssetCache.set(url, task);
  return task;
}

interface PooledStageCore {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  avatarPivot: THREE.Group;
  rimLight: THREE.DirectionalLight;
  envTexture: THREE.Texture | null;
  isSoftwareGl: boolean;
  contextLost: boolean;
}

const webglStagePool: PooledStageCore[] = [];
const MAX_POOLED_STAGES = 3;

function acquireWebGLStage(): PooledStageCore {
  while (webglStagePool.length > 0) {
    const pooled = webglStagePool.pop()!;
    if (!pooled.contextLost) {
      pooled.avatarPivot.clear();
      pooled.avatarPivot.rotation.set(0, 0, 0);
      pooled.avatarPivot.position.set(0, 0, 0);
      return pooled;
    }
    pooled.envTexture?.dispose();
    pooled.renderer.dispose();
  }

  const isSoftwareGl = detectSoftwareWebGL();
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.set(0, 0.88, 3.3);
  camera.lookAt(0, 0.82, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmrem.dispose();

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.9);
  keyLight.position.set(2.4, 3.2, 3.2);
  keyLight.castShadow = !isSoftwareGl;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.75);
  fillLight.position.set(-2.6, 1.8, 2.2);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.6);
  rimLight.position.set(-1.5, 2.4, -2.8);
  scene.add(rimLight);

  const avatarPivot = new THREE.Group();
  scene.add(avatarPivot);

  const stage: PooledStageCore = {
    scene,
    camera,
    renderer,
    avatarPivot,
    rimLight,
    envTexture: envTarget.texture,
    isSoftwareGl,
    contextLost: false,
  };

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stage.contextLost = true;
  });

  return stage;
}

function releaseWebGLStage(stage: PooledStageCore) {
  stage.avatarPivot.clear();
  stage.renderer.domElement.remove();
  if (!stage.contextLost && webglStagePool.length < MAX_POOLED_STAGES) {
    webglStagePool.push(stage);
  } else {
    stage.envTexture?.dispose();
    stage.renderer.dispose();
  }
}

/**
 * Builds a multi-part composite 3D studio presenter bust when no external .glb is assigned yet.
 * Pivot sits flush at y = 0 so framing behaves identically to loaded .glb avatars.
 */
function createProceduralPresenterRig(accentHex: string): {
  group: THREE.Group;
  jawPivot: THREE.Group;
  visorMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex || '#10B981');

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.18,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.22,
    metalness: 0.85,
  });
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.12,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    emissive: accent,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.7,
  });

  // Pedestal base
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.54, 0.12, 32),
    trimMat
  );
  pedestal.position.y = 0.06;
  group.add(pedestal);

  // Torso jacket + collar
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.44, 0.85, 24),
    suitMat
  );
  torso.position.y = 0.54;
  group.add(torso);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.045, 14, 28),
    trimMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.98;
  group.add(collar);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.18, 20),
    trimMat
  );
  neck.position.y = 1.08;
  group.add(neck);

  // Head assembly
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.y = 1.36;

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 32, 24),
    shellMat
  );
  cranium.scale.set(0.92, 1.05, 0.96);
  headGroup.add(cranium);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.1, 0.12),
    visorMat
  );
  visor.position.set(0, 0.05, 0.18);
  headGroup.add(visor);

  // Articulated jaw plate that opens dynamically while talking
  const jawPivot = new THREE.Group();
  jawPivot.name = 'Jaw';
  jawPivot.position.set(0, -0.07, 0.04);

  const jawMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.09, 0.2),
    shellMat
  );
  jawMesh.position.set(0, -0.045, 0.08);
  jawPivot.add(jawMesh);

  const micArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8),
    trimMat
  );
  micArm.rotation.z = Math.PI / 3;
  micArm.position.set(0.16, -0.02, 0.14);
  headGroup.add(micArm);

  headGroup.add(jawPivot);
  group.add(headGroup);

  return { group, jawPivot, visorMat };
}

function inspectAndBindRig(
  modelRoot: THREE.Object3D,
  animations: THREE.AnimationClip[],
  animationName?: string
): Omit<RigBinding, 'proceduralJawPivot' | 'proceduralVisorMat' | 'speechRingMesh' | 'speechHaloMesh'> {
  const mouthPrimaryMorphs: RigBinding['mouthPrimaryMorphs'] = [];
  const mouthSecondaryMorphs: RigBinding['mouthSecondaryMorphs'] = [];
  const blinkMorphs: RigBinding['blinkMorphs'] = [];
  const jawNodes: RigBinding['jawNodes'] = [];
  const headNodes: RigBinding['headNodes'] = [];

  const primaryMorphRx =
    /jaw.?open|mouth.?open|viseme_aa|viseme_oh|viseme_ou|vrc\.v_aa|open.?mouth|speak|talk|^aa$|^oh$|^a$/i;
  const secondaryMorphRx =
    /viseme_ee|viseme_ih|viseme_ch|viseme_ff|mouth.?funnel|mouth.?pucker|mouth.?smile|lip|vrc\.v_(ee|ih|ou)/i;
  const blinkMorphRx = /eye.?blink|blink/i;
  const jawNodeRx = /\b(jaw|chin|mandible|lower.?lip)\b/i;
  const headNodeRx = /\b(head|neck)\b/i;

  modelRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        for (const [name, idx] of Object.entries(mesh.morphTargetDictionary)) {
          const base = mesh.morphTargetInfluences[idx] ?? 0;
          if (primaryMorphRx.test(name)) {
            mouthPrimaryMorphs.push({ mesh, idx, base });
          } else if (secondaryMorphRx.test(name)) {
            mouthSecondaryMorphs.push({ mesh, idx, base });
          } else if (blinkMorphRx.test(name)) {
            blinkMorphs.push({ mesh, idx, base });
          }
        }
      }
    }

    if (obj.name && jawNodeRx.test(obj.name)) {
      jawNodes.push({ obj, baseRotX: obj.rotation.x });
    } else if (obj.name && headNodeRx.test(obj.name)) {
      headNodes.push({
        obj,
        baseRotX: obj.rotation.x,
        baseRotY: obj.rotation.y,
        baseRotZ: obj.rotation.z,
      });
    }
  });

  // Fallback: if model has morph targets with non-standard names, use first 1-2 morphs softly
  if (mouthPrimaryMorphs.length === 0) {
    modelRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (
        mesh.isMesh &&
        mesh.morphTargetInfluences &&
        mesh.morphTargetInfluences.length > 0 &&
        mouthPrimaryMorphs.length === 0
      ) {
        mouthPrimaryMorphs.push({
          mesh,
          idx: 0,
          base: mesh.morphTargetInfluences[0] ?? 0,
        });
      }
    });
  }

  let mixer: THREE.AnimationMixer | null = null;
  let activeClip: THREE.AnimationClip | null = null;
  if (animations.length > 0) {
    mixer = new THREE.AnimationMixer(modelRoot);
    if (animationName?.trim()) {
      activeClip =
        THREE.AnimationClip.findByName(animations, animationName.trim()) ?? null;
    }
    if (!activeClip) {
      activeClip =
        animations.find((c) => /talk|speak|idle|present/i.test(c.name)) ??
        animations[0];
    }
    if (activeClip) {
      mixer.clipAction(activeClip).play();
    }
  }

  // Normalize scale to ~1.7m standing height and pivot flush at y = 0
  _box.setFromObject(modelRoot);
  _box.getSize(_size);
  _box.getCenter(_center);

  const safeHeight = Math.max(0.001, _size.y);
  const normScale = 1.7 / safeHeight;
  modelRoot.scale.multiplyScalar(normScale);

  _box.setFromObject(modelRoot);
  _box.getCenter(_center);
  _box.getSize(_size);

  modelRoot.position.x -= _center.x;
  modelRoot.position.z -= _center.z;
  modelRoot.position.y -= _box.min.y;

  return {
    root: modelRoot,
    modelHeight: Math.max(0.5, _size.y),
    mouthPrimaryMorphs,
    mouthSecondaryMorphs,
    blinkMorphs,
    jawNodes,
    headNodes,
    mixer,
    activeClip,
  };
}

function getWrapperPlacementStyle(
  positionPreset: Avatar3DProps['positionPreset'],
  width: number,
  height: number,
  scale: number,
  showBackdropCard: boolean,
  accentColor: string
): React.CSSProperties {
  const baseUnit = Math.min(width, height) / 1080;
  const clampedScale = Math.max(0.4, Math.min(2, scale));

  if (positionPreset === 'center') {
    const boxW = Math.min(width * 0.85, 860 * baseUnit * clampedScale);
    const boxH = Math.min(height * 0.88, 860 * baseUnit * clampedScale);
    return {
      width: boxW,
      height: boxH,
      position: 'relative',
      borderRadius: showBackdropCard ? 22 * baseUnit : 0,
      backgroundColor: showBackdropCard ? 'rgba(15, 23, 42, 0.72)' : 'transparent',
      border: showBackdropCard ? `1px solid ${accentColor}55` : 'none',
    };
  }

  const pipSize = Math.round(420 * baseUnit * clampedScale);
  const margin = Math.round(44 * baseUnit);

  const placement: React.CSSProperties = {
    position: 'absolute',
    width: pipSize,
    height: Math.round(pipSize * 1.12),
    borderRadius: showBackdropCard ? 22 * baseUnit : 16 * baseUnit,
    backgroundColor: showBackdropCard ? 'rgba(11, 15, 23, 0.84)' : 'transparent',
    border: showBackdropCard ? `1px solid ${accentColor}66` : 'none',
    boxShadow: showBackdropCard ? '0 24px 54px rgba(0,0,0,0.55)' : 'none',
    overflow: 'hidden',
  };

  if (positionPreset === 'bottom-right') {
    placement.right = margin;
    placement.bottom = margin;
  } else if (positionPreset === 'bottom-left') {
    placement.left = margin;
    placement.bottom = margin;
  } else if (positionPreset === 'right') {
    placement.right = margin;
    placement.top = '50%';
    placement.transform = 'translateY(-50%)';
    placement.width = Math.round(width * 0.42 * clampedScale);
    placement.height = Math.round(height * 0.76 * clampedScale);
  } else if (positionPreset === 'left') {
    placement.left = margin;
    placement.top = '50%';
    placement.transform = 'translateY(-50%)';
    placement.width = Math.round(width * 0.42 * clampedScale);
    placement.height = Math.round(height * 0.76 * clampedScale);
  }

  return placement;
}

export const Avatar3D: React.FC<Avatar3DProps> = ({
  src = '',
  audioSrc = '',
  audioOffsetFrames = 0,
  speaking = true,
  talkIntensity = 1,
  gestureStrength = 0.8,
  cameraPreset = 'bust',
  positionPreset = 'center',
  scale = 1,
  rotationY = 0,
  accentColor = '#10B981',
  rimLightColor = '#38BDF8',
  showBackdropCard = false,
  showSpeechRing = true,
  animationName = '',
  syncRender = false,
  renderNonce = 0,
  onFrameDrawn,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { envelope, sampleRateHz } = useAudioSpeechEnvelope(audioSrc);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelVersion, setModelVersion] = useState(0);
  const loadedKeyRef = useRef<string | null>(null);
  const onFrameDrawnRef = useRef(onFrameDrawn);
  onFrameDrawnRef.current = onFrameDrawn;
  const latestSyncTargetRef = useRef({
    src: src?.trim() || '',
    frame,
    renderNonce,
  });
  latestSyncTargetRef.current = {
    src: src?.trim() || '',
    frame,
    renderNonce,
  };

  const threeRef = useRef<{
    stage: PooledStageCore;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    avatarPivot: THREE.Group;
    rimLight: THREE.DirectionalLight;
    rig: RigBinding | null;
    isSoftwareGl: boolean;
    requestRender: () => void;
    disposeLoop: () => void;
  } | null>(null);

  // Acquire pooled Three.js WebGL stage (reuses compiled RoomEnvironment PMREM across scenes)
  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const stage = acquireWebGLStage();
    const { scene, camera, renderer, avatarPivot, rimLight, isSoftwareGl } = stage;
    rimLight.color.set(rimLightColor || '#38BDF8');

    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 32);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // Fall through
      }
      frameId = window.setTimeout(cb, 32);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const w = Math.max(64, mountEl.clientWidth);
        const h = Math.max(64, mountEl.clientHeight);
        if (
          renderer.domElement.width !== Math.round(w * renderer.getPixelRatio()) ||
          renderer.domElement.height !== Math.round(h * renderer.getPixelRatio())
        ) {
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    threeRef.current = {
      stage,
      scene,
      camera,
      renderer,
      avatarPivot,
      rimLight,
      rig: null,
      isSoftwareGl,
      requestRender,
      disposeLoop: () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
      },
    };

    return () => {
      const ctx = threeRef.current;
      if (ctx) {
        ctx.disposeLoop();
        if (ctx.rig) {
          ctx.rig.mixer?.stopAllAction();
          disposeObjectTree(ctx.rig.root);
          disposeObjectTree(ctx.rig.speechRingMesh);
          disposeObjectTree(ctx.rig.speechHaloMesh);
        }
        releaseWebGLStage(ctx.stage);
        threeRef.current = null;
      }
    };
  }, []);

  // Load external .glb model OR mount procedural 3D presenter when src is empty
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;

    let cancelled = false;
    const trimmedSrc = src?.trim() || '';
    const targetKey = `${trimmedSrc}::${animationName.trim()}`;
    loadedKeyRef.current = null;
    setLoadError(null);

    const clearPreviousRig = () => {
      ctx.avatarPivot.clear();
      if (ctx.rig) {
        ctx.rig.mixer?.stopAllAction();
        disposeObjectTree(ctx.rig.root);
        disposeObjectTree(ctx.rig.speechRingMesh);
        disposeObjectTree(ctx.rig.speechHaloMesh);
        ctx.rig = null;
      }
    };

    const attachSpeechRing = (modelHeight: number) => {
      const accent = new THREE.Color(accentColor || '#10B981');
      const ringGeo = new THREE.RingGeometry(0.42, 0.49, 48);
      const ringMat = new THREE.MeshBasicMaterial({
        color: accent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.015;

      const haloGeo = new THREE.RingGeometry(0.54, 0.57, 48);
      const haloMat = new THREE.MeshBasicMaterial({
        color: accent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.rotation.x = -Math.PI / 2;
      haloMesh.position.y = 0.012;

      ctx.avatarPivot.add(ringMesh);
      ctx.avatarPivot.add(haloMesh);
      void modelHeight;
      return { ringMesh, haloMesh };
    };

    const applyInitialCameraFraming = (modelHeight: number) => {
      if (cameraPreset === 'closeup') {
        ctx.camera.position.set(0, modelHeight * 0.85, 0.92);
        ctx.camera.lookAt(0, modelHeight * 0.82, 0);
      } else if (cameraPreset === 'bust') {
        ctx.camera.position.set(0, modelHeight * 0.72, 1.55);
        ctx.camera.lookAt(0, modelHeight * 0.66, 0);
      } else {
        ctx.camera.position.set(0, modelHeight * 0.52, 3.3);
        ctx.camera.lookAt(0, modelHeight * 0.48, 0);
      }
      ctx.avatarPivot.rotation.y = (rotationY * Math.PI) / 180;
    };

    clearPreviousRig();

    if (!trimmedSrc || trimmedSrc === 'procedural-presenter') {
      const proc = createProceduralPresenterRig(accentColor);
      const bound = inspectAndBindRig(proc.group, [], animationName);
      const { ringMesh, haloMesh } = attachSpeechRing(bound.modelHeight);
      ctx.avatarPivot.add(bound.root);
      ctx.rig = {
        ...bound,
        proceduralJawPivot: proc.jawPivot,
        proceduralVisorMat: proc.visorMat,
        speechRingMesh: ringMesh,
        speechHaloMesh: haloMesh,
      };
      applyInitialCameraFraming(bound.modelHeight);
      loadedKeyRef.current = targetKey;
      setModelVersion((v) => v + 1);
      if (!syncRender) {
        ctx.requestRender();
      }
      return;
    }

    loadCachedGltf(trimmedSrc)
      .then((asset) => {
        if (cancelled) return;
        clearPreviousRig();
        const clonedRoot = SkeletonUtils.clone(asset.scene);
        clonedRoot.traverse((obj) => {
          obj.userData.__sharedCacheAsset = true;
        });
        const bound = inspectAndBindRig(
          clonedRoot,
          asset.animations,
          animationName
        );
        const { ringMesh, haloMesh } = attachSpeechRing(bound.modelHeight);
        ctx.avatarPivot.add(bound.root);
        ctx.rig = {
          ...bound,
          proceduralJawPivot: null,
          proceduralVisorMat: null,
          speechRingMesh: ringMesh,
          speechHaloMesh: haloMesh,
        };
        applyInitialCameraFraming(bound.modelHeight);
        if (!ctx.isSoftwareGl) {
          ctx.renderer.compile(ctx.scene, ctx.camera);
        }
        loadedKeyRef.current = targetKey;
        setModelVersion((v) => v + 1);
        if (!syncRender) {
          ctx.requestRender();
        }
      })
      .catch((err) => {
        if (cancelled) return;
        loadedKeyRef.current = null;
        clearPreviousRig();
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el modelo .glb';
        setLoadError(msg);
        if (syncRender) {
          const target = latestSyncTargetRef.current;
          onFrameDrawnRef.current?.({
            renderNonce: target.renderNonce,
            src: trimmedSrc,
            frame: target.frame,
            ok: false,
            error: msg,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src, animationName]);

  // Deterministic frame-by-frame pose, lip-sync, lighting & camera framing update
  useEffect(() => {
    const trimmedSrc = src?.trim() || '';
    const targetKey = `${trimmedSrc}::${animationName.trim()}`;

    if (loadError) {
      if (syncRender) {
        const timer = window.setTimeout(() => {
          onFrameDrawnRef.current?.({
            renderNonce,
            src: trimmedSrc,
            frame,
            ok: false,
            error: loadError,
          });
        }, 0);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    const ctx = threeRef.current;
    if (!ctx || !ctx.rig || loadedKeyRef.current !== targetKey) return;

    const rig = ctx.rig;
    const safeFps = Math.max(1, fps);
    const timeSec = Math.max(0, frame / safeFps);

    const speech = sampleSpeechAmplitude({
      frame,
      fps: safeFps,
      envelope,
      sampleRateHz,
      audioOffsetFrames,
      speaking,
      talkIntensity,
    });

    // Update rim & ring accent colors
    ctx.rimLight.color.set(rimLightColor || '#38BDF8');

    // 1. Update embedded glTF AnimationMixer deterministically
    if (rig.mixer && rig.activeClip && rig.activeClip.duration > 0) {
      rig.mixer.setTime(timeSec % rig.activeClip.duration);
    }

    // 2. Drive Morph Targets (ARKit / ReadyPlayerMe / Blender shape keys)
    const secondaryShape =
      speech * (0.35 + 0.65 * Math.abs(Math.sin(timeSec * 9.5)));
    for (const m of rig.mouthPrimaryMorphs) {
      if (m.mesh.morphTargetInfluences) {
        m.mesh.morphTargetInfluences[m.idx] = Math.min(
          1,
          m.base + speech * 0.88
        );
      }
    }
    for (const m of rig.mouthSecondaryMorphs) {
      if (m.mesh.morphTargetInfluences) {
        m.mesh.morphTargetInfluences[m.idx] = Math.min(
          0.9,
          m.base + secondaryShape * 0.65
        );
      }
    }

    // Natural deterministic eye blink every ~3.4s
    const blinkCycle = timeSec % 3.4;
    const blinkWeight =
      blinkCycle > 3.18 && blinkCycle < 3.34
        ? Math.sin(((blinkCycle - 3.18) / 0.16) * Math.PI)
        : 0;
    for (const b of rig.blinkMorphs) {
      if (b.mesh.morphTargetInfluences) {
        b.mesh.morphTargetInfluences[b.idx] = Math.min(1, b.base + blinkWeight);
      }
    }

    // 3. Drive Skeletal Jaw & Head/Neck presenter gestures
    for (const j of rig.jawNodes) {
      j.obj.rotation.x = j.baseRotX + speech * 0.26;
    }

    const gGain = Math.max(0, Math.min(2, gestureStrength));
    const headNod =
      Math.sin(timeSec * 2.4) * (0.025 + speech * 0.055) * gGain;
    const headTurn = Math.sin(timeSec * 1.15) * (0.04 + speech * 0.05) * gGain;
    const headTilt = Math.cos(timeSec * 1.65) * (0.015 + speech * 0.03) * gGain;

    for (const h of rig.headNodes) {
      h.obj.rotation.x = h.baseRotX + headNod;
      h.obj.rotation.y = h.baseRotY + headTurn;
      h.obj.rotation.z = h.baseRotZ + headTilt;
    }

    // 4. Procedural presenter fallback jaw & visor glow
    if (rig.proceduralJawPivot) {
      rig.proceduralJawPivot.rotation.x = speech * 0.34;
    }
    if (rig.proceduralVisorMat) {
      rig.proceduralVisorMat.emissive.set(accentColor || '#10B981');
      rig.proceduralVisorMat.emissiveIntensity = 0.6 + speech * 1.15;
    }

    // 5. Subtle whole-presenter breathing/sway (crucial for rigid .glb without bones/morphs)
    const hasFacialRig =
      rig.mouthPrimaryMorphs.length > 0 || rig.jawNodes.length > 0;
    const bodySwayScale = hasFacialRig ? 0.35 : 0.9;
    const baseYawRad = (rotationY * Math.PI) / 180;
    ctx.avatarPivot.rotation.y =
      baseYawRad + Math.sin(timeSec * 1.1) * 0.055 * gGain * bodySwayScale;
    ctx.avatarPivot.rotation.x =
      Math.sin(timeSec * 2.6) * (0.015 + speech * 0.035) * gGain * bodySwayScale;
    ctx.avatarPivot.position.y =
      Math.sin(timeSec * 2.1) * (0.008 + speech * 0.014) * gGain;

    // 6. Reactive acoustic speech ring
    if (rig.speechRingMesh && rig.speechHaloMesh) {
      rig.speechRingMesh.visible = Boolean(showSpeechRing);
      rig.speechHaloMesh.visible = Boolean(showSpeechRing);
      if (showSpeechRing) {
        const ringMat = rig.speechRingMesh.material as THREE.MeshBasicMaterial;
        const haloMat = rig.speechHaloMesh.material as THREE.MeshBasicMaterial;
        ringMat.color.set(accentColor || '#10B981');
        haloMat.color.set(accentColor || '#10B981');
        const pulse = 1 + speech * 0.28;
        rig.speechRingMesh.scale.setScalar(pulse);
        rig.speechHaloMesh.scale.setScalar(1 + speech * 0.45);
        ringMat.opacity = 0.35 + speech * 0.55;
        haloMat.opacity = 0.14 + speech * 0.36;
      }
    }

    // 7. Camera framing preset
    const h = rig.modelHeight;
    if (cameraPreset === 'closeup') {
      ctx.camera.position.set(0, h * 0.85, 0.92);
      ctx.camera.lookAt(0, h * 0.82, 0);
    } else if (cameraPreset === 'bust') {
      ctx.camera.position.set(0, h * 0.72, 1.55);
      ctx.camera.lookAt(0, h * 0.66, 0);
    } else {
      ctx.camera.position.set(0, h * 0.52, 3.3);
      ctx.camera.lookAt(0, h * 0.48, 0);
    }

    ctx.avatarPivot.updateMatrixWorld(true);
    ctx.camera.updateMatrixWorld(true);

    if (!syncRender) {
      ctx.requestRender();
      return;
    }

    let cancelled = false;
    const mountEl = mountRef.current;
    if (mountEl) {
      const cw = Math.max(64, mountEl.clientWidth);
      const ch = Math.max(64, mountEl.clientHeight);
      const dpr = ctx.renderer.getPixelRatio();
      const targetW = Math.round(cw * dpr);
      const targetH = Math.round(ch * dpr);
      if (
        ctx.renderer.domElement.width !== targetW ||
        ctx.renderer.domElement.height !== targetH
      ) {
        ctx.renderer.setSize(cw, ch, false);
        ctx.camera.aspect = cw / ch;
        ctx.camera.updateProjectionMatrix();
      }
    }

    ctx.renderer.render(ctx.scene, ctx.camera);
    try {
      const gl = ctx.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.finish === 'function') {
        gl.finish();
      } else if (typeof gl.flush === 'function') {
        gl.flush();
      }
    } catch {
      // Ignore WebGL finish errors
    }

    queueMicrotask(() => {
      if (cancelled) return;
      onFrameDrawnRef.current?.({
        renderNonce,
        src: trimmedSrc,
        frame,
        ok: true,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    frame,
    fps,
    width,
    height,
    envelope,
    sampleRateHz,
    audioOffsetFrames,
    speaking,
    talkIntensity,
    gestureStrength,
    cameraPreset,
    positionPreset,
    scale,
    rotationY,
    accentColor,
    rimLightColor,
    showSpeechRing,
    modelVersion,
    src,
    animationName,
    loadError,
    syncRender,
    renderNonce,
  ]);

  const wrapperStyle = getWrapperPlacementStyle(
    positionPreset,
    width,
    height,
    scale,
    showBackdropCard,
    accentColor
  );

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={wrapperStyle}>
        <div
          ref={mountRef}
          data-framecode-avatar3d={src || 'procedural-presenter'}
          style={{ width: '100%', height: '100%' }}
        />
        {loadError && (
          <div
            style={{
              position: 'absolute',
              inset: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: 16,
              backgroundColor: 'rgba(20, 14, 18, 0.9)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              borderRadius: 12,
              color: '#FCA5A5',
              fontSize: 16,
              fontFamily: 'JetBrains Mono, monospace',
            }}
          >
            Error cargando .glb: {loadError}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
