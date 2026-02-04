/**
 * Birdnoise sky: full vormhole-style fragment shader + preset/random helpers.
 * Used by birdnoise.html so bird control can alter the sky and users can travel to different worlds (presets).
 */

export const skyFragmentShader = `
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

/** Default sky state (same keys as preset .values). */
export function defaultSkyState() {
  return {
    vortexStrength: 0.75,
    vortexSize: 0.8,
    vortexFuzz: 0.35,
    innerStrength: 0.6,
    innerSize: 0.45,
    zoom: 1,
    pulseAmount: 1,
    detail: 0,
    baseScale: 1,
    ridgeMix: 0.5,
    ridgeContrast: 0.5,
    warpAmount: 0.35,
    driftSpeed: 1,
    timeScale: 1,
    journeySpeed: 1.5,
    escapeFlow: 0.6,
  };
}

/** Min/max per param for random world generation (from vormhole control ranges). */
export const SKY_RANGES = {
  vortexStrength: [0, 6],
  vortexSize: [0.2, 6],
  vortexFuzz: [0, 1],
  innerStrength: [0, 2],
  innerSize: [0.1, 1.5],
  zoom: [0.3, 5],
  pulseAmount: [0, 2],
  detail: [-0.25, 0.25],
  baseScale: [0.4, 2.5],
  ridgeMix: [0, 0.5],
  ridgeContrast: [0, 1],
  warpAmount: [0, 1],
  driftSpeed: [0, 6],
  timeScale: [0, 1],
  journeySpeed: [0, 6],
  escapeFlow: [0, 6],
};

function randomInRange(min, max) {
  return min + Math.random() * (max - min);
}

/** Return a new state with random values within SKY_RANGES. */
export function randomSkyState() {
  const state = {};
  for (const [key, [min, max]] of Object.entries(SKY_RANGES)) {
    state[key] = randomInRange(min, max);
  }
  return state;
}

/** Apply preset.values into state (mutates state). Preset keys match state keys. */
export function applyPresetToState(preset, state) {
  if (!preset || !state) return;
  const values = preset.values || preset;
  for (const key of Object.keys(SKY_RANGES)) {
    if (typeof values[key] === 'number') state[key] = values[key];
  }
}
