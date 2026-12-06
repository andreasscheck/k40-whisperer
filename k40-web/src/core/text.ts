/**
 * Textlayout: Zeichen einer Schrift (opentype.js) zu Umrisspfaden in mm.
 * Ursprung = linke obere Ecke (Tinte bzw. Textfeld), y nach unten.
 */
import { Path, type Font, type Glyph } from 'opentype.js';

export interface TextLayoutOptions {
  text: string;
  /** Höhe der Großbuchstaben in mm */
  height: number;
  /** Zeilenabstand als Vielfaches der Schriftgröße */
  lineSpacing: number;
  /** zusätzlicher Zeichenabstand in mm */
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  /** verfügbare Breite in mm (0/fehlt = so breit wie der Text); darin wird ausgerichtet */
  width?: number;
  /** zu lange Zeilen verkleinern, damit sie in die Breite passen */
  fit?: boolean;
}

export interface TextLayout {
  d: string;
  w: number;
  h: number;
  ox: number;
  oy: number;
  /** tatsächliche Versalhöhe in mm (kleiner als gewünscht, wenn verkleinert wurde) */
  height: number;
  /** Text ragt über die verfügbare Breite hinaus */
  overflow: boolean;
}

/** Verhältnis Versalhöhe / Geviert (für "Höhe in mm" = Höhe eines H) */
export function capHeightRatio(font: Font): number {
  const os2 = (font.tables as { os2?: { sCapHeight?: number } }).os2;
  if (os2?.sCapHeight && os2.sCapHeight > 0) return os2.sCapHeight / font.unitsPerEm;
  const h = font.charToGlyph('H').getBoundingBox();
  return h.y2 > 0 ? h.y2 / font.unitsPerEm : 0.7;
}

const EMPTY: TextLayout = { d: '', w: 0, h: 0, ox: 0, oy: 0, height: 0, overflow: false };

/** Zeile ab x = 0 setzen (Vorschub + Unterschneidung + Laufweite) */
function linePath(font: Font, gs: Glyph[], baseline: number, fontSize: number, letterSpacing: number, dx: number): Path {
  const scale = fontSize / font.unitsPerEm;
  const p = new Path();
  let x = dx;
  gs.forEach((g, i) => {
    p.extend(g.getPath(x, baseline, fontSize));
    x += (g.advanceWidth ?? 0) * scale;
    if (i < gs.length - 1) x += font.getKerningValue(g, gs[i + 1]) * scale + letterSpacing;
  });
  return p;
}

/**
 * Ausgerichtet wird nach der sichtbaren Tinte jeder Zeile (nicht nach dem Vorschub), damit z.B.
 * zentrierter Text auf einem Schild optisch mittig sitzt – auch bei Schreibschrift mit Schwüngen.
 */
export function layoutText(font: Font, o: TextLayoutOptions): TextLayout {
  const box = o.width && o.width > 0 ? o.width : 0;
  const glyphLines = o.text.replace(/\r/g, '').split('\n').map((line) => font.stringToGlyphs(line));
  const ratio = capHeightRatio(font);
  let height = o.height;
  const measure = (h: number) => {
    const fs = h / ratio;
    return glyphLines.map((gs, li) => {
      const bb = linePath(font, gs, li * fs * o.lineSpacing, fs, o.letterSpacing, 0).getBoundingBox();
      return Number.isFinite(bb.x1) && bb.x2 > bb.x1 ? { x1: bb.x1, w: bb.x2 - bb.x1 } : null;
    });
  };
  let ink = measure(height);
  if (box && o.fit) {
    // Laufweite macht die Breite nicht ganz proportional zur Höhe: einige Runden annähern
    for (let k = 0; k < 6; k++) {
      const maxW = Math.max(0, ...ink.map((m) => m?.w ?? 0));
      if (maxW <= box * 1.0005) break;
      height *= (box / maxW) * 0.9995;
      ink = measure(height);
    }
  }
  const fontSize = height / ratio;
  const maxW = Math.max(0, ...ink.map((m) => m?.w ?? 0));
  if (maxW <= 0) return EMPTY;
  const area = box || maxW;
  const all = new Path();
  glyphLines.forEach((gs, li) => {
    const m = ink[li];
    if (!m) return;
    const target = o.align === 'center' ? (area - m.w) / 2 : o.align === 'right' ? area - m.w : 0;
    all.extend(linePath(font, gs, li * fontSize * o.lineSpacing, fontSize, o.letterSpacing, target - m.x1));
  });
  const bb = all.getBoundingBox();
  if (!all.commands.length || !Number.isFinite(bb.x1) || bb.y2 - bb.y1 <= 0) return EMPTY;
  const x0 = Math.min(0, bb.x1);
  const x1 = Math.max(area, bb.x2);
  return {
    d: all.toPathData(4),
    w: x1 - x0,
    h: bb.y2 - bb.y1,
    ox: -x0,
    oy: -bb.y1,
    height,
    overflow: !!box && maxW > box + 1e-3,
  };
}
