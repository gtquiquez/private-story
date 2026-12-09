import { describe, expect, it } from 'vitest';
import {
  approach,
  clamp01,
  clampAxis,
  coverFit,
  frameInterval,
  pineHeights,
  renderSize,
  skyCurve,
} from '../../src/scenes/film';

describe('mezcla de cielo', () => {
  it('va de noche (0) a día (1) y sujeta valores fuera de rango', () => {
    expect(skyCurve(0)).toBe(0);
    expect(skyCurve(1)).toBe(1);
    expect(skyCurve(0.5)).toBe(0.5);
    expect(skyCurve(-2)).toBe(0);
    expect(skyCurve(3)).toBe(1);
    expect(skyCurve(Number.NaN)).toBe(0);
  });

  it('crece de forma monótona entre noche y día', () => {
    let previous = -1;
    for (let step = 0; step <= 20; step++) {
      const value = skyCurve(step / 20);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it('sujeta puntero y escala a sus rangos', () => {
    expect(clampAxis(4)).toBe(1);
    expect(clampAxis(-4)).toBe(-1);
    expect(clampAxis(0.25)).toBe(0.25);
    expect(clampAxis(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(-0.5)).toBe(0);
  });
});

describe('interpolación de uniformes', () => {
  it('avanza hacia el objetivo sin pasarse', () => {
    const next = approach(0, 1, 3, 0.1);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
  });

  it('no cambia con un intervalo nulo o negativo', () => {
    expect(approach(0.2, 1, 3, 0)).toBe(0.2);
    expect(approach(0.2, 1, 3, -1)).toBe(0.2);
  });

  it('converge al objetivo con el tiempo', () => {
    let value = 0;
    for (let frame = 0; frame < 600; frame++) value = approach(value, -0.7, 3.5, 1 / 30);
    expect(value).toBeCloseTo(-0.7, 3);
  });
});

describe('cover-fit de la textura', () => {
  it('recorta el eje largo de la imagen en un lienzo más estrecho', () => {
    // Canvas 100x200 over a 200x100 image: scale 2, so only a quarter of the width shows.
    expect(coverFit(100, 200, 200, 100)).toEqual({ x: 0.25, y: 1 });
  });

  it('recorta la altura cuando el lienzo es más ancho', () => {
    expect(coverFit(200, 100, 100, 100)).toEqual({ x: 1, y: 0.5 });
  });

  it('mantiene dentro de 0..1 y usa la vista completa sin medidas', () => {
    const fit = coverFit(640, 480, 1200, 1000);
    expect(fit.x).toBeGreaterThan(0);
    expect(fit.x).toBeLessThanOrEqual(1);
    expect(fit.y).toBeGreaterThan(0);
    expect(fit.y).toBeLessThanOrEqual(1);
    expect(coverFit(0, 0, 100, 100)).toEqual({ x: 1, y: 1 });
  });
});

describe('tamaño del lienzo', () => {
  it('limita el DPR de escritorio a 1.25', () => {
    expect(renderSize(400, 300, 2, false)).toEqual({ width: 500, height: 375 });
  });

  it('usa DPR 1 en móvil', () => {
    expect(renderSize(390, 844, 3, true)).toEqual({ width: 390, height: 844 });
  });

  it('respeta el presupuesto de píxeles en escritorio grande', () => {
    const size = renderSize(2560, 1440, 1, false);
    expect(size).toBeDefined();
    expect((size?.width ?? 0) * (size?.height ?? 0)).toBeLessThanOrEqual(760_000);
  });

  it('no monta nada sin dimensiones', () => {
    expect(renderSize(0, 300, 1, false)).toBeUndefined();
  });
});

describe('altura de los pinos', () => {
  it('produce alturas entre 0.55 y 1 de la fila', () => {
    const heights = pineHeights(64, 1);
    expect(heights).toHaveLength(64);
    for (const height of heights) {
      expect(height).toBeGreaterThanOrEqual(0.55);
      expect(height).toBeLessThanOrEqual(1);
    }
  });

  it('es determinista para la misma semilla y cambia con otra', () => {
    expect(pineHeights(32, 1)).toEqual(pineHeights(32, 1));
    expect(pineHeights(32, 1)).not.toEqual(pineHeights(32, 7));
  });

  it('no repite una altura única en todo el bosque', () => {
    const distinct = new Set(Array.from(pineHeights(64, 1), (h) => h.toFixed(2)));
    expect(distinct.size).toBeGreaterThan(16);
  });

  it('acepta cuentas inválidas sin fallar', () => {
    expect(pineHeights(-3, 1)).toHaveLength(0);
  });
});

describe('intervalo de fotogramas', () => {
  it('limita a 24 fps en móvil y 30 fps en escritorio', () => {
    expect(frameInterval(true)).toBeCloseTo(1000 / 24);
    expect(frameInterval(false)).toBeCloseTo(1000 / 30);
  });
});
