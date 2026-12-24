import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createHeartMaterials } from './heartMaterials';
import { HeartRig } from './heartBuilder';
import './styles.css';

const LAYER_INFO: Record<number, { badge: string; copy: string }> = {
  0: {
    badge: 'LAYER 01 · FIBROUS PERICARDIAL SAC',
    copy: 'Double-layered translucent fibrous and serous pericardium cradling the heart inside the mediastinum, splitting into anterior and posterior shells on Explode.',
  },
  1: {
    badge: 'LAYER 02 · ANTERIOR VENTRICULAR MYOCARDIAL WALLS',
    copy: 'Removable striated cardiac muscle shells showing the physiological contrast between the 5 mm Right Ventricle (pulmonary circuit) and thick 14 mm Left Ventricle (systemic circuit).',
  },
  2: {
    badge: 'LAYER 03 · INTERVENTRICULAR SEPTUM & POSTERIOR CUP',
    copy: 'Muscular interventricular septum separating deoxygenated and oxygenated blood, sculpted with trabeculae carneae, moderator band, and 4 conical papillary muscles.',
  },
  3: {
    badge: 'LAYER 04 · RIGHT & LEFT ATRIA + SCALLOPED AURICLES',
    copy: 'Upper receiving chambers crowned by ruffled muscular atrial appendages (auricles) that hug the aortic root and pulmonary trunk.',
  },
  4: {
    badge: 'LAYER 05 · CORONARY ARTERIES, CARDIAC VEINS & ADIPOSE',
    copy: 'Branching Left Anterior Descending (LAD), Left Circumflex (LCX), and Right Coronary Artery (RCA) paired with the Great Cardiac Vein and golden subepicardial adipose cushions.',
  },
  5: {
    badge: 'LAYER 06 · 4 LIVE SYNCHRONIZED CARDIAC VALVES',
    copy: 'Tricuspid, Pulmonary, Mitral (bicuspid), and Aortic valves on the fibrous cardiac skeleton — AV valves open during diastole while semilunar valves burst open in ventricular systole.',
  },
  6: {
    badge: 'LAYER 07 · GREAT VESSELS (AORTA, PULMONARY & CAVAE)',
    copy: 'Hollow double-walled Ascending Aorta & 3-branch Aortic Arch (brachiocephalic, left common carotid, left subclavian), bifurcating Pulmonary Trunk, Superior/Inferior Vena Cavae, and 4 Pulmonary Veins.',
  },
  7: {
    badge: 'LAYER 08 · BIOELECTRIC CONDUCTION & DUAL BLOOD FLOW',
    copy: 'Golden pacemaker pulse firing SA Node → Internodal Tracts → AV Node → Bundle of His → Purkinje Fibers in sync with animated sapphire deoxygenated and ruby oxygenated blood flow.',
  },
};

const DEFAULT_SPEC = {
  badge: 'CARDIOLOGY ANATOMICAL SPEC',
  copy: 'Life-proportioned 4-chamber human heart with striated myocardium, golden subepicardial adipose, hollow great vessel lumens, and 4 synchronized valves. Pull Explode to separate all 22 anatomical structures.',
};

type LightingMode = 'dark' | 'light' | 'blueprint';

function computeResponsiveFov(baseFov: number): number {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  return aspect < 1.0 ? Math.min(62, baseFov / Math.pow(aspect, 0.56)) : baseFov;
}

async function init() {
  const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
  const loaderOverlay = document.getElementById('loader-overlay') as HTMLDivElement;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  const gl = renderer.getContext();
  const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuRenderer = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
  const isSoftwareGL = /SwiftShader|llvmpipe|Software|Basic Render/i.test(gpuRenderer);

  renderer.setPixelRatio(isSoftwareGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = !isSoftwareGL;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    computeResponsiveFov(36),
    window.innerWidth / window.innerHeight,
    0.05,
    80
  );
  camera.position.set(-1.45, 0.85, 9.25);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.minDistance = 2.8;
  controls.maxDistance = 21.0;
  controls.enablePan = false;
  controls.target.set(window.innerWidth > 900 ? 0.45 : 0.0, 0.38, 0.0);

  let needsRender = true;
  const markDirty = () => {
    needsRender = true;
  };
  controls.addEventListener('change', markDirty);

  // Instant synchronous studio softbox reflections (moist wet specular highlights on frame 0!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = roomEnv.texture;
  scene.environmentIntensity = 1.2;

  new RGBELoader().load(
    './assets/photo_studio_01_1k.hdr',
    (hdr) => {
      const env = pmrem.fromEquirectangular(hdr);
      scene.environment = env.texture;
      scene.environmentIntensity = 1.24;
      hdr.dispose();
      roomEnv.dispose();
      markDirty();
    },
    undefined,
    () => {
      // Keep RoomEnvironment fallback
    }
  );

  // 360-degree balanced cardiology museum lighting
  const keyLight = new THREE.DirectionalLight(0xfff7f2, 2.15);
  keyLight.position.set(-4.8, 6.8, 6.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(isSoftwareGL ? 512 : 1024, isSoftwareGL ? 512 : 1024);
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 22.0;
  const d = 5.4;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd8ecff, 1.55);
  rimLight.position.set(6.0, 4.5, -5.8);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xffe0d6, 1.2);
  fillLight.position.set(-4.2, -2.4, -4.8);
  scene.add(fillLight);

  const hemiLight = new THREE.HemisphereLight(0xfff8fa, 0x4a3442, 0.90);
  scene.add(hemiLight);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.ShadowMaterial({ opacity: 0.25 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -2.25;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  const materials = createHeartMaterials(renderer, isSoftwareGL ? 1 : undefined, markDirty);
  const rig = new HeartRig(materials);
  scene.add(rig.root);

  if (loaderOverlay) loaderOverlay.classList.add('hidden');

  const state = {
    explode: 0,
    targetExplode: 0,
    bpm: 72,
    flow: 0.75,
    autoSpin: true,
    mode: 'dark' as LightingMode,
    activePreset: 'whole',
    camLerp: false,
    camGoalPos: new THREE.Vector3(-1.35, 1.05, 7.65),
    camGoalTarget: new THREE.Vector3(window.innerWidth > 900 ? 0.52 : 0.0, 0.25, 0.0),
  };

  // Start with Pericardium subtly hidden on Whole Heart so the wet striated myocardium & coronary arteries match reference immediately; shows on Explode or toggle!
  const layerVis = [false, true, true, true, true, true, true, true];
  rig.setLayerVisibility(0, false);
  let focusedLayer = -1;

  const slExplode = document.getElementById('sl-explode') as HTMLInputElement;
  const slBpm = document.getElementById('sl-bpm') as HTMLInputElement;
  const slFlow = document.getElementById('sl-flow') as HTMLInputElement;
  const valExplode = document.getElementById('val-explode')!;
  const valBpm = document.getElementById('val-bpm')!;
  const valFlow = document.getElementById('val-flow')!;
  const stateReadout = document.getElementById('state-readout')!;
  const ecgDot = document.getElementById('ecg-dot')!;
  const ecgPhase = document.getElementById('ecg-phase')!;
  const ecgBpm = document.getElementById('ecg-bpm')!;

  const btnDark = document.getElementById('btn-dark')!;
  const btnLight = document.getElementById('btn-light')!;
  const btnBlueprint = document.getElementById('btn-blueprint')!;
  const btnSpin = document.getElementById('btn-spin')!;
  const btnInspectorToggle = document.getElementById('btn-inspector-toggle')!;
  const btnReset = document.getElementById('btn-reset')!;
  const inspector = document.getElementById('inspector')!;
  const btnClearFocus = document.getElementById('btn-clear-focus') as HTMLButtonElement;
  const detailBadge = document.getElementById('detail-badge')!;
  const detailCopy = document.getElementById('detail-copy')!;

  const presetButtons: Record<string, HTMLElement> = {
    whole: document.getElementById('btn-whole')!,
    cutaway: document.getElementById('btn-cutaway')!,
    valves: document.getElementById('btn-valves')!,
    conduction: document.getElementById('btn-conduction')!,
    explode: document.getElementById('btn-explode')!,
  };

  if (window.innerWidth <= 740) {
    inspector.classList.add('collapsed');
    btnInspectorToggle.classList.remove('active');
  }

  function getOffsetX() {
    return !inspector.classList.contains('collapsed') && window.innerWidth > 900 ? 0.52 : 0.0;
  }

  function animateCamera(pos: [number, number, number], target: [number, number, number]) {
    state.camGoalPos.set(pos[0] + getOffsetX(), pos[1], pos[2]);
    state.camGoalTarget.set(target[0] + getOffsetX(), target[1], target[2]);
    state.camLerp = true;
    markDirty();
  }

  controls.addEventListener('start', () => {
    state.camLerp = false;
    state.autoSpin = false;
    btnSpin.classList.remove('active');
  });

  function updateReadouts() {
    valExplode.textContent = Math.round(state.targetExplode * 100) + '%';
    valBpm.textContent = state.bpm === 0 ? 'PAUSED' : `${state.bpm} BPM`;
    valFlow.textContent = Math.round(state.flow * 100) + '%';
    ecgBpm.textContent = state.bpm === 0 ? '0 BPM' : `${state.bpm} BPM`;

    if (state.targetExplode > 0.35) {
      stateReadout.textContent = 'Full Anatomical Dissection · 22 Separated Cardiac, Valvular & Vascular Structures';
    } else if (state.activePreset === 'cutaway') {
      stateReadout.textContent = '4-Chamber Cutaway · RV & LV Cavities · Papillary Muscles · Live Chordae & Valves';
    } else if (state.activePreset === 'valves') {
      stateReadout.textContent = '4-Valve Fibrous Skeleton · Tricuspid · Pulmonary · Mitral · Aortic Synchronized';
    } else if (state.activePreset === 'conduction') {
      stateReadout.textContent = 'Bioelectric Conduction · SA Node → AV Node → Bundle of His → Purkinje Wave';
    } else {
      stateReadout.textContent = `Intact Beating Heart · ${state.bpm} BPM · Striated Myocardium · Epicardial Coronaries`;
    }

    for (const [k, el] of Object.entries(presetButtons)) {
      el.classList.toggle('active', state.activePreset === k);
    }
  }

  function syncLayerUI() {
    document.querySelectorAll<HTMLElement>('.layer-item').forEach((item) => {
      const id = Number(item.dataset.part);
      const on = layerVis[id];
      item.classList.toggle('hidden-layer', !on);
      item.classList.toggle('focused', focusedLayer === id);
      const vbtn = item.querySelector('.vis-btn') as HTMLButtonElement;
      if (vbtn) {
        vbtn.textContent = on ? 'On' : 'Off';
        vbtn.classList.toggle('active', on);
      }
    });
    btnClearFocus.hidden = focusedLayer < 0;
    if (focusedLayer >= 0 && LAYER_INFO[focusedLayer]) {
      detailBadge.textContent = LAYER_INFO[focusedLayer].badge;
      detailCopy.textContent = LAYER_INFO[focusedLayer].copy;
    } else {
      detailBadge.textContent = DEFAULT_SPEC.badge;
      detailCopy.textContent = DEFAULT_SPEC.copy;
    }
  }

  function setFocus(id: number) {
    focusedLayer = focusedLayer === id ? -1 : id;
    if (state.mode !== 'blueprint') {
      materials.setFocusLayer(focusedLayer, rig.meshesByLayer);
    }
    syncLayerUI();
    markDirty();
  }

  function setLightingMode(mode: LightingMode) {
    state.mode = mode;
    document.body.classList.remove('studio-dark', 'studio-light', 'studio-blueprint');
    document.body.classList.add(
      mode === 'light' ? 'studio-light' : mode === 'blueprint' ? 'studio-blueprint' : 'studio-dark'
    );
    btnDark.classList.toggle('active', mode === 'dark');
    btnLight.classList.toggle('active', mode === 'light');
    btnBlueprint.classList.toggle('active', mode === 'blueprint');

    if (mode === 'blueprint') {
      rig.setXRayMode(true);
      shadowPlane.visible = false;
      renderer.toneMappingExposure = 1.05;
    } else {
      rig.setXRayMode(false);
      if (focusedLayer >= 0) materials.setFocusLayer(focusedLayer, rig.meshesByLayer);
      shadowPlane.visible = true;
      if (mode === 'light') {
        renderer.toneMappingExposure = 1.18;
        keyLight.intensity = 2.35;
        rimLight.intensity = 1.65;
        fillLight.intensity = 1.3;
        hemiLight.intensity = 1.08;
        scene.environmentIntensity = 1.3;
      } else {
        renderer.toneMappingExposure = 1.14;
        keyLight.intensity = 2.15;
        rimLight.intensity = 1.55;
        fillLight.intensity = 1.2;
        hemiLight.intensity = 0.90;
        scene.environmentIntensity = 1.22;
      }
    }
    markDirty();
  }

  function applyPreset(preset: string) {
    state.activePreset = preset;
    focusedLayer = -1;
    if (state.mode !== 'blueprint') materials.setFocusLayer(-1, rig.meshesByLayer);

    for (let i = 0; i < 8; i++) {
      layerVis[i] = i !== 0; // Pericardium on for Explode All, off on intact views for clear muscle detail
    }

    if (preset === 'whole') {
      state.targetExplode = 0;
      slExplode.value = '0';
      animateCamera([-1.45, 0.85, 9.25], [0.0, 0.38, 0.0]);
    } else if (preset === 'cutaway') {
      state.targetExplode = 0;
      slExplode.value = '0';
      layerVis[1] = false;
      layerVis[4] = false;
      animateCamera([-0.85, 0.65, 8.15], [0.0, 0.28, 0.0]);
    } else if (preset === 'valves') {
      state.targetExplode = 0.14;
      slExplode.value = '14';
      layerVis[0] = false;
      layerVis[3] = false;
      layerVis[6] = false;
      animateCamera([-0.45, 5.15, 4.15], [0.0, 0.38, 0.12]);
    } else if (preset === 'conduction') {
      state.targetExplode = 0.06;
      slExplode.value = '6';
      layerVis[1] = false;
      layerVis[4] = false;
      focusedLayer = 7;
      if (state.mode !== 'blueprint') materials.setFocusLayer(7, rig.meshesByLayer);
      animateCamera([-0.95, 0.85, 8.25], [0.0, 0.25, 0.0]);
    } else if (preset === 'explode') {
      state.targetExplode = 0.96;
      slExplode.value = '96';
      layerVis[0] = true;
      animateCamera([-3.45, 2.05, 13.85], [0.15, 0.42, 0.0]);
    }

    for (let i = 0; i < 8; i++) {
      rig.setLayerVisibility(i, layerVis[i]);
    }
    syncLayerUI();
    updateReadouts();
    markDirty();
  }

  btnDark.addEventListener('click', () => setLightingMode('dark'));
  btnLight.addEventListener('click', () => setLightingMode('light'));
  btnBlueprint.addEventListener('click', () => setLightingMode('blueprint'));
  btnSpin.addEventListener('click', () => {
    state.autoSpin = !state.autoSpin;
    btnSpin.classList.toggle('active', state.autoSpin);
    markDirty();
  });
  btnInspectorToggle.addEventListener('click', () => {
    const collapsed = inspector.classList.toggle('collapsed');
    btnInspectorToggle.classList.toggle('active', !collapsed);
  });
  btnClearFocus.addEventListener('click', () => {
    focusedLayer = -1;
    if (state.mode !== 'blueprint') materials.setFocusLayer(-1, rig.meshesByLayer);
    syncLayerUI();
    markDirty();
  });
  btnReset.addEventListener('click', () => {
    state.bpm = 72;
    state.flow = 0.75;
    slBpm.value = '72';
    slFlow.value = '75';
    state.autoSpin = true;
    btnSpin.classList.add('active');
    setLightingMode('dark');
    applyPreset('whole');
  });

  presetButtons.whole.addEventListener('click', () => applyPreset('whole'));
  presetButtons.cutaway.addEventListener('click', () => applyPreset('cutaway'));
  presetButtons.valves.addEventListener('click', () => applyPreset('valves'));
  presetButtons.conduction.addEventListener('click', () => applyPreset('conduction'));
  presetButtons.explode.addEventListener('click', () => applyPreset('explode'));

  slExplode.addEventListener('input', () => {
    state.targetExplode = Number(slExplode.value) / 100;
    state.activePreset = state.targetExplode > 0.35 ? 'explode' : 'whole';
    if (state.targetExplode > 0.35 && !layerVis[0]) {
      layerVis[0] = true;
      rig.setLayerVisibility(0, true);
      syncLayerUI();
    }
    updateReadouts();
    markDirty();
  });
  slBpm.addEventListener('input', () => {
    state.bpm = Number(slBpm.value);
    updateReadouts();
    markDirty();
  });
  slFlow.addEventListener('input', () => {
    state.flow = Number(slFlow.value) / 100;
    updateReadouts();
    markDirty();
  });

  document.querySelectorAll<HTMLElement>('.layer-item').forEach((item) => {
    const id = Number(item.dataset.part);
    item.querySelector('.layer-select')?.addEventListener('click', () => setFocus(id));
    item.querySelector('.vis-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      layerVis[id] = !layerVis[id];
      rig.setLayerVisibility(id, layerVis[id]);
      syncLayerUI();
      markDirty();
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && (e.target as HTMLElement)?.tagName !== 'INPUT') {
      e.preventDefault();
      state.autoSpin = !state.autoSpin;
      btnSpin.classList.toggle('active', state.autoSpin);
      markDirty();
    }
  });

  window.addEventListener('resize', () => {
    camera.fov = computeResponsiveFov(36);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    markDirty();
  });

  syncLayerUI();
  updateReadouts();

  let prevTime = performance.now();
  let lastRenderMs = 0;

  function animate(now: number) {
    const dt = Math.min(isSoftwareGL ? 0.14 : 0.05, Math.max(0.001, (now - prevTime) / 1000));
    prevTime = now;

    const explodeDelta = Math.abs(state.targetExplode - state.explode);
    if (explodeDelta > 0.0015) {
      state.explode += (state.targetExplode - state.explode) * Math.min(1, dt * 8.5);
      needsRender = true;
    } else if (explodeDelta > 0) {
      state.explode = state.targetExplode;
      needsRender = true;
    }

    if (state.camLerp) {
      const k = Math.min(1, dt * 6.8);
      camera.position.lerp(state.camGoalPos, k);
      controls.target.lerp(state.camGoalTarget, k);
      needsRender = true;
      if (
        camera.position.distanceTo(state.camGoalPos) < 0.04 &&
        controls.target.distanceTo(state.camGoalTarget) < 0.04
      ) {
        camera.position.copy(state.camGoalPos);
        controls.target.copy(state.camGoalTarget);
        state.camLerp = false;
      }
    } else if (state.autoSpin) {
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.22);
      camera.position.copy(controls.target).add(offset);
      needsRender = true;
    }

    // On real GPUs always animate live heartbeat & blood flow; on software GL pause continuous heartbeat when Orbit is paused so screenshots are crisp & never time out!
    const animatePhysiology = !isSoftwareGL || state.autoSpin || state.camLerp || explodeDelta > 0.001;
    if (animatePhysiology) {
      rig.update(dt, state.bpm, state.flow, state.explode);
      ecgPhase.textContent = rig.currentPhaseLabel;
      ecgDot.classList.toggle('beat', rig.isPeakBeat);
    }

    const shouldRender = !isSoftwareGL || needsRender;
    if (shouldRender) {
      rig.setExplode(state.explode);
      if (!animatePhysiology) {
        // Ensure blood flow particles & valve cusps sit cleanly in initial systolic pose
        rig.update(0, state.bpm, state.flow, state.explode);
      }
      controls.update();
      const t0 = performance.now();
      renderer.render(scene, camera);
      lastRenderMs = performance.now() - t0;
      needsRender = false;
    }

    if (isSoftwareGL) {
      const delay = shouldRender ? Math.max(150, Math.min(350, Math.round(lastRenderMs * 1.4))) : 120;
      window.setTimeout(() => requestAnimationFrame(animate), delay);
    } else {
      requestAnimationFrame(animate);
    }
  }
  requestAnimationFrame(animate);
}

init();
