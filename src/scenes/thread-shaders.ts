// GLSL for the luminous thread that links the chapters. It is one more light term
// in the sky pass, so it costs no extra draw call. Coordinates are the sky's
// aspect-correct p: y runs 0..1 from bottom to top, x runs 0..aspect.
// The line is a function of y (top to bottom), so the closest point is found
// from the pixel's height and the perpendicular distance from the local slope.

export const threadGlsl = /* glsl */ `
uniform float uHead;      // reader progress in chapter units, eased by the stage
uniform float uChapters;  // number of chapters, one node each
uniform float uMotion;    // 1 while animated, 0 under reduced motion

const float THREAD_TOP = 0.93;
const float THREAD_SPAN = 0.86;
const float THREAD_BOTTOM = THREAD_TOP - THREAD_SPAN;
const float THREAD_WAVE = 2.6703537; // 0.85 * PI: about one swing per chapter
const float THREAD_STRENGTH = 0.5;

float threadSegments() {
  return max(uChapters - 1.0, 1.0);
}

float threadY(float u) {
  return THREAD_TOP - THREAD_SPAN * u + uPointer.y * 0.01;
}

// The thread swings between the two margins; pointer parallax shifts it a little.
float threadX(float u, float aspect) {
  return aspect * (0.5 + 0.36 * sin(u * threadSegments() * THREAD_WAVE + 0.6)) + uPointer.x * 0.02;
}

float threadSlope(float u, float aspect) {
  float w = u * threadSegments() * THREAD_WAVE + 0.6;
  return aspect * 0.36 * cos(w) * threadSegments() * THREAD_WAVE;
}

// Night: warm gold and cream. Day: deeper amber, leaning towards teal.
vec3 threadColor(float daylight) {
  vec3 night = vec3(1.0, 0.86, 0.58);
  vec3 day = mix(vec3(0.86, 0.52, 0.18), vec3(0.16, 0.56, 0.54), 0.4);
  return mix(night, day, smoothstep(0.2, 0.8, daylight));
}

vec3 threadLight(vec2 p, float aspect, float t, float daylight) {
  float u = clamp((threadY(0.0) - p.y) / THREAD_SPAN, 0.0, 1.0);
  float slope = threadSlope(u, aspect);
  float d = abs(p.x - threadX(u, aspect)) * THREAD_SPAN / length(vec2(slope, THREAD_SPAN));

  // The trail behind the head fades out; the path ahead stays faintly visible.
  float head = clamp(uHead / threadSegments(), 0.0, 1.0);
  float behind = max(head - u, 0.0);
  float along = u <= head ? 0.25 + 0.75 * exp(-behind * 9.0) : 0.12;
  float flick = mix(1.0, 0.85 + 0.3 * valueNoise(vec2(u * 60.0, t * 1.7)), uMotion);
  float core = 1.0 - smoothstep(0.0008, 0.0022, d);
  float halo = exp(-d * d * 1400.0) * 0.45 + exp(-d * 34.0) * 0.06;
  float line = (core + halo) * along * flick;

  vec2 hp = vec2(threadX(head, aspect), threadY(head));
  float hd = length(p - hp);
  float headGlow = exp(-hd * hd * 2600.0) + exp(-hd * hd * 180.0) * 0.22;
  headGlow *= mix(1.0, 0.92 + 0.08 * sin(t * 3.1), uMotion);

  // One node per chapter. A node brightens as the head reaches its chapter.
  float nodes = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    if (fi > uChapters - 0.5) break;
    float nu = fi / threadSegments();
    vec2 np = vec2(threadX(nu, aspect), threadY(nu));
    float r = length(p - np);
    float lit = smoothstep(fi - 0.35, fi + 0.05, uHead);
    float z = (r - 0.011) * 160.0;
    nodes += mix(0.2, 1.0, lit) * (exp(-r * r * 40000.0) + exp(-z * z) * 0.5)
           + lit * exp(-r * r * 400.0) * 0.25;
  }

  vec3 tone = threadColor(daylight);
  vec3 bright = mix(tone, vec3(1.0, 0.97, 0.9), 0.5);
  return (tone * (line + headGlow) + bright * nodes) * THREAD_STRENGTH;
}
`;
