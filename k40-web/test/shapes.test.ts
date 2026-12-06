import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'opentype.js';
import { capHeightRatio, layoutText } from '../src/core/text';
import { flattenPath } from '../src/core/pathFlatten';
import { DEFAULT_JOB, buildJob, rasterToEcoords } from '../src/core/job';
import { simulateEgv } from '../src/core/egvSim';
import { defaultShape, formatPoints, normalizePoints, parsePoints, shapeOutline, testLayout, type TestShape } from '../src/core/shapes';
import { composeExtras, composeVectors, unionBox, type Item } from '../src/io/layout';

const fakeItem = (id: number, x: number, y: number, w: number, h: number, extra: Partial<Item> = {}): Item =>
  ({ id, name: 'x', x, y, version: 1, design: { name: 'x', widthMm: w, heightMm: h, cut: [], engrave: [], hasRaster: false, preview: null, warnings: [] }, ...extra }) as unknown as Item;

describe('Formen', () => {
  it('Polylinie: Größe, geschlossen, Punkte als Text', () => {
    const o = shapeOutline({ kind: 'polyline', points: [[0, 10], [5, 0], [20, 4]], closed: true, op: 'cut' });
    expect([o.w, o.h]).toEqual([20, 10]);
    const [pl] = flattenPath(o.d);
    expect(pl.length).toBe(4);
    expect(pl[0]).toEqual(pl[3]);
    const n = normalizePoints([[10, 12], [15, 7.5]]);
    expect(n).toEqual({ points: [[0, 4.5], [5, 0]], dx: 10, dy: 7.5 });
    expect(formatPoints(n.points)).toBe('0; 4,5\n5; 0');
    expect(parsePoints('0; 4,5\n5 0\n1.5,2\n\n')).toEqual([[0, 4.5], [5, 0], [1.5, 2]]);
    expect(() => parsePoints('1;2;3')).toThrow();
  });

  it('Vieleck liegt im Rahmen und ist geschlossen', () => {
    const o = shapeOutline({ kind: 'polygon', n: 6, d: 30, op: 'cut' });
    expect(o.h).toBeCloseTo(30);
    expect(o.w).toBeCloseTo(30 * Math.cos(Math.PI / 6));
    const [pl] = flattenPath(o.d);
    expect(pl.length).toBe(7);
    expect(pl[0]).toEqual(pl[6]);
  });

  it('Testmuster: Geschwindigkeiten linear verteilt', () => {
    const t = { ...defaultShape('test'), count: 5, vMin: 100, vMax: 300 } as TestShape;
    const { fields, w } = testLayout(t);
    expect(fields.map((f) => f.feed)).toEqual([100, 150, 200, 250, 300]);
    expect(w).toBe(5 * 10 + 4 * 3);
  });
});

describe('Mehrere Objekte', () => {
  it('Vektoren werden relativ zum Auftragsursprung verschoben', () => {
    const a = fakeItem(1, 50, 20, 10, 10);
    a.design.cut = [[[0, 0], [10, 0]]];
    const b = fakeItem(2, 10, 40, 5, 5);
    b.design.engrave = [[[0, 0], [5, 5]]];
    const box = unionBox([a, b])!;
    expect(box).toEqual({ x: 10, y: 20, w: 50, h: 25 });
    const v = composeVectors([a, b], box.x, box.y);
    expect(v.cut[0][0]).toEqual([40, 0]);
    expect(v.engrave[0][1]).toEqual([5, 25]);
  });

  it('Testfelder: eigene Geschwindigkeit, Rasterversatz auf Zeilenraster', () => {
    const t = { ...defaultShape('test'), count: 2, vMin: 100, vMax: 200, size: 2.54, gap: 2.54, labels: false } as TestShape;
    const lay = testLayout(t);
    const it = fakeItem(1, 25.4, 12.7, lay.w, lay.h, { shape: t, fields: lay.fields });
    const ex = composeExtras([it], 0, 0, { scaleX: 1, scaleY: 1, rasterStepMils: 2 });
    expect(ex.map((e) => e.feed)).toEqual([100, 200]);
    const r0 = ex[0];
    if (r0.op !== 'raster') throw new Error('Raster erwartet');
    expect(r0.bits.width).toBe(100);
    expect(r0.bits.rows).toBe(50);
    expect([r0.bits.offsetX, r0.bits.offsetY]).toEqual([1000, 500]);
    const ec = rasterToEcoords(r0.bits);
    expect(ec[0]).toEqual([1, -0.5, 1]);

    const data = buildJob({ extra: ex }, { raster: true, engrave: false, cut: false }, DEFAULT_JOB);
    const sim = simulateEgv(data);
    const burn = sim.segments.filter((s) => s.laser);
    const xs = burn.flatMap((s) => [s.x0, s.x1]);
    expect(Math.min(...xs)).toBe(1000);
    expect(Math.max(...xs)).toBe(1300); // zweites Feld: 1000 + 100 + 100 Abstand + 100
    expect([sim.endX, sim.endY]).toEqual([0, 0]);
  });

  it('Vektor-Testfelder werden mit ihrer Geschwindigkeit geschnitten', () => {
    const t = { ...defaultShape('test'), mode: 'vector', count: 3, vMin: 5, vMax: 25, size: 10, gap: 2, labels: false } as TestShape;
    const lay = testLayout(t);
    const it = fakeItem(1, 0, 0, lay.w, lay.h, { shape: t, fields: lay.fields });
    const ex = composeExtras([it], 0, 0, { scaleX: 1, scaleY: 1, rasterStepMils: 2 });
    expect(ex.map((e) => [e.op, e.feed])).toEqual([
      ['engrave', 5],
      ['engrave', 15],
      ['engrave', 25],
    ]);
    // Testfelder tauchen nicht zusätzlich in den normalen Gravurpfaden auf
    it.design.engrave = lay.fields.map(() => [[0, 0], [1, 1]]);
    expect(composeVectors([it], 0, 0).engrave.length).toBe(0);
    const data = buildJob({ extra: ex }, { raster: false, engrave: true, cut: false }, DEFAULT_JOB);
    const speeds = new Set(simulateEgv(data).segments.filter((s) => s.laser).map((s) => s.speed));
    expect(speeds.size).toBe(3);
  });
});

describe('Text', () => {
  const font = parse(readFileSync('node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff').buffer as ArrayBuffer);
  const base = { height: 10, lineSpacing: 1.25, letterSpacing: 0, align: 'left' as const };

  it('Höhe der Großbuchstaben entspricht der Vorgabe', () => {
    const t = layoutText(font, { ...base, text: 'HEH' });
    expect(t.h).toBeCloseTo(10, 1);
    expect(t.w).toBeGreaterThan(15);
    expect(capHeightRatio(font)).toBeGreaterThan(0.6);
    const polys = flattenPath(t.d, [1, 0, 0, 1, t.ox, t.oy]);
    for (const p of polys)
      for (const [x, y] of p) {
        expect(x).toBeGreaterThanOrEqual(-1e-3);
        expect(y).toBeGreaterThanOrEqual(-1e-3);
        expect(y).toBeLessThanOrEqual(t.h + 1e-3);
      }
  });

  it('Mehrzeilig, Laufweite und Umlaute', () => {
    const one = layoutText(font, { ...base, text: 'ÄÖÜ' });
    const two = layoutText(font, { ...base, text: 'ÄÖÜ\nHH' });
    expect(two.h).toBeGreaterThan(one.h + 10);
    const spaced = layoutText(font, { ...base, text: 'HHH', letterSpacing: 2 });
    const plain = layoutText(font, { ...base, text: 'HHH' });
    expect(spaced.w - plain.w).toBeCloseTo(4, 1);
    expect(layoutText(font, { ...base, text: '   ' }).d).toBe('');
  });

  it('Ausrichtung innerhalb einer verfügbaren Breite', () => {
    const inkX = (t: ReturnType<typeof layoutText>) => {
      const xs = flattenPath(t.d, [1, 0, 0, 1, t.ox, t.oy]).flat().map((p) => p[0]);
      return [Math.min(...xs), Math.max(...xs)];
    };
    const l = layoutText(font, { ...base, text: 'HH', width: 80, align: 'left' });
    const c = layoutText(font, { ...base, text: 'HH', width: 80, align: 'center' });
    const r = layoutText(font, { ...base, text: 'HH', width: 80, align: 'right' });
    for (const t of [l, c, r]) {
      expect(t.w).toBeCloseTo(80, 3);
      expect(t.overflow).toBe(false);
    }
    const [l0] = inkX(l);
    const [c0, c1] = inkX(c);
    const [, r1] = inkX(r);
    expect(l0).toBeCloseTo(0, 3);
    expect(r1).toBeCloseTo(80, 3);
    expect((c0 + c1) / 2).toBeCloseTo(40, 3);
  });

  it('Zu lange Zeile: Überlänge melden oder verkleinern', () => {
    const long = { ...base, text: 'Charlotte', width: 30, align: 'center' as const };
    const over = layoutText(font, { ...long, fit: false });
    expect(over.overflow).toBe(true);
    expect(over.w).toBeGreaterThan(30);
    const fit = layoutText(font, { ...long, fit: true });
    expect(fit.overflow).toBe(false);
    expect(fit.height).toBeLessThan(10);
    expect(fit.w).toBeLessThanOrEqual(30 + 1e-3);
    // passt schon -> nicht vergrößern
    expect(layoutText(font, { ...base, text: 'Hi', width: 80, fit: true }).height).toBeCloseTo(10, 3);
  });
});
