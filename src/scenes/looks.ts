/**
 * Ambientes del escenario: datos por capitulo y una interpolacion pura.
 * Sin DOM ni dependencias, para poder probarlo en Node.
 */

export interface Look {
  id: string;
  /** Color del cielo arriba, hex CSS. */
  top: string;
  /** Color del horizonte, hex CSS. */
  bottom: string;
  /** Luz principal: luna, farolas o amanecer. */
  glow: string;
  /** Acento para neon y bokeh. */
  accent: string;
  /** 0 noche, 1 dia. */
  daylight: number;
  stars: number;
  clouds: number;
  rain: number;
  mountains: number;
  trees: number;
  /** Silueta urbana. */
  city: number;
  /** Luces desenfocadas. */
  bokeh: number;
  /** Reflejo de agua en la parte inferior. */
  lake: number;
  neon: number;
  mist: number;
}

export const LOOKS: Record<string, Look> = {
  cafe: {
    id: 'cafe',
    top: '#140f1f',
    bottom: '#3a2226',
    glow: '#ffb36b',
    accent: '#ff8a4c',
    daylight: 0,
    stars: 0.2,
    clouds: 0.35,
    rain: 0.35,
    mountains: 0.25,
    trees: 0.15,
    city: 0.2,
    bokeh: 0.5,
    lake: 0.1,
    neon: 0,
    mist: 0.2,
  },
  glamping: {
    id: 'glamping',
    top: '#0c1518',
    bottom: '#2a3a2e',
    glow: '#ffd08a',
    accent: '#ffb86b',
    daylight: 0,
    stars: 0.3,
    clouds: 0.5,
    rain: 0.6,
    mountains: 0.3,
    trees: 0.8,
    city: 0,
    bokeh: 0.9,
    lake: 0.3,
    neon: 0,
    mist: 0.3,
  },
  coincidencias: {
    id: 'coincidencias',
    top: '#4aa8f0',
    bottom: '#d9f0ff',
    glow: '#ffe08a',
    accent: '#ff6b9a',
    daylight: 1,
    stars: 0,
    clouds: 0.6,
    rain: 0,
    mountains: 0.3,
    trees: 0.25,
    city: 0.4,
    bokeh: 0.15,
    lake: 0.1,
    neon: 0.15,
    mist: 0.05,
  },
  sanmartin: {
    id: 'sanmartin',
    top: '#2c2f63',
    bottom: '#f2906a',
    glow: '#ffb36b',
    accent: '#ff7a6b',
    daylight: 0.35,
    stars: 0.05,
    clouds: 0.3,
    rain: 0,
    mountains: 0.35,
    trees: 0.3,
    city: 0.2,
    bokeh: 0.6,
    lake: 0.25,
    neon: 0.05,
    mist: 0.25,
  },
  empire: {
    id: 'empire',
    top: '#0b0716',
    bottom: '#2b0c2a',
    glow: '#ff3d6e',
    accent: '#ff3d6e',
    daylight: 0,
    stars: 0.15,
    clouds: 0.2,
    rain: 0,
    mountains: 0.2,
    trees: 0,
    city: 0.5,
    bokeh: 0.7,
    lake: 0.1,
    neon: 0.9,
    mist: 0.1,
  },
  atitlan: {
    id: 'atitlan',
    top: '#3c4f8f',
    bottom: '#f6a58a',
    glow: '#ffd9a0',
    accent: '#ffd9a0',
    daylight: 0.55,
    stars: 0.1,
    clouds: 0.5,
    rain: 0,
    mountains: 1,
    trees: 0.4,
    city: 0,
    bokeh: 0.1,
    lake: 1,
    neon: 0,
    mist: 0.6,
  },
  antigua: {
    id: 'antigua',
    top: '#0a0d1d',
    bottom: '#2a2236',
    glow: '#ffcf7a',
    accent: '#ffcf7a',
    daylight: 0,
    stars: 0.2,
    clouds: 0.2,
    rain: 0,
    mountains: 0.1,
    trees: 0.2,
    city: 0.9,
    bokeh: 0.7,
    lake: 0,
    neon: 0.2,
    mist: 0.15,
  },
  epilogue: {
    id: 'epilogue',
    top: '#04050d',
    bottom: '#0e1330',
    glow: '#c8d4ff',
    accent: '#9fb4ff',
    daylight: 0,
    stars: 0.9,
    clouds: 0.2,
    rain: 0,
    mountains: 0.1,
    trees: 0,
    city: 0,
    bokeh: 0,
    lake: 0,
    neon: 0,
    mist: 0.05,
  },
};

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseHex(hex: string): [number, number, number] {
  const match = HEX.exec(hex.trim());
  if (!match) throw new RangeError(`Color hex no valido: ${hex}`);
  const digits = match[1] ?? '';
  const full = digits.length === 3 ? [...digits].map((c) => c + c).join('') : digits;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** Convierte un hex CSS (#rgb o #rrggbb) a componentes 0..1 para la GPU. */
export function hexToRgb(hex: string): [number, number, number] {
  const [r, g, b] = parseHex(hex);
  return [r / 255, g / 255, b / 255];
}

function lerp(a: number, b: number, t: number): number {
  // Written this way so that t = 0 and t = 1 return the endpoints exactly.
  return (1 - t) * a + t * b;
}

function mixHex(from: string, to: string, t: number): string {
  const [r0, g0, b0] = parseHex(from);
  const [r1, g1, b1] = parseHex(to);
  const channels = [lerp(r0, r1, t), lerp(g0, g1, t), lerp(b0, b1, t)];
  return '#' + channels
    .map((c) => Math.min(255, Math.max(0, Math.round(c))).toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Look at a continuous chapter position. 0 is the first look, looks.length - 1
 * the last one. Values are clamped at both ends and linearly interpolated
 * between neighbours. Colours are mixed in RGB. The id is the nearer look's id.
 */
export function lookAt(progress: number, looks: readonly Look[]): Look {
  const last = looks.length - 1;
  const first = looks[0];
  if (!first) throw new RangeError('lookAt necesita al menos un look');

  const p = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), last) : 0;
  const index = Math.min(Math.floor(p), Math.max(last - 1, 0));
  const from = looks[index] ?? first;
  const to = looks[Math.min(index + 1, last)] ?? first;
  const t = Math.min(Math.max(p - index, 0), 1);

  return {
    id: t < 0.5 ? from.id : to.id,
    top: mixHex(from.top, to.top, t),
    bottom: mixHex(from.bottom, to.bottom, t),
    glow: mixHex(from.glow, to.glow, t),
    accent: mixHex(from.accent, to.accent, t),
    daylight: lerp(from.daylight, to.daylight, t),
    stars: lerp(from.stars, to.stars, t),
    clouds: lerp(from.clouds, to.clouds, t),
    rain: lerp(from.rain, to.rain, t),
    mountains: lerp(from.mountains, to.mountains, t),
    trees: lerp(from.trees, to.trees, t),
    city: lerp(from.city, to.city, t),
    bokeh: lerp(from.bokeh, to.bokeh, t),
    lake: lerp(from.lake, to.lake, t),
    neon: lerp(from.neon, to.neon, t),
    mist: lerp(from.mist, to.mist, t),
  };
}
