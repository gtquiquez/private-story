export const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// A single full-screen pass keeps draw calls and resource use predictable.
export const fragmentShader = /* glsl */ `
  uniform vec2 uResolution;
  uniform float uTime;
  varying vec2 vUv;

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
      mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x),
      f.y
    );
  }

  float cloud(vec2 p) {
    return .57 * noise(p) + .28 * noise(p * 2.02) + .15 * noise(p * 4.06);
  }

  float stars(vec2 p) {
    vec2 cell = floor(p);
    float seed = hash(cell);
    vec2 center = .17 + .66 * vec2(hash(cell + 3.), hash(cell - 2.));
    float glow = 1. - smoothstep(.009, .068, length(fract(p) - center));
    float pulse = .72 + .28 * sin(uTime * .65 + 16. * seed);
    return step(.54, seed) * (seed * seed) * glow * pulse;
  }

  void main() {
    vec2 p = (vUv - .5) * uResolution / min(uResolution.x, uResolution.y);
    vec2 origo = vec2(0., .065);
    vec2 q = p - origo;
    float radius = length(q);
    float shift = .045 * uTime;
    vec3 color = vec3(.025, .025, .065);
    color += vec3(.053, .035, .16) * exp(-3.7 * length(p + vec2(.1, .08)));

    float mist = cloud(p * 4.7 + vec2(shift, -shift * .2));
    float diagonal = exp(-5. * abs(p.y - .35 * p.x + .16 + (mist - .55) * .5));
    color += vec3(.10, .060, .23) * diagonal * smoothstep(.25, .87, mist);
    color += (.65 * stars(p * 36.) + .33 * stars(p * 58. + 8.)) *
      vec3(.46, .57, .9);

    float orbRadius = .215;
    float aura = exp(-10.5 * max(radius - orbRadius, 0.));
    color += aura * vec3(.17, .095, .34);
    color += exp(-35. * abs(radius - orbRadius)) * vec3(.13, .10, .28);

    float depth = sqrt(max(0., 1. - dot(q, q) / (orbRadius * orbRadius)));
    float light = clamp(dot(vec3(q / orbRadius, depth), normalize(vec3(-.5, .45, .65))), 0., 1.);
    float turbulence = cloud(q * 13. + vec2(shift * .6, -shift));
    float band = cloud(q * vec2(6., 23.) + vec2(3.2, 1.) * turbulence);
    vec3 surface = mix(vec3(.135, .055, .34), vec3(.78, .68, 1.),
      clamp(.62 * turbulence + .47 * band + .40 * light - .19, 0., 1.));
    surface += vec3(.35, .26, .50) * (1. - depth) * light;
    color = mix(color, surface, 1. - smoothstep(orbRadius - .002, orbRadius + .002, radius));

    // A horizon of distant low ridges stays below the central orb.
    float ridge = -.34 + .083 * cloud(vec2(p.x * 7., 5.));
    color = mix(color, vec3(.022, .026, .061), .52 * (1. - smoothstep(ridge - .012, ridge, p.y)));
    float vignette = smoothstep(.30, 1., length((vUv - .5) * 1.35));
    color = mix(color, vec3(.025, .025, .06), .54 * vignette);

    gl_FragColor = vec4(color, 1.);
  }
`;
