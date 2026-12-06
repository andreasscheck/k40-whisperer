/**
 * Parametrische Grundformen (Rechteck, Kreis/Ellipse, Linie, Vieleck, Testmuster).
 * Reine Geometrie in mm, Ursprung = linke obere Ecke der Form, y nach unten.
 */
import { ellipsePath, rectPath, type Polyline } from './pathFlatten';

export type ShapeOp = 'cut' | 'engrave' | 'fill';

export interface RectShape {
  kind: 'rect';
  w: number;
  h: number;
  r: number;
  op: ShapeOp;
  /** Rahmen um ein anderes Objekt (target = Objekt-ID, null = alle übrigen Objekte) */
  frame?: { target: number | null; margin: number };
}
export interface EllipseShape {
  kind: 'ellipse';
  w: number;
  h: number;
  op: ShapeOp;
}
export interface PolylineShape {
  kind: 'polyline';
  /** Punkte in mm relativ zur linken oberen Ecke (normiert: kleinstes x/y = 0) */
  points: [number, number][];
  closed: boolean;
  op: ShapeOp;
}
export interface PolygonShape {
  kind: 'polygon';
  n: number;
  /** Umkreis-Durchmesser */
  d: number;
  op: ShapeOp;
}
export interface TestShape {
  kind: 'test';
  /** raster = gefüllte Felder (Raster-Gravur), vector = Quadrat-Konturen (Vektor-Gravur) */
  mode: 'raster' | 'vector';
  count: number;
  vMin: number;
  vMax: number;
  size: number;
  gap: number;
  labels: boolean;
}
export interface TextShape {
  kind: 'text';
  text: string;
  font: string;
  bold: boolean;
  /** Höhe der Großbuchstaben in mm */
  height: number;
  lineSpacing: number;
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  /** verfügbare Breite in mm (0 = so breit wie der Text) */
  width?: number;
  /** zu lange Zeilen auf die Breite verkleinern */
  fit?: boolean;
  op: ShapeOp;
}
export type Shape = RectShape | EllipseShape | PolylineShape | PolygonShape | TextShape | TestShape;
export type OutlineShape = Exclude<Shape, TestShape | TextShape>;

export const SHAPE_NAMES: Record<Shape['kind'], string> = {
  rect: 'Rechteck',
  ellipse: 'Kreis',
  polyline: 'Polylinie',
  polygon: 'Vieleck',
  text: 'Text',
  test: 'Testmuster',
};

export const TEST_SPEEDS = { raster: { vMin: 100, vMax: 300 }, vector: { vMin: 5, vMax: 25 } } as const;

export function defaultShape(kind: Shape['kind']): Shape {
  switch (kind) {
    case 'rect':
      return { kind, w: 40, h: 30, r: 0, op: 'cut' };
    case 'ellipse':
      return { kind, w: 30, h: 30, op: 'cut' };
    case 'polyline':
      return { kind, points: [[0, 20], [15, 0], [30, 20], [45, 0]], closed: false, op: 'cut' };
    case 'polygon':
      return { kind, n: 6, d: 30, op: 'cut' };
    case 'text':
      return { kind, text: 'Text', font: 'Roboto', bold: false, height: 10, lineSpacing: 1.25, letterSpacing: 0, align: 'left', width: 0, fit: true, op: 'fill' };
    case 'test':
      return { kind, mode: 'raster', count: 5, ...TEST_SPEEDS.raster, size: 10, gap: 3, labels: true };
  }
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Kontur als SVG-Pfad (lokale mm-Koordinaten) und Größe der Form. */
export function shapeOutline(s: OutlineShape): { d: string; w: number; h: number; closed: boolean } {
  switch (s.kind) {
    case 'rect':
      return { d: rectPath(0, 0, s.w, s.h, s.r, s.r), w: s.w, h: s.h, closed: true };
    case 'ellipse':
      return { d: ellipsePath(s.w / 2, s.h / 2, s.w / 2, s.h / 2), w: s.w, h: s.h, closed: true };
    case 'polyline': {
      const xs = s.points.map((p) => p[0]);
      const ys = s.points.map((p) => p[1]);
      const d = s.points.map(([x, y], i) => `${i ? 'L' : 'M'}${r6(x)} ${r6(y)}`).join('') + (s.closed ? 'Z' : '');
      return { d, w: r6(Math.max(...xs) - Math.min(...xs)), h: r6(Math.max(...ys) - Math.min(...ys)), closed: s.closed };
    }
    case 'polygon': {
      const R = s.d / 2;
      const pts: [number, number][] = [];
      for (let k = 0; k < s.n; k++) {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / s.n;
        pts.push([R * Math.cos(a), R * Math.sin(a)]);
      }
      const minX = Math.min(...pts.map((p) => p[0]));
      const minY = Math.min(...pts.map((p) => p[1]));
      const maxX = Math.max(...pts.map((p) => p[0]));
      const maxY = Math.max(...pts.map((p) => p[1]));
      const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r6(x - minX)} ${r6(y - minY)}`).join('') + 'Z';
      return { d, w: r6(maxX - minX), h: r6(maxY - minY), closed: true };
    }
  }
}

/** Punkte so verschieben, dass das kleinste x/y 0 ist; dx/dy = Verschiebung der Form auf dem Bett. */
export function normalizePoints(pts: [number, number][]): { points: [number, number][]; dx: number; dy: number } {
  const dx = Math.min(...pts.map((p) => p[0]));
  const dy = Math.min(...pts.map((p) => p[1]));
  return { points: pts.map(([x, y]) => [r6(x - dx), r6(y - dy)] as [number, number]), dx, dy };
}

/** Punkteliste als Text ("x; y" pro Zeile, Dezimalkomma) */
export function formatPoints(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${fmtNum2(x)}; ${fmtNum2(y)}`).join('\n');
}

/** Liest "x; y", "x y" oder "x,y" pro Zeile (Dezimalpunkt oder -komma). */
export function parsePoints(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let parts = line.includes(';') ? line.split(';') : line.split(/\s+/);
    if (parts.length === 1 && (line.match(/,/g) ?? []).length === 1) parts = line.split(',');
    if (parts.length !== 2) throw new Error(`Zeile „${line}“: bitte „x; y“ angeben.`);
    const [x, y] = parts.map((t) => parseFloat(t.trim().replace(',', '.')));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`Zeile „${line}“ ist keine Zahl.`);
    out.push([x, y]);
  }
  return out;
}

const fmtNum2 = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

export interface TestField {
  x: number;
  y: number;
  size: number;
  feed: number;
}

export const TEST_FONT_MM = 3;

/** Felder des Testmusters: eine Reihe Quadrate mit steigender Geschwindigkeit. */
export function testLayout(t: TestShape): { fields: TestField[]; w: number; h: number } {
  const fields: TestField[] = [];
  for (let i = 0; i < t.count; i++) {
    const v = t.count > 1 ? t.vMin + ((t.vMax - t.vMin) * i) / (t.count - 1) : t.vMin;
    fields.push({ x: i * (t.size + t.gap), y: 0, size: t.size, feed: Math.round(v * 10) / 10 });
  }
  const w = t.count * t.size + (t.count - 1) * t.gap;
  const h = t.size + (t.labels ? TEST_FONT_MM + 1.5 : 0);
  return { fields, w, h };
}

export function squarePoly(x: number, y: number, s: number): Polyline {
  return [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
    [x, y],
  ];
}

export const fmtNum = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
