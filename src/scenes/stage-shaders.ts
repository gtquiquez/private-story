import { threadGlsl } from './thread-shaders';

// GLSL ES 3.00 sources for the cinematic sky stage. One full-screen triangle,
// one fragment pass that composes every parallax layer back to front.
// Layer depth: 0 is the farthest, 1 the nearest. Far layers move less.


export const stageVertexShader = /* glsl */ `#version 300 es
in vec2 aPosition;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const stageFragmentShader = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uScroll;
uniform vec2 uPointer;
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uGlow;
uniform vec3 uAccent;
uniform float uDaylight;
uniform float uStars;
uniform float uClouds;
uniform float uRain;
uniform float uMountains;
uniform float uTrees;
uniform float uCity;
uniform float uBokeh;
uniform float uLake;
uniform float uNeon;
uniform float uMist;

out vec4 fragColor;

const float HORIZON = 0.30;
const float PI = 3.14159265;
const vec3 VIOLET = vec3(0.541, 0.361, 1.0);
const vec3 RAIN_TINT = vec3(0.72, 0.80, 0.94);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise(p);
    p = rot * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

// One-dimensional value noise, used for mountain ridgelines.
float noise1(float x, float seed) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash12(vec2(i, seed)), hash12(vec2(i + 1.0, seed)), f);
}

float ridge(float x, float seed) {
  return noise1(x * 2.1, seed) * 0.62
       + noise1(x * 4.7, seed + 3.1) * 0.28
       + noise1(x * 11.0, seed + 7.3) * 0.10;
}

// Scroll and pointer shift each layer by its depth. Far layers move less.
vec2 parallax(float depth) {
  return vec2(uPointer.x * 0.05, uPointer.y * 0.03 + uScroll * 0.10) * depth;
}

// Height of a mountain ridge at x, above the horizon.
float mountainEdge(float x, float amp, float seed) {
  return HORIZON + 0.02 + amp * uMountains * ridge(x, seed);
}

// Soft cloud layer. Returns the cloud colour composited over base.
vec3 drawClouds(vec3 base, vec2 p, float depth, float strength, float mask) {
  vec2 q = (p + parallax(depth)) * vec2(1.7, 2.6) + vec2(uTime * 0.012 * (0.5 + depth), 0.0);
  float n = fbm(q);
  float n2 = fbm(q + vec2(-0.06, 0.10));
  float thr = mix(0.78, 0.46, uClouds);
  float density = smoothstep(thr, thr + 0.22, n);
  float shade = clamp(0.5 + (n - n2) * 4.0, 0.0, 1.0);
  vec3 lum = mix(uTop, uBottom, 0.5);
  vec3 lit = mix(lum * 1.5 + 0.05, uGlow, 0.2 + 0.25 * uDaylight);
  vec3 shadow = lum * 0.5;
  vec3 cloud = mix(shadow, lit, shade);
  float a = density * strength * mask * (0.6 + 0.4 * uDaylight);
  return mix(base, cloud, clamp(a, 0.0, 1.0));
}

${threadGlsl}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 p = frag / uResolution.y;
  float aspect = uResolution.x / uResolution.y;
  float t = uTime;
  float night = 1.0 - uDaylight;

  // Ground and lake below the horizon.
  float dh = max(HORIZON - p.y, 0.0);
  vec2 lightPos = vec2(aspect * 0.68, HORIZON + 0.16);
  vec3 groundCol = uBottom * 0.22 + uTop * 0.03;
  float ripple = valueNoise(vec2(p.x * 38.0, p.y * 180.0 + t * 1.6)) - 0.5;
  float sx = p.x + ripple * 0.035 - lightPos.x;
  float streak = exp(-sx * sx * 70.0) * exp(-dh * 4.0);
  float bands = smoothstep(0.55, 0.9, valueNoise(vec2(p.x * 4.0, p.y * 160.0 + t * 0.8)));
  vec2 pf = p + parallax(0.18);
  float farEdge = mountainEdge(pf.x * 1.6, 0.20, 11.0);
  float reflectedFar = (1.0 - smoothstep(farEdge - 0.002, farEdge + 0.002, 2.0 * HORIZON - p.y)) * uMountains;
  vec3 water = mix(uBottom * 0.55, uTop * 0.35, smoothstep(0.0, HORIZON, dh));
  water += mix(uBottom, uGlow, 0.5) * streak * 0.9;
  water += uGlow * bands * 0.06;
  water = mix(water, uTop * 0.5 + uBottom * 0.2, reflectedFar * 0.55);
  vec3 ground = mix(groundCol, water, uLake);

  // Sky gradient with a soft light source near the horizon.
  float skyK = smoothstep(HORIZON - 0.02, 1.0, p.y);
  vec3 sky = mix(uBottom, uTop, pow(skyK, 0.75));
  float glowDist = length((p - lightPos) * vec2(0.9, 1.5));
  sky += uGlow * exp(-glowDist * glowDist * 3.2) * (0.16 + 0.22 * night);
  float hy = (p.y - HORIZON) * 9.0;
  sky += uGlow * exp(-hy * hy) * 0.06;
  vec3 col = mix(ground, sky, smoothstep(HORIZON - 0.003, HORIZON + 0.003, p.y));

  float skyMask = smoothstep(HORIZON + 0.01, HORIZON + 0.16, p.y);

  // Stars: one cell per star, small enough that a single lookup is exact.
  if (uStars > 0.01 && night > 0.01) {
    vec2 q = p + parallax(0.02);
    vec2 cell = floor(q / 0.085);
    float h = hash12(cell + 19.7);
    float present = step(1.0 - 0.36 * uStars, h);
    vec2 center = (cell + 0.15 + 0.7 * hash22(cell)) * 0.085;
    float d2 = dot(q - center, q - center);
    float twinkle = 0.7 + 0.3 * sin(t * (1.0 + 3.0 * h) + h * 40.0);
    float star = exp(-d2 * (3000.0 + 4000.0 * h)) * present * (0.5 + 0.5 * h) * twinkle;
    col += mix(vec3(1.0), uGlow, 0.25) * star * 0.9 * uStars * night * skyMask;
  }

  // Clouds: far then near, each with its own depth.
  float cloudMask = smoothstep(HORIZON + 0.02, HORIZON + 0.24, p.y);
  if (uClouds > 0.01) {
    col = drawClouds(col, p, 0.12, 0.45, cloudMask);
    col = drawClouds(col, p, 0.30, 0.75, cloudMask);
  }

  // Far mountains, with a light rim along the ridge.
  if (uMountains > 0.01) {
    float farMask = (1.0 - smoothstep(farEdge - 0.002, farEdge + 0.002, pf.y)) * uMountains;
    float farRim = exp(-max(farEdge - pf.y, 0.0) * 90.0);
    vec3 farCol = mix(uBottom, uTop, 0.55) * 0.9 + uGlow * farRim * 0.22;
    col = mix(col, farCol, farMask * 0.9);
  }

  // Mist band over the horizon.
  if (uMist > 0.01) {
    vec2 q = vec2((p.x + parallax(0.2).x) * 1.1 + t * 0.03, p.y * 3.5);
    float by = (p.y - HORIZON - 0.07) * 7.0;
    float m = fbm(q) * exp(-by * by);
    col = mix(col, mix(uBottom, uGlow, 0.35) * 1.05, clamp(m * uMist * 1.4, 0.0, 0.85));
  }

  // Near mountains.
  if (uMountains > 0.01) {
    vec2 pn = p + parallax(0.32);
    float nearEdge = mountainEdge(pn.x * 2.2 + 4.0, 0.12, 31.0);
    float nearMask = (1.0 - smoothstep(nearEdge - 0.002, nearEdge + 0.002, pn.y)) * uMountains;
    vec3 nearCol = mix(uTop, vec3(0.0), 0.6) + uBottom * 0.08;
    col = mix(col, nearCol, nearMask * 0.95);
  }

  // City silhouette and the lit arch (the arch only appears in the night city look).
  if (uCity > 0.01) {
    vec2 pc = p + parallax(0.42);
    float cw = 0.035;
    float idx = floor(pc.x / cw);
    float hb = hash12(vec2(idx, 41.0));
    float hgt = uCity * (0.03 + 0.15 * hb * hb + 0.03 * hash12(vec2(idx, 8.0)));
    float top = HORIZON - 0.01 + hgt;
    float inside = step(HORIZON - 0.01, pc.y) * (1.0 - smoothstep(top - 0.002, top + 0.002, pc.y));
    vec2 wsize = vec2(0.011, 0.015);
    vec2 wcell = floor(pc / wsize);
    vec2 wl = fract(pc / wsize);
    float wOn = step(0.5, hash12(wcell + idx * 3.1));
    float win = wOn * step(0.25, wl.x) * step(wl.x, 0.7) * step(0.3, wl.y) * step(wl.y, 0.75);
    vec3 buildCol = mix(uTop * 0.3, vec3(0.02, 0.02, 0.035), 0.6);
    col = mix(col, buildCol, inside * 0.95);
    col += uGlow * win * inside * night * 0.9;

    float archGate = smoothstep(0.7, 0.9, uCity) * night;
    if (archGate > 0.01) {
      vec2 a = pc - vec2(aspect * 0.5, HORIZON);
      float r = 0.11;
      float dArch = a.y < 0.10 ? abs(abs(a.x) - r) : abs(length(vec2(a.x, a.y - 0.10)) - r);
      dArch = max(dArch, max(-0.02 - a.y, 0.0));
      float light = exp(-dArch * dArch * 9000.0) * 0.9 + exp(-dArch * 26.0) * 0.35;
      col += uGlow * light * archGate;
    }
  }

  // Neon signs: one candidate per cell, 3x3 neighbourhood for the halos.
  if (uNeon > 0.01) {
    vec2 q = p + parallax(0.5);
    vec2 cs = vec2(0.22, 0.09);
    vec2 base = floor(q / cs);
    vec3 neon = vec3(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 c = base + vec2(float(i), float(j));
        float h = hash12(c + 5.3);
        if (h > 1.0 - 0.6 * uNeon) {
          vec2 hc = hash22(c + 9.1);
          vec2 center = (c + vec2(0.2 + 0.6 * hc.x, 0.2 + 0.6 * hc.y)) * cs;
          float len = 0.025 + 0.05 * hash12(c + 2.2);
          vec2 dd = abs(q - center) - vec2(len, 0.0);
          float dist = max(length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0), 0.0);
          float flick = 0.85 + 0.15 * sin(t * (2.0 + 5.0 * h) + h * 30.0);
          // Signs alternate between the look's accent and the violet secondary tone.
          vec3 tint = fract(h * 13.7) < 0.5 ? uAccent : VIOLET;
          neon += tint * (exp(-dist * 150.0) * 0.9 + exp(-dist * 16.0) * 0.22) * flick;
        }
      }
    }
    col += neon * uNeon * smoothstep(HORIZON + 0.05, HORIZON + 0.2, p.y) * (0.5 + 0.5 * night);
  }

  // String lights. Shown only where bokeh and trees are both high at night (glamping).
  float garland = smoothstep(0.55, 0.85, uBokeh) * smoothstep(0.5, 0.8, uTrees) * night;
  if (garland > 0.01) {
    vec2 gp = p + parallax(0.6);
    float sp = 0.05;
    float gi = floor(gp.x / sp);
    vec3 bulbs = vec3(0.0);
    for (int k = -1; k <= 1; k++) {
      float bx = (gi + float(k) + 0.5) * sp;
      float by = 0.62 - 0.035 * sin(PI * fract(bx / 0.5));
      vec2 dq = gp - vec2(bx, by);
      float d2 = dot(dq, dq);
      float flick = 0.8 + 0.2 * sin(t * 3.0 + bx * 40.0);
      bulbs += mix(uGlow, uAccent, 0.2) * (exp(-d2 * 9000.0) + exp(-d2 * 400.0) * 0.25) * flick;
    }
    col += bulbs * garland * 0.9;
  }

  // Trees: one tree per cell, so a single lookup is exact.
  if (uTrees > 0.01) {
    vec2 tp = p + parallax(0.7);
    float tw = 0.075;
    float ci = floor(tp.x / tw);
    float h1 = hash12(vec2(ci, 1.7));
    if (h1 < uTrees * 1.05) {
      float h2 = hash12(vec2(ci, 9.2));
      float h3 = hash12(vec2(ci, 4.4));
      float base = HORIZON - 0.035 + 0.02 * h2;
      float th = 0.07 + 0.10 * h3;
      float lx = (fract(tp.x / tw) - 0.5) * tw + sin(t * 0.9 + ci) * 0.0015;
      float ly = (tp.y - base) / th;
      float hw = 0.027 * (1.0 - ly) + 0.003;
      float inside = step(0.0, ly) * step(ly, 1.0) * (1.0 - smoothstep(hw - 0.002, hw + 0.002, abs(lx)));
      float rim = smoothstep(hw - 0.006, hw - 0.001, abs(lx)) * inside;
      vec3 treeCol = mix(vec3(0.012, 0.02, 0.03), uTop * 0.3, 0.5) + uGlow * rim * 0.25 * night;
      col = mix(col, treeCol, inside);
    }
  }

  // Bokeh: out-of-focus lights in the foreground, 3x3 neighbourhood.
  if (uBokeh > 0.01) {
    vec2 bp = p + parallax(0.9);
    vec2 bs = vec2(0.24);
    vec2 bb = floor(bp / bs);
    vec3 acc = vec3(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 c = bb + vec2(float(i), float(j));
        float h = hash12(c + 71.0);
        if (h < uBokeh * 0.75) {
          vec2 hc = hash22(c + 3.7);
          vec2 center = (c + 0.15 + 0.7 * hc) * bs;
          center += vec2(sin(t * 0.1 + h * 20.0), cos(t * 0.07 + h * 13.0)) * 0.02;
          float r = 0.03 + 0.05 * fract(h * 17.3);
          float d = length(bp - center);
          float disc = 1.0 - smoothstep(r * 0.55, r, d);
          float edge = smoothstep(r * 0.6, r * 0.9, d) * (1.0 - smoothstep(r * 0.9, r, d));
          vec3 tint = mix(uGlow, uAccent, fract(h * 29.1));
          acc += tint * (disc * 0.45 + edge * 0.6) * (0.7 + 0.3 * sin(t * 2.0 + h * 50.0));
        }
      }
    }
    col += acc * uBokeh * (1.0 - 0.45 * uDaylight) * 0.55;
  }

  // Rain: slanted streaks in columns, nearest layer. Each column drops one
  // long, thin streak at a time; the slant comes from the shift with height.
  if (uRain > 0.01) {
    vec2 rp = p + parallax(1.0);
    rp.x += rp.y * 0.14;
    float colW = 0.009;
    float ci = floor(rp.x / colW);
    float ch = hash12(vec2(ci, 3.3));
    float lx = fract(rp.x / colW);
    float wx = 1.0 - smoothstep(0.06, 0.2, abs(lx - 0.5));
    float speed = 0.8 + 0.6 * ch;
    float fy = fract(rp.y * 0.7 + t * speed + ch * 17.0);
    float wy = smoothstep(0.66, 0.78, fy) * (1.0 - smoothstep(0.93, 0.99, fy));
    float on = step(ch, uRain * 0.85);
    float streak = wx * wy * on;
    col = mix(col, RAIN_TINT * (0.6 + 0.4 * uDaylight) + uGlow * 0.1, streak * (0.3 + 0.12 * uRain));
    col *= 1.0 - 0.05 * uRain;
  }

  // Luminous thread through the chapters, one light term over the scene.
  col += threadLight(p, aspect, t, uDaylight);

  // Film grain and a subtle vignette.
  float g = hash12(frag + fract(t * 7.0) * vec2(173.1, 91.7));
  col += (g - 0.5) * 0.035;
  vec2 vuv = frag / uResolution - 0.5;
  float v = length(vuv * vec2(1.0, 0.85));
  col *= 1.0 - smoothstep(0.42, 0.95, v) * 0.42;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
