const canvas = document.getElementById("c");
const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
if (!gl) {
  document.body.innerHTML = "WebGL not supported";
  throw new Error("WebGL not supported");
}

const vertexSrc = `
  attribute vec2 aPos;
  void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const fragmentSrc = `
  precision highp float;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec2 uSeed;
  uniform float uZoom;
  uniform float uDetailStrength;
  uniform float uJourneySpeed;
  uniform float uBaseScale;
  uniform float uRidgeMix;
  uniform float uRidgeContrast;
  uniform float uWarpAmount;
  uniform float uVortexFuzz;
  uniform float uInnerStrength;
  uniform float uInnerSize;
  uniform vec2 uVortexCenterA;
  uniform float uVortexStrengthA;
  uniform float uVortexSizeA;
  uniform float uVortexAngleA;
  uniform float uDriftScale;
  uniform float uEscapeStrength;

  mat2 rot(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat2(c, -s, s, c);
  }

  float hash(vec2 p) {
    vec2 q = p + uSeed;
    return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float n00 = hash(i + vec2(0.0, 0.0));
    float n10 = hash(i + vec2(1.0, 0.0));
    float n01 = hash(i + vec2(0.0, 1.0));
    float n11 = hash(i + vec2(1.0, 1.0));
    float nx0 = mix(n00, n10, u.x);
    float nx1 = mix(n01, n11, u.x);
    return mix(nx0, nx1, u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p *= 2.0;
      a *= 0.5;
    }
    return v;
  }

  vec2 curl(vec2 p) {
    float e = 0.002;
    float n1 = noise(p + vec2(0.0, e));
    float n2 = noise(p - vec2(0.0, e));
    float n3 = noise(p + vec2(e, 0.0));
    float n4 = noise(p - vec2(e, 0.0));
    float dx = (n3 - n4) / (2.0 * e);
    float dy = (n1 - n2) / (2.0 * e);
    return vec2(dy, -dx);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * aspect / max(uZoom, 0.0001);
    float t = uTime * 0.12;

    float t1 = t * 0.9 + uSeed.x * 0.002;
    float t2 = t * 1.3 + uSeed.y * 0.003;
    float basePhase = t * 0.35;

    vec2 travel = vec2(-1.0, 0.0) * t * uJourneySpeed;
    vec2 pTravel = p + travel;
    vec2 drift1 = vec2(0.08, 0.03) * t1 * uDriftScale;
    vec2 drift2 = vec2(-0.05, 0.07) * t2 * uDriftScale;
    vec2 driftBase = vec2(0.04, -0.06) * t * uDriftScale;
    vec2 c1 = curl(pTravel * 1.2 + vec2(t1 * 0.2, -t1 * 0.15) + drift1);
    vec2 c2 = curl(pTravel * 2.3 + vec2(-t2 * 0.1, t2 * 0.25) + 3.7 + drift2);

    vec2 dA = p - uVortexCenterA;
    float r2A = dot(dA, dA) + 0.04 * uVortexSizeA;
    vec2 baseA = vec2(-dA.y, dA.x);
    float fuzz = mix(1.0, 0.7 + 0.6 * noise(p * 3.0 + vec2(t * 0.4)), uVortexFuzz);
    vec2 vortexOuter = rot(uVortexAngleA) * baseA * (uVortexStrengthA * uVortexSizeA / r2A) * fuzz;
    float innerAngle = uVortexAngleA * 1.7 + sin(t * 0.6) * 0.4;
    float r2Inner = dot(dA, dA) + 0.02 * uInnerSize;
    vec2 vortexInner = rot(innerAngle) * baseA * (uInnerStrength * uInnerSize / r2Inner) * fuzz;
    vec2 vortex = vortexOuter + vortexInner;
    vec2 awayA = dA / (sqrt(r2A) + 0.001);
    vec2 escapeFlow = awayA / (1.0 + r2A * 4.0) * uEscapeStrength * t;

    vec2 warp = (c1 * 0.55 + c2 * 0.3) * uWarpAmount;
    vec2 pWarp = pTravel + vortex * 0.25 + warp + vec2(t, -t) * 0.06 + driftBase + escapeFlow;

    vec2 pBase = rot(basePhase) * pTravel;
    vec2 pStructure = pBase + vec2(sin(basePhase) * 0.3, cos(basePhase) * 0.25) + escapeFlow * 0.6;
    vec2 c0 = curl(pStructure * 0.8 + vec2(basePhase * 0.4, -basePhase * 0.3) + driftBase * 0.6);
    vec2 baseWarp = pStructure + c0 * 0.25 + vortex * 0.08;

    float base = fbm(baseWarp * (1.6 * uBaseScale));
    float ridged = 1.0 - abs(2.0 * base - 1.0);
    float detail = fbm(pWarp * 4.2 + uSeed * 0.4);
    float density = mix(base, ridged, uRidgeMix) + detail * uDetailStrength;
    float lowEdge = 0.35 - (uRidgeContrast - 0.5) * 0.2;
    float highEdge = 0.95 + (uRidgeContrast - 0.5) * 0.2;
    density = smoothstep(lowEdge, highEdge, density);

    vec3 skyTop = vec3(0.02, 0.08, 0.22);
    vec3 skyBottom = vec3(0.01, 0.02, 0.05);
    vec3 sky = mix(skyBottom, skyTop, uv.y);
    vec3 cloud = vec3(0.95, 0.97, 1.0) * mix(0.7, 1.1, density);
    vec3 col = mix(sky, cloud, density);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(vs, fs) {
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

const vs = compileShader(gl.VERTEX_SHADER, vertexSrc);
const fs = compileShader(gl.FRAGMENT_SHADER, fragmentSrc);
const program = vs && fs ? createProgram(vs, fs) : null;
if (!program) {
  throw new Error("Shader program failed to compile.");
}

const posLoc = gl.getAttribLocation(program, "aPos");
const buffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
gl.bufferData(
  gl.ARRAY_BUFFER,
  new Float32Array([-1, -1, 3, -1, -1, 3]),
  gl.STATIC_DRAW
);

const uResolution = gl.getUniformLocation(program, "uResolution");
const uTime = gl.getUniformLocation(program, "uTime");
const uSeed = gl.getUniformLocation(program, "uSeed");
const uZoom = gl.getUniformLocation(program, "uZoom");
const uDetailStrength = gl.getUniformLocation(program, "uDetailStrength");
const uJourneySpeed = gl.getUniformLocation(program, "uJourneySpeed");
const uBaseScale = gl.getUniformLocation(program, "uBaseScale");
const uRidgeMix = gl.getUniformLocation(program, "uRidgeMix");
const uRidgeContrast = gl.getUniformLocation(program, "uRidgeContrast");
const uWarpAmount = gl.getUniformLocation(program, "uWarpAmount");
const uVortexFuzz = gl.getUniformLocation(program, "uVortexFuzz");
const uInnerStrength = gl.getUniformLocation(program, "uInnerStrength");
const uInnerSize = gl.getUniformLocation(program, "uInnerSize");
const uVortexCenterA = gl.getUniformLocation(program, "uVortexCenterA");
const uVortexStrengthA = gl.getUniformLocation(program, "uVortexStrengthA");
const uVortexSizeA = gl.getUniformLocation(program, "uVortexSizeA");
const uVortexAngleA = gl.getUniformLocation(program, "uVortexAngleA");
const uDriftScale = gl.getUniformLocation(program, "uDriftScale");
const uEscapeStrength = gl.getUniformLocation(program, "uEscapeStrength");

const seed = [Math.random() * 1000, Math.random() * 1000];

function setSize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const scale = w < 900 ? 0.55 : 0.7;
  canvas.width = Math.max(1, Math.floor(w * scale));
  canvas.height = Math.max(1, Math.floor(h * scale));
  gl.viewport(0, 0, canvas.width, canvas.height);
}

setSize();
window.addEventListener("resize", setSize);

let lastTime = performance.now();
let lastFrameMs = lastTime;
const targetFrameMs = 1000 / 30;
let t = 0;
const vortexCenter = { x: 0, y: 0 };
const vortexTarget = { x: 0, y: 0 };
const vortexMoveSpeed = 0.6;
const vortexState = {
  angle: Math.random() * Math.PI * 2,
  direction: Math.random() < 0.5 ? -1 : 1,
  baseSpeed: 0.45 + Math.random() * 0.25,
  speedPhase: Math.random() * Math.PI * 2,
};

function wrapAngle(value) {
  const twoPi = Math.PI * 2;
  let v = value % twoPi;
  if (v < -Math.PI) v += twoPi;
  if (v > Math.PI) v -= twoPi;
  return v;
}

function updateAngle(state, time, dt) {
  const speedWobble = 0.65 + 0.35 * Math.sin(time * 0.35 + state.speedPhase);
  const speed = state.baseSpeed * speedWobble * state.direction;
  state.angle = wrapAngle(state.angle + speed * dt);
}

function bindSlider(id, valueId, formatter, lockId) {
  const input = document.getElementById(id);
  const valueEl = document.getElementById(valueId);
  const lockInput = lockId ? document.getElementById(lockId) : null;
  const update = () => {
    valueEl.textContent = formatter(Number(input.value));
  };
  const updateLock = () => {
    if (lockInput) {
      input.disabled = lockInput.checked;
    }
  };
  input.addEventListener("input", update);
  if (lockInput) {
    lockInput.addEventListener("change", updateLock);
  }
  update();
  updateLock();
  return { input, update, lockInput };
}

const vortexStrengthControl = bindSlider("vortexStrength", "vortexStrengthVal", (v) => v.toFixed(2), "vortexStrengthLock");
const vortexSizeControl = bindSlider("vortexSize", "vortexSizeVal", (v) => v.toFixed(2), "vortexSizeLock");
const vortexFuzzControl = bindSlider("vortexFuzz", "vortexFuzzVal", (v) => v.toFixed(2), "vortexFuzzLock");
const innerStrengthControl = bindSlider("innerStrength", "innerStrengthVal", (v) => v.toFixed(2), "innerStrengthLock");
const innerSizeControl = bindSlider("innerSize", "innerSizeVal", (v) => v.toFixed(2), "innerSizeLock");
const zoomControl = bindSlider("zoom", "zoomVal", (v) => v.toFixed(2), "zoomLock");
const pulseControl = bindSlider("pulseAmount", "pulseAmountVal", (v) => v.toFixed(2), "pulseAmountLock");
const detailControl = bindSlider("detailStrength", "detailStrengthVal", (v) => v.toFixed(2), "detailStrengthLock");
const baseScaleControl = bindSlider("baseScale", "baseScaleVal", (v) => v.toFixed(2), "baseScaleLock");
const ridgeMixControl = bindSlider("ridgeMix", "ridgeMixVal", (v) => v.toFixed(2), "ridgeMixLock");
const ridgeContrastControl = bindSlider("ridgeContrast", "ridgeContrastVal", (v) => v.toFixed(2), "ridgeContrastLock");
const warpControl = bindSlider("warpAmount", "warpAmountVal", (v) => v.toFixed(2), "warpAmountLock");
const driftControl = bindSlider("driftSpeed", "driftSpeedVal", (v) => v.toFixed(2), "driftSpeedLock");
const timeControl = bindSlider("timeScale", "timeScaleVal", (v) => v.toFixed(2), "timeScaleLock");
const journeyControl = bindSlider("journeySpeed", "journeySpeedVal", (v) => v.toFixed(2), "journeySpeedLock");
const escapeControl = bindSlider("escapeStrength", "escapeStrengthVal", (v) => v.toFixed(2), "escapeStrengthLock");

let isDragging = false;

function setVortexTargetFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  const zoom = Number(zoomControl.input.value);
  const aspect = canvas.width / Math.max(1, canvas.height);
  vortexTarget.x = (x - 0.5) * aspect / Math.max(zoom, 0.0001);
  vortexTarget.y = (0.5 - y) / Math.max(zoom, 0.0001);
}

canvas.addEventListener("pointerdown", (event) => {
  isDragging = true;
  canvas.setPointerCapture(event.pointerId);
  event.preventDefault();
  setVortexTargetFromEvent(event);
  if (holdPressTimer) {
    clearTimeout(holdPressTimer);
  }
  const holdHue = randomInRange(0, 360);
  document.body.style.setProperty("--hold-hue", holdHue.toFixed(1));
  document.body.classList.add("hold-dark");
  holdPressStart = performance.now();
  holdPressTimer = setTimeout(() => {
    jumpAllRandom();
    holdPressTimer = null;
    holdPressStart = null;
    document.body.style.removeProperty("--hold-brightness");
    document.body.style.removeProperty("--hold-tint");
    document.body.style.removeProperty("--hold-hue");
    document.body.classList.remove("hold-dark");
  }, 1000);
});

canvas.addEventListener("pointermove", (event) => {
  if (!isDragging) {
    return;
  }
  setVortexTargetFromEvent(event);
});

canvas.addEventListener("pointerup", (event) => {
  isDragging = false;
  canvas.releasePointerCapture(event.pointerId);
  if (holdPressTimer) {
    clearTimeout(holdPressTimer);
    holdPressTimer = null;
  }
  holdPressStart = null;
  document.body.style.removeProperty("--hold-brightness");
  document.body.style.removeProperty("--hold-tint");
  document.body.style.removeProperty("--hold-hue");
  document.body.classList.remove("hold-dark");
});

canvas.addEventListener("pointercancel", () => {
  isDragging = false;
  if (holdPressTimer) {
    clearTimeout(holdPressTimer);
    holdPressTimer = null;
  }
  holdPressStart = null;
  document.body.style.removeProperty("--hold-brightness");
  document.body.style.removeProperty("--hold-tint");
  document.body.style.removeProperty("--hold-hue");
  document.body.classList.remove("hold-dark");
});

window.addEventListener("pointermove", (event) => {
  if (!isDragging) {
    return;
  }
  setVortexTargetFromEvent(event);
});

const uiPanel = document.getElementById("ui");
let uiVisible = false;
uiPanel.style.display = "none";
const introModal = document.getElementById("introModal");
const modalReopen = document.getElementById("modalReopen");
const presetNameEl = document.getElementById("presetName");
const modeSelect = document.getElementById("modeSelect");
let mode = "none";
let randomMode = false;
let glitchMode = false;
let glitchSchedule = {};
let presets = [];
let presetsLoaded = false;

function snapshotControls() {
  return {
    vortexStrength: Number(vortexStrengthControl.input.value),
    vortexSize: Number(vortexSizeControl.input.value),
    vortexFuzz: Number(vortexFuzzControl.input.value),
    innerStrength: Number(innerStrengthControl.input.value),
    innerSize: Number(innerSizeControl.input.value),
    zoom: Number(zoomControl.input.value),
    pulseAmount: Number(pulseControl.input.value),
    detail: Number(detailControl.input.value),
    baseScale: Number(baseScaleControl.input.value),
    ridgeMix: Number(ridgeMixControl.input.value),
    ridgeContrast: Number(ridgeContrastControl.input.value),
    warpAmount: Number(warpControl.input.value),
    driftSpeed: Number(driftControl.input.value),
    timeScale: Number(timeControl.input.value),
    journeySpeed: Number(journeyControl.input.value),
    escapeFlow: Number(escapeControl.input.value),
  };
}

async function captureSettings() {
  const snapshot = snapshotControls();
  const text = JSON.stringify(snapshot, null, 2);
  console.log("Journey controls:", snapshot);
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      console.warn("Clipboard write failed:", err);
    }
  }
}

function randomInRange(min, max) {
  return min + Math.random() * (max - min);
}

function setControlValue(control, value) {
  if (control.lockInput && control.lockInput.checked) {
    return;
  }
  control.input.value = value.toFixed(2);
  control.update();
}

function parsePresets(text) {
  return JSON.parse(text);
}

async function loadPresets() {
  if (presetsLoaded) {
    return;
  }
  presetsLoaded = true;
  try {
    const response = await fetch("./vormhole_presets.js");
    const text = await response.text();
    presets = parsePresets(text);
    console.log("Vormhole presets loaded:", presets);
  } catch (err) {
    console.warn("Failed to load presets:", err);
  }
}

function applyPreset(preset) {
  if (!preset) {
    return;
  }
  const values = preset.values || preset;
  const mappings = [
    ["vortexStrength", vortexStrengthControl],
    ["vortexSize", vortexSizeControl],
    ["vortexFuzz", vortexFuzzControl],
    ["innerStrength", innerStrengthControl],
    ["innerSize", innerSizeControl],
    ["zoom", zoomControl],
    ["pulseAmount", pulseControl],
    ["detail", detailControl],
    ["baseScale", baseScaleControl],
    ["ridgeMix", ridgeMixControl],
    ["ridgeContrast", ridgeContrastControl],
    ["warpAmount", warpControl],
    ["driftSpeed", driftControl],
    ["timeScale", timeControl],
    ["journeySpeed", journeyControl],
    ["escapeFlow", escapeControl],
  ];
  for (const [key, control] of mappings) {
    if (typeof values[key] === "number") {
      setControlValue(control, values[key]);
    }
  }
  if (presetNameEl) {
    presetNameEl.textContent = preset.name || "Preset";
  }
}

function randomizeVortexTarget() {
  const zoom = Number(zoomControl.input.value);
  const aspect = canvas.width / Math.max(1, canvas.height);
  const x = (Math.random() - 0.5) * 2;
  const y = (Math.random() - 0.5) * 2;
  vortexTarget.x = x * aspect / Math.max(zoom, 0.0001);
  vortexTarget.y = y / Math.max(zoom, 0.0001);
  vortexCenter.x = vortexTarget.x;
  vortexCenter.y = vortexTarget.y;
}

function jumpAllRandom() {
  tweenTargets = null;
  randomTargets = {};
  glideState = {};
  jumpToRandomValues();
  randomizeVortexTarget();
}

let tweenTargets = null;
let randomTargets = {};
let glideState = {};

function randomizeControls() {
  tweenTargets = {
    vortexStrength: randomInRange(0, 6),
    vortexSize: randomInRange(0.2, 6),
    vortexFuzz: randomInRange(0, 1),
    innerStrength: randomInRange(0, 2),
    innerSize: randomInRange(0.1, 1.5),
    zoom: randomInRange(0.3, 5),
    pulseAmount: randomInRange(0, 2),
    detail: randomInRange(-0.25, 0.25),
    baseScale: randomInRange(0.4, 2.5),
    ridgeMix: randomInRange(0, 0.5),
    ridgeContrast: randomInRange(0, 1),
    warpAmount: randomInRange(0, 1),
    driftSpeed: randomInRange(0, 6),
    timeScale: randomInRange(0, 1),
    journeySpeed: randomInRange(0, 6),
    escapeFlow: randomInRange(0, 6),
  };
}

function jumpToRandomValues() {
  const keys = Object.keys(controlRanges);
  for (const key of keys) {
    const { control, min, max } = controlRanges[key];
    const value = randomInRange(min, max);
    setControlValue(control, value);
  }
}

const controlRanges = {
  vortexStrength: { control: vortexStrengthControl, min: 0, max: 6 },
  vortexSize: { control: vortexSizeControl, min: 0.2, max: 6 },
  vortexFuzz: { control: vortexFuzzControl, min: 0, max: 1 },
  innerStrength: { control: innerStrengthControl, min: 0, max: 2 },
  innerSize: { control: innerSizeControl, min: 0.1, max: 1.5 },
  zoom: { control: zoomControl, min: 0.3, max: 5 },
  pulseAmount: { control: pulseControl, min: 0, max: 2 },
  detail: { control: detailControl, min: -0.25, max: 0.25 },
  baseScale: { control: baseScaleControl, min: 0.4, max: 2.5 },
  ridgeMix: { control: ridgeMixControl, min: 0, max: 0.5 },
  ridgeContrast: { control: ridgeContrastControl, min: 0, max: 1 },
  warpAmount: { control: warpControl, min: 0, max: 1 },
  driftSpeed: { control: driftControl, min: 0, max: 6 },
  timeScale: { control: timeControl, min: 0, max: 1 },
  journeySpeed: { control: journeyControl, min: 0, max: 6 },
  escapeFlow: { control: escapeControl, min: 0, max: 6 },
};

function ensureRandomTargets() {
  const keys = Object.keys(controlRanges);
  for (const key of keys) {
    if (typeof randomTargets[key] !== "number") {
      const { min, max } = controlRanges[key];
      randomTargets[key] = randomInRange(min, max);
    }
  }
}

function scheduleGlitch(key, now) {
  glitchSchedule[key] = now + randomInRange(2, 4) * 1000;
}

function ensureGlitchSchedule(now) {
  const keys = Object.keys(controlRanges);
  for (const key of keys) {
    if (!glitchSchedule[key]) {
      scheduleGlitch(key, now);
    }
  }
}

function applyTween(dt, now) {
  const keys = Object.keys(controlRanges);
  if (randomMode) {
    for (const key of keys) {
      const { control, min, max } = controlRanges[key];
      if (control.lockInput && control.lockInput.checked) {
        continue;
      }
      const current = Number(control.input.value);
      let state = glideState[key];
      if (!state || now >= state.startTime + state.duration * 1000) {
        const target = randomInRange(min, max);
        const duration = randomInRange(0.3, 1);
        state = { start: current, target, startTime: now, duration };
        glideState[key] = state;
      }
      const tNorm = Math.min(1, (now - state.startTime) / (state.duration * 1000));
      const ease = tNorm * tNorm * (3 - 2 * tNorm);
      const value = state.start + (state.target - state.start) * ease;
      setControlValue(control, value);
    }
    return;
  }

  if (glitchMode) {
    for (const key of keys) {
      const { control, min, max } = controlRanges[key];
      const state = glideState[key];
      if (!state) {
        continue;
      }
      const tNorm = Math.min(1, (now - state.startTime) / (state.duration * 1000));
      const ease = tNorm * tNorm * (3 - 2 * tNorm);
      const value = state.start + (state.target - state.start) * ease;
      setControlValue(control, Math.min(max, Math.max(min, value)));
      if (tNorm >= 1) {
        setControlValue(control, state.target);
        delete glideState[key];
      }
    }
    return;
  }

  if (!tweenTargets) {
    return;
  }
  const easeSpeed = 0.6;
  const easeStep = 1 - Math.exp(-easeSpeed * dt);
  const minStep = 0.01;
  let doneCount = 0;
  for (const key of keys) {
    const { control, min, max } = controlRanges[key];
    if (control.lockInput && control.lockInput.checked) {
      doneCount += 1;
      continue;
    }
    const target = tweenTargets[key];
    if (typeof target !== "number") {
      doneCount += 1;
      continue;
    }
    const current = Number(control.input.value);
    const updatedDelta = target - current;
    if (Math.abs(updatedDelta) <= minStep) {
      setControlValue(control, target);
      doneCount += 1;
      continue;
    }
    const nextValue = current + updatedDelta * easeStep;
    const steppedValue =
      Math.abs(nextValue - current) < minStep
        ? current + Math.sign(updatedDelta) * minStep
        : nextValue;
    const clampedValue = Math.min(max, Math.max(min, steppedValue));
    setControlValue(control, clampedValue);
  }
  if (doneCount === keys.length) {
    tweenTargets = null;
  }
}

let holdPressTimer = null;
let holdPressStart = null;
let rJumpTimer = null;
let flashTimer = null;
let preflashTimer = null;

function triggerTeleportFlash() {
  const body = document.body;
  body.classList.remove("teleport-preflash");
  body.classList.remove("teleport-flash");
  void body.offsetWidth;
  body.classList.add("teleport-flash");
  if (flashTimer) {
    clearTimeout(flashTimer);
  }
  flashTimer = setTimeout(() => {
    body.classList.remove("teleport-flash");
    flashTimer = null;
  }, 450);
}

function triggerTeleportPreflash() {
  const body = document.body;
  body.classList.remove("teleport-preflash");
  body.classList.remove("teleport-flash");
  void body.offsetWidth;
  body.classList.add("teleport-preflash");
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "t") {
    uiVisible = !uiVisible;
    uiPanel.style.display = uiVisible ? "grid" : "none";
  }
  if (key === "c") {
    captureSettings();
  }
  if (key === "r") {
    if (rJumpTimer) {
      clearTimeout(rJumpTimer);
    }
    if (preflashTimer) {
      clearTimeout(preflashTimer);
    }
    randomizeControls();
    randomizeVortexTarget();
    preflashTimer = setTimeout(() => {
      triggerTeleportPreflash();
      preflashTimer = null;
    }, 1400);
    rJumpTimer = setTimeout(() => {
      triggerTeleportFlash();
      jumpAllRandom();
      rJumpTimer = null;
    }, 2000);
  }
  if (key === "g") {
    jumpAllRandom();
  }
  if (key === " ") {
    event.preventDefault();
    loadPresets().then(() => {
      if (!presets.length) {
        return;
      }
      const preset = presets[Math.floor(Math.random() * presets.length)];
      applyPreset(preset);
      randomizeVortexTarget();
    });
  }
});

function setMode(value) {
  mode = value;
  randomMode = mode === "random";
  glitchMode = mode === "glitch";
  if (randomMode) {
    randomTargets = {};
    ensureRandomTargets();
    tweenTargets = { ...randomTargets };
    glideState = {};
  } else {
    tweenTargets = null;
  }
  if (glitchMode) {
    glitchSchedule = {};
    ensureGlitchSchedule(performance.now());
    glideState = {};
  }
}

modeSelect.addEventListener("change", () => {
  setMode(modeSelect.value);
});

setMode(modeSelect.value);

if (introModal) {
  const closeIntro = () => {
    introModal.hidden = true;
  };
  introModal.querySelectorAll('[data-action="close-intro"]').forEach((btn) => {
    btn.addEventListener("click", closeIntro);
  });
  const tabButtons = introModal.querySelectorAll('[data-role="info-tab"]');
  const panels = introModal.querySelectorAll('.modal-panel');
  tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      tabButtons.forEach((btn) => btn.classList.remove("active"));
      button.classList.add("active");
      const target = button.getAttribute("data-panel");
      panels.forEach((panel) => {
        panel.hidden = panel.getAttribute("data-panel") !== target;
      });
    });
  });
  if (modalReopen) {
    modalReopen.addEventListener("click", () => {
      introModal.hidden = false;
    });
  }
  introModal.hidden = false;
}

function animate(now) {
  if (now - lastFrameMs < targetFrameMs) {
    requestAnimationFrame(animate);
    return;
  }
  lastFrameMs = now;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (holdPressStart) {
    const heldFor = Math.min(1000, now - holdPressStart);
    const tNorm = heldFor / 1000;
    const brightness = 1 - 0.8 * tNorm;
    document.body.style.setProperty("--hold-brightness", brightness.toFixed(3));
    document.body.style.setProperty("--hold-tint", (0.15 * tNorm).toFixed(3));
  }
  if (glitchMode) {
    ensureGlitchSchedule(now);
    const keys = Object.keys(controlRanges);
    for (const key of keys) {
      if (now >= glitchSchedule[key]) {
        const { control, min, max } = controlRanges[key];
        if (control.lockInput && control.lockInput.checked) {
          scheduleGlitch(key, now);
          continue;
        }
        const start = Number(control.input.value);
        glideState[key] = {
          start,
          target: randomInRange(min, max),
          startTime: now,
          duration: randomInRange(0.3, 1.3),
        };
        scheduleGlitch(key, now);
      }
    }
  }
  applyTween(dt, now);
  t += dt;

  const timeScale = Number(timeControl.input.value);
  const tScaled = t * timeScale;
  const vortexStrength = Number(vortexStrengthControl.input.value);
  const vortexSize = Number(vortexSizeControl.input.value);
  const vortexFuzz = Number(vortexFuzzControl.input.value);
  const innerStrength = Number(innerStrengthControl.input.value);
  const innerSize = Number(innerSizeControl.input.value);
  const zoom = Number(zoomControl.input.value);
  const pulseAmount = Number(pulseControl.input.value);
  const detailStrength = Number(detailControl.input.value);
  const baseScale = Number(baseScaleControl.input.value);
  const ridgeMix = Number(ridgeMixControl.input.value);
  const ridgeContrast = Number(ridgeContrastControl.input.value);
  const warpAmount = Number(warpControl.input.value);
  const driftScale = Number(driftControl.input.value);
  const journeySpeed = Number(journeyControl.input.value);
  const escapeStrength = Number(escapeControl.input.value);

  updateAngle(vortexState, tScaled, dt);

  const followStep = 1 - Math.exp(-vortexMoveSpeed * dt);
  vortexCenter.x += (vortexTarget.x - vortexCenter.x) * followStep;
  vortexCenter.y += (vortexTarget.y - vortexCenter.y) * followStep;
  const wobbleX = Math.sin(tScaled * 0.18) * 0.06 + Math.cos(tScaled * 0.11) * 0.03;
  const wobbleY = Math.cos(tScaled * 0.21) * 0.05 + Math.sin(tScaled * 0.13) * 0.03;
  const centerAX = vortexCenter.x + wobbleX;
  const centerAY = vortexCenter.y + wobbleY;

  const sizePulseA = 1.0 + Math.sin(tScaled * 0.35) * 0.45 * pulseAmount;
  const strengthPulseA = 0.9 + Math.sin(tScaled * 0.28 + 1.3) * 0.1 * pulseAmount;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(uResolution, canvas.width, canvas.height);
  gl.uniform1f(uTime, tScaled);
  gl.uniform2f(uSeed, seed[0], seed[1]);
  gl.uniform1f(uZoom, zoom);
  gl.uniform1f(uDetailStrength, detailStrength);
  gl.uniform1f(uJourneySpeed, journeySpeed);
  gl.uniform1f(uVortexFuzz, vortexFuzz);
  gl.uniform1f(uInnerStrength, innerStrength);
  gl.uniform1f(uInnerSize, innerSize);
  gl.uniform1f(uBaseScale, baseScale);
  gl.uniform1f(uRidgeMix, ridgeMix);
  gl.uniform1f(uRidgeContrast, ridgeContrast);
  gl.uniform1f(uWarpAmount, warpAmount);
  gl.uniform2f(uVortexCenterA, centerAX, centerAY);
  gl.uniform1f(uVortexStrengthA, vortexStrength * strengthPulseA);
  gl.uniform1f(uVortexSizeA, vortexSize * sizePulseA);
  gl.uniform1f(uVortexAngleA, vortexState.angle);
  gl.uniform1f(uDriftScale, driftScale);
  gl.uniform1f(uEscapeStrength, escapeStrength);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
