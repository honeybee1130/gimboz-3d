/* Gimboz 3D Sanctuary Vault + Wireframe Scan Reveal + In-Browser VRM Export */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const BASE = "https://storage.googleapis.com/gimboz-public/AjhoiwlksdnERUB";
const CONTRACT = "0x81C9ce55E8214Fd0f5181FD3D38f52fD8c33Ec38";
const MIN = 1;
const MAX = 4443;
const LS_KEY = "gimboz-3d-recent";

const $ = (id) => document.getElementById(id);
const form = $("form");
const input = $("tokenId");
const statusEl = $("status");
const resultEl = $("result");
const pbarFill = $("pbarFill");
const stageCanvas = $("stageCanvas");

let current = null; // { id, json, urls }
let abort = null;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const urlsFor = (id) => ({
  json: `${BASE}/token/${id}.json`,
  glb: `${BASE}/3d/glb/${id}.glb`,
  mml: `${BASE}/3d/mml/${id}.mml`,
  pfp: `${BASE}/3d/pfp/${id}.png`,
});
const mmlTag = (glb) => `<m-character src="${glb}"></m-character>`;
const fmtMB = (b) => (b / 1048576).toFixed(1) + " MB";
const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function setStatus(msg, err = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle("err", !!err);
}

let toastT;
function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) {
    t = document.createElement("div");
    t.className = "toast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("on"), 1700);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(label + " copied");
  } catch {
    window.prompt("Copy this:", text);
  }
}

// ---------- Recent IDs ----------
function getRecent() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  } catch {
    return [];
  }
}
function pushRecent(id) {
  try {
    const r = [id, ...getRecent().filter((x) => x !== id)].slice(0, 7);
    localStorage.setItem(LS_KEY, JSON.stringify(r));
    renderRecent();
  } catch {
    /* ignore */
  }
}
function renderRecent() {
  const r = getRecent();
  const box = $("recent");
  box.innerHTML = "";
  box.hidden = r.length < 2; // never show a lone orphan chip for the initial token
  if (r.length < 2) return;
  r.forEach((id) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "#" + id;
    b.addEventListener("click", () => {
      input.value = id;
      pull(id);
    });
    box.appendChild(b);
  });
}

// ---------- Three.js Cathedral Pedestal Stage ----------
const renderer = new THREE.WebGLRenderer({
  canvas: stageCanvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050806);
scene.fog = new THREE.FogExp2(0x050806, 0.085);

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.48;

const camera = new THREE.PerspectiveCamera(35, 1, 0.08, 40);
camera.position.set(0.38, 0.64, 2.08);

const controls = new OrbitControls(camera, stageCanvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.minDistance = 1.05;
controls.maxDistance = 4.2;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI * 0.525; // never clip under stone plinth
controls.target.set(0, 0.44, 0);
controls.autoRotate = false;

let showcaseSwayEnabled = !reducedMotion;
let userInteracting = false;
let swayPhase = 0;
controls.addEventListener("start", () => {
  userInteracting = true;
  showcaseSwayEnabled = false;
  $("rotateToggle").classList.remove("is-active");
});
controls.addEventListener("end", () => {
  userInteracting = false;
});

// Sanctuary vs Studio Lighting Modes (rembrandt sculptural modeling + zero stray floor blobs)
let lightingMode = "sanctuary"; // 'sanctuary' | 'studio'
const hemi = new THREE.HemisphereLight(0xcfe2c6, 0x0b110b, 0.42);
scene.add(hemi);

const keyLight = new THREE.SpotLight(0xffe9c8, 22, 16, Math.PI * 0.34, 0.58, 1.35);
keyLight.position.set(-2.35, 3.15, 1.95);
keyLight.target.position.set(0, 0.42, 0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);
scene.add(keyLight.target);

const rimLight = new THREE.DirectionalLight(0x8dff00, 1.15);
rimLight.position.set(2.4, 2.0, -2.5);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xb2cef0, 0.35);
fillLight.position.set(2.4, 1.1, 2.1);
scene.add(fillLight);

const brazierLightL = new THREE.PointLight(0x8dff00, 1.35, 3.4, 1.8);
brazierLightL.position.set(-2.1, 0.52, -2.35);
scene.add(brazierLightL);

const brazierLightR = new THREE.PointLight(0x8dff00, 1.35, 3.4, 1.8);
brazierLightR.position.set(2.1, 0.52, -2.35);
scene.add(brazierLightR);

const archBacklight = new THREE.PointLight(0x6ad618, 4.4, 9.0, 1.5);
archBacklight.position.set(0, 1.4, -3.5);
scene.add(archBacklight);

// Soft Ambient Occlusion contact shadow disc directly beneath Gimbo feet & cloak hem
function makeContactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(0,0,0,0.72)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.34)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const contactShadowMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.95, 0.85),
  new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  })
);
contactShadowMesh.rotation.x = -Math.PI / 2;
contactShadowMesh.position.set(0, 0.0025, 0);
contactShadowMesh.visible = false;
scene.add(contactShadowMesh);

// Sanctuary-only props hidden cleanly when switching to Studio Neutral mode
const sanctuaryOnlyNodes = [];
let motePoints = null;

function applyLightingMode() {
  const isSanctuary = lightingMode === "sanctuary";
  sanctuaryOnlyNodes.forEach((n) => {
    n.visible = isSanctuary;
  });
  if (motePoints) motePoints.visible = isSanctuary;

  if (isSanctuary) {
    scene.background.setHex(0x050806);
    scene.fog.color.setHex(0x050806);
    scene.fog.density = 0.085;
    scene.environmentIntensity = 0.48;
    hemi.intensity = 0.42;
    keyLight.color.setHex(0xffe9c8);
    keyLight.intensity = 22;
    rimLight.color.setHex(0x8dff00);
    rimLight.intensity = 1.15;
    fillLight.intensity = 0.35;
    brazierLightL.intensity = 1.35;
    brazierLightR.intensity = 1.35;
    archBacklight.intensity = 4.4;
    $("stageLabel").textContent = "SANCTUARY PLINTH";
    $("lightToggle").textContent = "SANCTUARY";
    $("lightToggle").classList.add("is-active");
    $("lightToggle").classList.remove("is-alt");
  } else {
    scene.background.setHex(0x1a1e1d);
    scene.fog.color.setHex(0x1a1e1d);
    scene.fog.density = 0.09;
    scene.environmentIntensity = 0.82;
    hemi.intensity = 0.85;
    keyLight.color.setHex(0xfffaf2);
    keyLight.intensity = 20;
    rimLight.color.setHex(0xdbe8f8);
    rimLight.intensity = 0.72;
    fillLight.intensity = 0.75;
    brazierLightL.intensity = 0;
    brazierLightR.intensity = 0;
    archBacklight.intensity = 0;
    $("stageLabel").textContent = "STUDIO NEUTRAL";
    $("lightToggle").textContent = "STUDIO";
    $("lightToggle").classList.remove("is-active");
    $("lightToggle").classList.add("is-alt");
  }
}

function makeBokehTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.6)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Floating dust motes in sanctuary
const MOTE_N = 64;
const motePos = new Float32Array(MOTE_N * 3);
const motePhase = new Float32Array(MOTE_N);
for (let i = 0; i < MOTE_N; i++) {
  motePos[i * 3 + 0] = (Math.random() - 0.5) * 4.8;
  motePos[i * 3 + 1] = -0.3 + Math.random() * 2.6;
  motePos[i * 3 + 2] = -2.2 + Math.random() * 3.8;
  motePhase[i] = Math.random() * Math.PI * 2;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
const bokehTex = makeBokehTexture();
const moteMat = new THREE.PointsMaterial({
  color: 0xd9c282,
  map: bokehTex,
  size: 0.055,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
motePoints = new THREE.Points(moteGeo, moteMat);
scene.add(motePoints);

// Soft volumetric emerald fire sprites hovering inside the flanking brass braziers (hidden in Studio mode)
const flameSprites = [-2.1, 2.1].map((bx) => {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: bokehTex,
      color: 0x8dff00,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  sp.position.set(bx, 0.36, -2.35);
  sp.scale.set(0.36, 0.44, 1);
  scene.add(sp);
  sanctuaryOnlyNodes.push(sp);
  return sp;
});

// Load Blender Cathedral Plinth + Shared Idle Animation Clip
const gltfLoader = new GLTFLoader();
let plinthReady = false;
let sharedIdleClip = null;

gltfLoader.load(
  "assets/cathedral_plinth.glb",
  (gltf) => {
    const plinth = gltf.scene;
    plinth.traverse((o) => {
      if (
        /^(ShrineArch|AltarBrazier|BrazierBowl|BrazierEmber|PedestalLimeRing)/.test(o.name)
      ) {
        sanctuaryOnlyNodes.push(o);
      }
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material && o.material.isMeshStandardMaterial) {
          o.material.envMapIntensity = 0.72;
        }
      }
    });
    scene.add(plinth);
    plinthReady = true;
    applyLightingMode();
  },
  undefined,
  (e) => console.error("Plinth load failed:", e)
);

const idleClipPromise = new Promise((resolve) => {
  gltfLoader.load(
    "assets/gimbo-idle.glb",
    (gltf) => {
      sharedIdleClip = gltf.animations && gltf.animations[0] ? gltf.animations[0] : null;
      resolve(sharedIdleClip);
    },
    undefined,
    () => resolve(null)
  );
});

// ---------- World-Space Wireframe Scan Reveal System ----------
// Exact architecture per build-wireframe-scan-reveal:
// Expanding world-space shell from low-left corner with two low-freq wobble terms,
// skeleton-bound leading wireframe cage ahead of solidizing surface, clean cage disposal after sweep.
const scanUniforms = {
  uScanActive: { value: 0.0 },
  uScanOrigin: { value: new THREE.Vector3(-0.6, -0.05, 0.35) },
  uScanRadius: { value: 10.0 },
  uScanTime: { value: 0.0 },
  uLeadWidth: { value: 0.48 },
  uEdgeWidth: { value: 0.068 },
};

const scanState = {
  running: false,
  elapsed: 0,
  duration: 3.2,
  maxRadius: 1.8,
  progress: 1.0,
  cageGroup: null,
};

function patchSolidForScan(material) {
  material.customProgramCacheKey = () => "gimbo-scan-solid-v1";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uScanActive = scanUniforms.uScanActive;
    shader.uniforms.uScanOrigin = scanUniforms.uScanOrigin;
    shader.uniforms.uScanRadius = scanUniforms.uScanRadius;
    shader.uniforms.uScanTime = scanUniforms.uScanTime;
    shader.uniforms.uEdgeWidth = scanUniforms.uEdgeWidth;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vScanWorldPos;"
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvScanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uScanActive;
        uniform vec3 uScanOrigin;
        uniform float uScanRadius;
        uniform float uScanTime;
        uniform float uEdgeWidth;
        varying vec3 vScanWorldPos;`
      )
      .replace(
        "#include <dithering_fragment>",
        `if (uScanActive > 0.5) {
          float wobble = sin(vScanWorldPos.y * 9.5 + uScanTime * 2.4) * 0.024
                       + cos(vScanWorldPos.x * 8.2 - vScanWorldPos.z * 7.6) * 0.018;
          float d = distance(vScanWorldPos, uScanOrigin) + wobble;
          if (d > uScanRadius) discard;
          float seam = smoothstep(uScanRadius - uEdgeWidth, uScanRadius, d);
          vec3 seamCol = mix(vec3(0.45, 0.92, 0.05), vec3(0.88, 0.74, 0.34), seam * 0.5);
          gl_FragColor.rgb += seamCol * seam * 0.48;
        }
        #include <dithering_fragment>`
      );
  };
  material.needsUpdate = true;
}

function makeWireCageMaterial() {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x8dff00,
    wireframe: true,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  mat.customProgramCacheKey = () => "gimbo-scan-wire-v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uScanActive = scanUniforms.uScanActive;
    shader.uniforms.uScanOrigin = scanUniforms.uScanOrigin;
    shader.uniforms.uScanRadius = scanUniforms.uScanRadius;
    shader.uniforms.uScanTime = scanUniforms.uScanTime;
    shader.uniforms.uLeadWidth = scanUniforms.uLeadWidth;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vScanWorldPos;"
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvScanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uScanActive;
        uniform vec3 uScanOrigin;
        uniform float uScanRadius;
        uniform float uScanTime;
        uniform float uLeadWidth;
        varying vec3 vScanWorldPos;`
      )
      .replace(
        "#include <dithering_fragment>",
        `if (uScanActive < 0.5) discard;
        float wobble = sin(vScanWorldPos.y * 9.5 + uScanTime * 2.4) * 0.024
                     + cos(vScanWorldPos.x * 8.2 - vScanWorldPos.z * 7.6) * 0.018;
        float d = distance(vScanWorldPos, uScanOrigin) + wobble;
        if (d < uScanRadius - 0.025 || d > uScanRadius + uLeadWidth) discard;
        float ahead = (d - uScanRadius) / max(0.001, uLeadWidth);
        float fade = (1.0 - smoothstep(0.15, 1.0, ahead)) * smoothstep(-0.025, 0.02, d - uScanRadius);
        vec3 wireCol = mix(vec3(0.95, 0.86, 0.48), vec3(0.55, 1.0, 0.0), clamp(ahead * 1.4, 0.0, 1.0));
        gl_FragColor = vec4(wireCol, fade * 0.88);
        #include <dithering_fragment>`
      );
  };
  return mat;
}

function disposeScanCage() {
  if (!scanState.cageGroup) return;
  scanState.cageGroup.traverse((o) => {
    if (o.isMesh && o.material) {
      o.material.dispose();
    }
  });
  if (scanState.cageGroup.parent) {
    scanState.cageGroup.parent.remove(scanState.cageGroup);
  }
  scanState.cageGroup = null;
}

// ---------- Current Gimbo Model Rig ----------
let gimboRoot = null;
let gimboMixer = null;
let idleAction = null;
let poseMode = "idle"; // 'idle' | 'tpose'
let activeLoadToken = 0;

function clearCurrentGimbo() {
  disposeScanCage();
  if (gimboMixer) {
    gimboMixer.stopAllAction();
    gimboMixer = null;
    idleAction = null;
  }
  if (gimboRoot) {
    scene.remove(gimboRoot);
    gimboRoot.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map) m.map.dispose();
          if (m.normalMap) m.normalMap.dispose();
          if (m.roughnessMap) m.roughnessMap.dispose();
          if (m.metalnessMap) m.metalnessMap.dispose();
          m.dispose();
        });
      }
    });
    gimboRoot = null;
  }
}

function startWireframeScan(freezeFraction = null) {
  if (!gimboRoot) return;
  disposeScanCage();

  // Compute exact world bounding box so scan always starts low-left and sweeps fully past top-right
  const box = new THREE.Box3().setFromObject(gimboRoot);
  const size = box.getSize(new THREE.Vector3());
  const origin = new THREE.Vector3(
    box.min.x - 0.14,
    box.min.y - 0.06,
    box.max.z + 0.12
  );
  const farCorner = new THREE.Vector3(
    box.max.x + 0.14,
    box.max.y + 0.14,
    box.min.z - 0.14
  );
  scanUniforms.uScanOrigin.value.copy(origin);
  scanState.maxRadius = origin.distanceTo(farCorner) + 0.18;

  // Build skeleton-bound wireframe cage so it tracks the idle animation cleanly!
  const cageGroup = new THREE.Group();
  cageGroup.name = "WireframeScanCage";
  const wireMat = makeWireCageMaterial();

  gimboRoot.updateMatrixWorld(true);
  gimboRoot.traverse((o) => {
    if (!o.isMesh) return;
    let wireMesh;
    if (o.isSkinnedMesh && o.skeleton) {
      wireMesh = new THREE.SkinnedMesh(o.geometry, wireMat);
      wireMesh.bind(o.skeleton, o.bindMatrix);
      wireMesh.frustumCulled = false;
    } else {
      wireMesh = new THREE.Mesh(o.geometry, wireMat);
    }
    wireMesh.matrixAutoUpdate = false;
    wireMesh.matrix.copy(o.matrixWorld);
    wireMesh.scale.multiplyScalar(1.003);
    cageGroup.add(wireMesh);
  });

  scene.add(cageGroup);
  scanState.cageGroup = cageGroup;
  scanUniforms.uScanActive.value = 1.0;

  if (freezeFraction !== null) {
    scanState.running = false;
    scanState.progress = freezeFraction;
    scanUniforms.uScanRadius.value = freezeFraction * scanState.maxRadius;
  } else {
    scanState.running = true;
    scanState.elapsed = 0;
    scanState.progress = 0;
    scanUniforms.uScanRadius.value = 0.0;
  }
}

function applyPoseMode() {
  const btn = $("poseToggle");
  if (poseMode === "idle") {
    btn.textContent = "IDLE";
    btn.classList.add("is-active");
    btn.classList.remove("is-alt");
    if (idleAction) {
      idleAction.enabled = true;
      idleAction.play();
    }
  } else {
    btn.textContent = "T-POSE";
    btn.classList.remove("is-active");
    btn.classList.add("is-alt");
    if (gimboMixer && gimboRoot) {
      gimboMixer.stopAllAction();
      gimboRoot.traverse((o) => {
        if (o.isSkinnedMesh && o.skeleton) {
          o.skeleton.pose();
        }
      });
    }
  }
}

function resetCameraFrame(instant = false) {
  const aspect = stageCanvas.clientWidth / Math.max(1, stageCanvas.clientHeight);
  const dist = aspect < 0.9 ? 2.32 : 2.08;
  camera.position.set(0.36, 0.64, dist);
  controls.target.set(0, 0.44, 0);
  swayPhase = 0;
  if (instant) controls.update();
}

async function loadGimboGLB(url) {
  const myToken = ++activeLoadToken;
  pbarFill.style.width = "10%";
  $("glbSize").textContent = "LOADING GLB...";

  try {
    const gltf = await new Promise((resolve, reject) => {
      gltfLoader.load(
        url,
        resolve,
        (xhr) => {
          if (myToken !== activeLoadToken) return;
          if (xhr.lengthComputable) {
            const pct = Math.min(96, Math.round((xhr.loaded / xhr.total) * 100));
            pbarFill.style.width = pct + "%";
            $("glbSize").textContent = `GLB ${pct}%`;
          }
        },
        reject
      );
    });
    if (myToken !== activeLoadToken) return;

    clearCurrentGimbo();
    gimboRoot = gltf.scene;

    // Prepare materials for real shadows + world-space wireframe scan reveal
    let boneCount = 0;
    gimboRoot.traverse((o) => {
      if (o.isBone) boneCount++;
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = 0.9;
          }
          patchSolidForScan(m);
        });
      }
    });

    // Ground feet cleanly onto y = 0.000 of the Blender cathedral plinth
    gimboRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gimboRoot);
    const center = box.getCenter(new THREE.Vector3());
    gimboRoot.position.x -= center.x;
    gimboRoot.position.z -= center.z;
    gimboRoot.position.y -= box.min.y;

    scene.add(gimboRoot);
    contactShadowMesh.visible = true;
    // Always snap cleanly to the heroic front 3/4 view whenever a Gimbo enters the plinth
    resetCameraFrame(true);

    // Bind breathing idle animation cleanly damped to prevent cape-arm clipping
    await idleClipPromise;
    if (myToken !== activeLoadToken) return;

    if (sharedIdleClip) {
      gimboMixer = new THREE.AnimationMixer(gimboRoot);
      idleAction = gimboMixer.clipAction(sharedIdleClip);
      idleAction.setLoop(THREE.LoopRepeat, Infinity);
      idleAction.setEffectiveWeight(0.52);
      if (poseMode === "idle") {
        idleAction.play();
        gimboMixer.update(0.016);
      }
    }

    pbarFill.style.width = "100%";
    setTimeout(() => {
      if (myToken === activeLoadToken) pbarFill.style.width = "0";
    }, 350);

    // Kick off world-space wireframe scan reveal (or composed 62% still on reduced-motion)
    startWireframeScan(reducedMotion ? 0.62 : null);

    if (boneCount > 0 && !$("glbSize").textContent.includes("MB")) {
      $("glbSize").textContent = `${boneCount} BONES RIGGED`;
    }
  } catch (err) {
    if (myToken !== activeLoadToken) return;
    pbarFill.style.width = "0";
    $("glbSize").textContent = "PREVIEW ERROR";
    setStatus("3D preview failed to load. Direct downloads still work.", true);
    console.error(err);
  }
}

// ---------- Main Pull Workflow (100% Backward Compatible) ----------
async function pull(id) {
  id = parseInt(id, 10);
  if (!Number.isInteger(id) || id < MIN || id > MAX) {
    setStatus(`Token IDs run ${MIN} to ${MAX}.`, true);
    return;
  }
  if (abort) abort.abort();
  abort = new AbortController();
  const urls = urlsFor(id);
  $("pullBtn").disabled = true;
  setStatus(`Pulling tokenURI(${id})...`);

  try {
    const res = await fetch(urls.json, { signal: abort.signal });
    if (res.status === 404) throw new Error(`No metadata for #${id}.`);
    if (!res.ok) throw new Error(`Metadata fetch failed (${res.status}).`);
    const text = (await res.text()).replace(/^\uFEFF/, ""); // bucket files carry UTF-8 BOM
    const json = JSON.parse(text);
    current = {
      id,
      json,
      urls: {
        ...urls,
        glb: json.glb || urls.glb,
        mml: json.mml || urls.mml,
        pfp: json.image || urls.pfp,
      },
    };
    renderInspector(current);
    history.replaceState(null, "", `?id=${id}`);
    pushRecent(id);
    setStatus(`Gimboz #${id} loaded on plinth`);

    // Load live 3D GLB onto sanctuary plinth
    loadGimboGLB(current.urls.glb);

    // Fetch size non-blocking
    fetch(current.urls.glb, { method: "HEAD", signal: abort.signal })
      .then((h) => {
        const n = +h.headers.get("content-length");
        if (n) {
          $("glbSize").textContent = "GLB " + fmtMB(n);
          $("dlGlbNote").textContent = fmtMB(n);
        }
      })
      .catch(() => {});
  } catch (e) {
    if (e.name === "AbortError") return;
    setStatus(e.message || "Could not load token.", true);
  } finally {
    $("pullBtn").disabled = false;
  }
}

function renderInspector({ id, json, urls }) {
  resultEl.hidden = false;
  $("name").textContent = json.name || `GIMBOZ #${id}`;
  $("pfp").src = urls.pfp;
  $("pfp").alt = json.name || "";
  const tr = $("traits");
  tr.innerHTML = "";
  (json.attributes || []).forEach((a) => {
    const el = document.createElement("span");
    el.className = "trait";
    el.innerHTML = `<b>${esc(a.trait_type)}</b><span>${esc(String(a.value))}</span>`;
    tr.appendChild(el);
  });
  $("dlGlbNote").textContent = "";
  $("dlVrmNote").textContent = "";
  $("dlPfp").href = urls.pfp;
  $("dlPfp").download = `gimboz_${id}.png`;
  $("dlJson").href = urls.json;
  $("dlJson").download = `gimboz_${id}.json`;
  $("lnkOpensea").href = `https://opensea.io/assets/ape_chain/${CONTRACT}/${id}`;
  $("lnkApescan").href = `https://apescan.io/nft/${CONTRACT.toLowerCase()}/${id}`;
  $("lnkShare").href = `?id=${id}`;
  $("cUri").textContent = urls.json;
  $("cGlb").textContent = urls.glb;
  $("cMml").textContent = mmlTag(urls.glb);
  $("rawJson").textContent = JSON.stringify(json, null, 2);
}

// ---------- Streaming GLB & In-Browser VRM Conversion ----------
async function downloadGlb() {
  if (!current) return;
  const btn = $("dlGlb");
  const note = $("dlGlbNote");
  btn.disabled = true;
  try {
    const res = await fetch(current.urls.glb);
    if (!res.ok) throw new Error("GLB fetch failed " + res.status);
    const total = +res.headers.get("content-length") || 0;
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      note.textContent = total ? `${Math.round((got / total) * 100)}%` : fmtMB(got);
    }
    const blob = new Blob(chunks, { type: "model/gltf-binary" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gimboz_${current.id}.glb`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    note.textContent = total ? fmtMB(total) : "";
    toast(`gimboz_${current.id}.glb saved`);
  } catch {
    note.textContent = "";
    toast("Download failed, opening direct link");
    window.open(current.urls.glb, "_blank", "noopener");
  } finally {
    btn.disabled = false;
  }
}

async function downloadVrm() {
  if (!current) return;
  const btn = $("dlVrm");
  const note = $("dlVrmNote");
  btn.disabled = true;
  try {
    const res = await fetch(current.urls.glb);
    if (!res.ok) throw new Error("GLB fetch failed " + res.status);
    const total = +res.headers.get("content-length") || 0;
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      note.textContent = total ? `${Math.round((got / total) * 100)}%` : fmtMB(got);
    }
    note.textContent = "converting...";
    const buf = await new Blob(chunks).arrayBuffer();
    const { buffer, report } = window.GimbozVRM.convert(buf, {
      title: current.json.name || `Gimboz #${current.id}`,
    });
    const blob = new Blob([buffer], { type: "model/gltf-binary" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gimboz_${current.id}.vrm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    note.textContent =
      `${report.mapped.length} bones` +
      (report.expressions.length ? ` / ${report.expressions.length} expr` : "");
    toast(`gimboz_${current.id}.vrm saved`);
  } catch (e) {
    note.textContent = "";
    setStatus("VRM conversion failed: " + (e.message || e), true);
  } finally {
    btn.disabled = false;
  }
}

// ---------- Wiring ----------
form.addEventListener("submit", (e) => {
  e.preventDefault();
  pull(input.value);
});

$("randomBtn").addEventListener("click", () => {
  const id = MIN + Math.floor(Math.random() * (MAX - MIN + 1));
  input.value = id;
  pull(id);
});

$("dlGlb").addEventListener("click", downloadGlb);
$("dlVrm").addEventListener("click", downloadVrm);
$("copyMml").addEventListener("click", () => current && copyText(mmlTag(current.urls.glb), "MML tag"));
$("copyUrl").addEventListener("click", () => current && copyText(current.urls.glb, "GLB URL"));
$("lnkShare").addEventListener("click", (e) => {
  e.preventDefault();
  if (current) copyText(`${location.origin}${location.pathname}?id=${current.id}`, "Share link");
});

$("poseToggle").addEventListener("click", () => {
  poseMode = poseMode === "idle" ? "tpose" : "idle";
  applyPoseMode();
});

$("rescanBtn").addEventListener("click", () => {
  startWireframeScan(null);
});

$("lightToggle").addEventListener("click", () => {
  lightingMode = lightingMode === "sanctuary" ? "studio" : "sanctuary";
  applyLightingMode();
});

$("rotateToggle").addEventListener("click", () => {
  showcaseSwayEnabled = !showcaseSwayEnabled;
  $("rotateToggle").classList.toggle("is-active", showcaseSwayEnabled);
});

$("resetCam").addEventListener("click", () => resetCameraFrame(false));

// ---------- Resize & Animation Loop ----------
function resizeStage() {
  const w = stageCanvas.parentElement.clientWidth || window.innerWidth;
  const h = stageCanvas.parentElement.clientHeight || 500;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}

window.addEventListener("resize", resizeStage);
if (window.ResizeObserver) {
  new ResizeObserver(resizeStage).observe(stageCanvas.parentElement);
}
resizeStage();
resetCameraFrame(true);
applyLightingMode();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (gimboMixer && poseMode === "idle") {
    gimboMixer.update(dt);
  }

  // Advance world-space wireframe scan reveal
  scanUniforms.uScanTime.value = t;
  if (scanState.running) {
    scanState.elapsed += dt;
    const rawT = Math.min(scanState.elapsed / scanState.duration, 1.0);
    // Smooth ease-in-out curve for architectural reveal
    const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
    scanState.progress = eased;
    scanUniforms.uScanRadius.value = eased * (scanState.maxRadius + scanUniforms.uLeadWidth.value);

    if (rawT >= 1.0) {
      scanState.running = false;
      scanUniforms.uScanActive.value = 0.0;
      disposeScanCage();
    }
  }

  // Gentle brazier flame flicker in sanctuary mode
  if (lightingMode === "sanctuary") {
    const fl = Math.sin(t * 4.8) * 0.16 + Math.cos(t * 7.9) * 0.09;
    brazierLightL.intensity = 1.35 + fl;
    brazierLightR.intensity = 1.35 - fl * 0.85;
  }

  // Dust mote drift
  if (!reducedMotion) {
    const pa = moteGeo.attributes.position;
    for (let i = 0; i < MOTE_N; i++) {
      let y = pa.getY(i) + dt * 0.06;
      if (y > 2.3) y = -0.3;
      pa.setY(i, y);
      pa.setX(i, pa.getX(i) + Math.sin(t * 0.6 + motePhase[i]) * dt * 0.015);
    }
    pa.needsUpdate = true;
  }

  // Gentle front-facing showcase sway after scan completes (never spins awkwardly behind the hood)
  if (showcaseSwayEnabled && !userInteracting && !scanState.running && gimboRoot) {
    swayPhase += dt * 0.48;
    const aspect = stageCanvas.clientWidth / Math.max(1, stageCanvas.clientHeight);
    const radius = aspect < 0.9 ? 2.32 : 2.08;
    const angle = 0.18 + Math.sin(swayPhase) * 0.42; // smooth +-24 deg front 3/4 sweep
    camera.position.x = Math.sin(angle) * radius;
    camera.position.z = Math.cos(angle) * radius;
    camera.position.y = 0.64 + Math.cos(swayPhase * 0.5) * 0.04;
  }

  controls.update();
  renderer.render(scene, camera);
}
animate();

// Test & verification hook
window.__GIMBOZ_VAULT__ = {
  getState: () => ({
    plinthReady,
    gimboLoaded: !!gimboRoot,
    currentId: current ? current.id : null,
    poseMode,
    lightingMode,
    scanRunning: scanState.running,
    scanProgress: scanState.progress,
    cageActive: !!scanState.cageGroup,
  }),
  freezeScanAt: (frac) => startWireframeScan(frac),
};

// ---------- Boot (auto-load ?id= or #1 so stage is IMMEDIATELY alive!) ----------
renderRecent();
const q = new URLSearchParams(location.search).get("id");
const initialId = q && /^\d+$/.test(q) ? parseInt(q, 10) : 1;
input.value = initialId;
pull(initialId);
