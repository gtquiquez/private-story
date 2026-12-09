export const filmVertexShader = /* glsl */ `#version 300 es
out vec2 vUv;

void main() {
  // One oversized triangle covers the viewport, so no vertex buffer is needed.
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = corner;
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}
`;

export const filmFragmentShader = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D uImage;
uniform vec2 uResolution;
uniform vec2 uCover;
uniform vec2 uPointer;
uniform float uScroll;
uniform float uSky;
uniform float uForest;
uniform float uTime;
uniform float uNear[64];
uniform float uFar[96];

in vec2 vUv;
out vec4 fragColor;

const float HORIZON = .5;
const vec3 LUMA = vec3(.2126, .7152, .0722);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(hash(i), hash(i + vec2(1., 0.)), f.x),
    mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float sum = 0.;
  float amp = .5;
  for (int k = 0; k < 4; k++) {
    sum += amp * noise(p);
    p = p * 2.03 + vec2(11.7, 3.1);
    amp *= .5;
  }
  return sum;
}

// Three depths: each layer drifts at its own speed and follows the pointer and scroll by its depth.
float cloudDensity(vec2 q, float scale, float speed, float depth, vec2 seed) {
  vec2 p = q * scale + seed + vec2(
    uTime * speed + uPointer.x * .03 * depth,
    uScroll * .05 * depth - uPointer.y * .02 * depth
  );
  return smoothstep(.52, .74, fbm(p));
}

float heightAt(float cell, bool isFar) {
  if (isFar) return uFar[int(mod(cell, 96.))];
  return uNear[int(mod(cell, 64.))];
}

// dx is measured in tree spacings, yRel runs from the base (0) to the tip (1).
float pineCover(float dx, float yRel, float sway, float aa) {
  if (yRel < 0. || yRel > 1.) return 0.;
  float x = dx - sway * yRel;
  float tier = fract(yRel * 6.);
  float halfWidth = .47 * pow(1. - yRel, 1.15) * (.72 + .28 * smoothstep(0., .4, tier));
  if (yRel < .08) halfWidth = max(halfWidth, .035);
  return 1. - smoothstep(halfWidth - aa, halfWidth + aa, abs(x));
}

float forestCover(vec2 q, float spacing, float baseY, float maxHeight, bool isFar, float aa) {
  float fx = q.x / spacing;
  float cell = floor(fx);
  float cover = 0.;
  for (int k = -1; k <= 1; k++) {
    float c = cell + float(k);
    float height = maxHeight * heightAt(c, isFar);
    float yRel = (q.y - baseY) / height;
    float sway = .16 * sin(uTime * .55 + c * 1.37) + .07 * sin(uTime * 1.3 + c * 2.9);
    cover = max(cover, pineCover(fx - (c + .5), yRel, sway, aa));
  }
  return cover;
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  float pixel = 1. / uResolution.y;
  vec2 centered = vUv - .5;

  // Photo: cover-fit, a small parallax from the pointer and the scroll, and a faint radial
  // chromatic split that only shows near the edges.
  vec2 imageUv = centered * uCover + .5 +
    vec2(uPointer.x * .004, -uPointer.y * .004 - uScroll * .006);
  imageUv = clamp(imageUv, vec2(0.), vec2(1.));
  vec2 split = centered * .0035 * smoothstep(.12, .5, dot(centered, centered));
  vec3 color = vec3(
    texture(uImage, imageUv + split).r,
    texture(uImage, imageUv).g,
    texture(uImage, imageUv - split).b
  );
  float luma = dot(color, LUMA);

  // Sky: a single value moves the whole sky from night to day. At day the photo keeps its colours.
  float skyMask = smoothstep(HORIZON - .08, HORIZON + .08, vUv.y);
  vec3 night = mix(color, vec3(luma) * vec3(.30, .38, .80) + vec3(.012, .016, .045), .82);
  color = mix(color, mix(night, color, uSky), skyMask);

  if (skyMask > 0.) {
    vec2 skyUv = vec2(centered.x * aspect, vUv.y);
    vec3 cloud = mix(vec3(.09, .10, .20), vec3(.97, .97, 1.), uSky);
    color = mix(color, cloud, cloudDensity(skyUv, 1.5, .010, .25, vec2(3.1, 7.4)) * .10 * skyMask);
    color = mix(color, cloud, cloudDensity(skyUv, 2.7, .022, .55, vec2(-5.2, 1.9)) * .14 * skyMask);
    color = mix(color, cloud, cloudDensity(skyUv, 4.4, .040, 1., vec2(8.6, -3.3)) * .18 * skyMask);
  }

  // Mist gathers along the horizon and drifts slowly.
  float mistBand = exp(-pow((vUv.y - .40) / .16, 2.));
  float mistNoise = fbm(vec2(vUv.x * 2.2 + uTime * .025, vUv.y * 3. - uTime * .01 + uScroll * .08));
  vec3 mist = mix(vec3(.10, .11, .20), vec3(.88, .90, .93), uSky);
  color = mix(color, mist, mistBand * (.08 + .14 * mistNoise));

  // Pine silhouettes: a far row in haze and a near row, each with its own parallax.
  if (uForest > 0.) {
    vec2 forestUv = vec2(centered.x * aspect, vUv.y);
    float farCover = forestCover(
      forestUv + vec2(uPointer.x * .007, uScroll * .012),
      .05, .10, .36, true, pixel / .05 * 1.3
    );
    float nearCover = forestCover(
      forestUv + vec2(uPointer.x * .014, uScroll * .024),
      .095, -.02, .42, false, pixel / .095 * 1.3
    );
    vec3 farTree = mix(vec3(.05, .07, .13), vec3(.46, .56, .60), uSky);
    vec3 nearTree = mix(vec3(.012, .02, .03), vec3(.07, .12, .10), uSky);
    color = mix(color, farTree, farCover * .85 * uForest);
    color = mix(color, nearTree, nearCover * uForest);
  }

  // Halation: the bright areas of a blurred copy spill a warm glow.
  vec3 bloom = textureLod(uImage, imageUv, 3.).rgb;
  float highlight = smoothstep(.55, .95, dot(bloom, LUMA));
  color += vec3(1., .44, .24) * highlight * .22;

  float vignette = smoothstep(.45, 1.1, length(centered * 1.6));
  color *= 1. - .42 * vignette;

  // Film grain changes at 24 fps and shows more in the shadows.
  float seed = floor(uTime * 24.);
  float grain = hash(gl_FragCoord.xy + seed * vec2(37.1, 17.3)) - .5;
  color += grain * .045 * (.55 + .45 * (1. - dot(color, LUMA)));

  fragColor = vec4(clamp(color, 0., 1.), 1.);
}
`;
