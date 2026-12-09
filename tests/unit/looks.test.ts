import { describe, expect, it } from 'vitest';
import { LOOKS, hexToRgb, lookAt, type Look } from '../../src/scenes/looks';

const dark: Look = {
  id: 'dark',
  top: '#000000',
  bottom: '#000000',
  glow: '#000000',
  accent: '#000000',
  daylight: 0,
  stars: 0,
  clouds: 0,
  rain: 0,
  mountains: 0,
  trees: 0,
  city: 0,
  bokeh: 0,
  lake: 0,
  neon: 0,
  mist: 0,
};

const light: Look = {
  ...dark,
  id: 'light',
  top: '#ffffff',
  bottom: '#ffffff',
  glow: '#ffffff',
  accent: '#ffffff',
  daylight: 1,
  stars: 1,
  clouds: 0.5,
  rain: 0.5,
  mountains: 1,
  trees: 0.5,
  city: 1,
  bokeh: 1,
  lake: 1,
  neon: 1,
  mist: 1,
};

describe('lookAt', () => {
  it('devuelve el primer look en 0 y el ultimo en n-1', () => {
    expect(lookAt(0, [dark, light])).toMatchObject({ id: 'dark', top: '#000000', daylight: 0 });
    expect(lookAt(1, [dark, light])).toMatchObject({ id: 'light', top: '#ffffff', daylight: 1 });
  });

  it('interpola los numeros de forma lineal en el punto medio', () => {
    const mid = lookAt(0.5, [dark, light]);
    expect(mid.daylight).toBeCloseTo(0.5, 10);
    expect(mid.stars).toBeCloseTo(0.5, 10);
    expect(mid.clouds).toBeCloseTo(0.25, 10);
    expect(mid.rain).toBeCloseTo(0.25, 10);
  });

  it('mezcla los colores en RGB y redondea a hex', () => {
    expect(lookAt(0.5, [dark, light]).top).toBe('#808080');
    expect(lookAt(0.25, [dark, light]).top).toBe('#404040');
    expect(lookAt(0.75, [dark, light]).top).toBe('#bfbfbf');
  });

  it('interpola entre vecinos cuando hay varios looks', () => {
    const red = { ...dark, id: 'red', glow: '#ff0000' };
    const blue = { ...dark, id: 'blue', glow: '#0000ff' };
    const green = { ...dark, id: 'green', glow: '#00ff00' };
    expect(lookAt(1.5, [red, blue, green]).glow).toBe('#008080');
    expect(lookAt(1, [red, blue, green]).glow).toBe('#0000ff');
  });

  it('sujeta el progreso fuera de rango', () => {
    expect(lookAt(-3, [dark, light])).toMatchObject({ id: 'dark', daylight: 0 });
    expect(lookAt(99, [dark, light])).toMatchObject({ id: 'light', daylight: 1 });
  });

  it('trata un progreso no finito como el primer look', () => {
    expect(lookAt(Number.NaN, [dark, light]).daylight).toBe(0);
  });

  it('usa el id del look mas cercano', () => {
    expect(lookAt(0.4, [dark, light]).id).toBe('dark');
    expect(lookAt(0.6, [dark, light]).id).toBe('light');
  });

  it('devuelve el unico look cuando solo hay uno', () => {
    expect(lookAt(0.7, [light])).toMatchObject({ id: 'light', top: '#ffffff' });
  });

  it('lanza error si no hay looks', () => {
    expect(() => lookAt(0, [])).toThrow(RangeError);
  });
});

describe('hexToRgb', () => {
  it('acepta #rrggbb y #rgb en componentes 0..1', () => {
    expect(hexToRgb('#ff8000')).toEqual([1, 128 / 255, 0]);
    expect(hexToRgb('#f80')).toEqual([1, 136 / 255, 0]);
  });
});

describe('LOOKS', () => {
  it('tiene las ocho claves de capitulo en orden', () => {
    expect(Object.keys(LOOKS)).toEqual([
      'cafe', 'glamping', 'coincidencias', 'sanmartin', 'empire', 'atitlan', 'antigua', 'epilogue',
    ]);
  });

  it('cada look tiene su id igual a la clave y colores hex validos', () => {
    for (const [key, look] of Object.entries(LOOKS)) {
      expect(look.id).toBe(key);
      for (const color of [look.top, look.bottom, look.glow, look.accent]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });

  it('respeta los ambientes del guion', () => {
    expect(LOOKS.coincidencias).toMatchObject({ daylight: 1, rain: 0 });
    expect(LOOKS.glamping).toMatchObject({ daylight: 0, trees: 0.8, glow: '#ffd08a' });
    expect(LOOKS.empire).toMatchObject({ neon: 0.9, rain: 0, accent: '#ff3d6e' });
    expect(LOOKS.atitlan).toMatchObject({ mountains: 1, lake: 1, bottom: '#f6a58a' });
    expect(LOOKS.epilogue).toMatchObject({ stars: 0.9, clouds: 0.2, rain: 0 });
  });
});
