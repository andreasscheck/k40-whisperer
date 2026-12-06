/**
 * Schriften für Text-Objekte: mitgelieferte freie Schriften (OFL, über Fontsource) plus
 * vom Benutzer geladene TTF/OTF/WOFF-Dateien. Geladen wird erst bei Bedarf.
 */
import { parse, type Font } from 'opentype.js';
import robotoR from '@fontsource/roboto/files/roboto-latin-400-normal.woff?url';
import robotoB from '@fontsource/roboto/files/roboto-latin-700-normal.woff?url';
import loraR from '@fontsource/lora/files/lora-latin-400-normal.woff?url';
import loraB from '@fontsource/lora/files/lora-latin-700-normal.woff?url';
import dancingR from '@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff?url';
import dancingB from '@fontsource/dancing-script/files/dancing-script-latin-700-normal.woff?url';
import stencilR from '@fontsource/stardos-stencil/files/stardos-stencil-latin-400-normal.woff?url';
import stencilB from '@fontsource/stardos-stencil/files/stardos-stencil-latin-700-normal.woff?url';
import bebasR from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff?url';

interface FontFamily {
  name: string;
  regular: string | ArrayBuffer;
  bold?: string | ArrayBuffer;
}

const families: FontFamily[] = [
  { name: 'Roboto', regular: robotoR, bold: robotoB },
  { name: 'Lora (Serifen)', regular: loraR, bold: loraB },
  { name: 'Dancing Script (Schreibschrift)', regular: dancingR, bold: dancingB },
  { name: 'Stardos Stencil (Schablone)', regular: stencilR, bold: stencilB },
  { name: 'Bebas Neue (Versalien)', regular: bebasR },
];

export const DEFAULT_FONT = families[0].name;

export function fontNames(): string[] {
  return families.map((f) => f.name);
}

export function hasBold(name: string): boolean {
  return !!families.find((f) => f.name === name)?.bold;
}

const cache = new Map<string, Promise<Font>>();

export function loadFont(name: string, bold: boolean): Promise<Font> {
  const fam = families.find((f) => f.name === name) ?? families[0];
  const src = bold && fam.bold ? fam.bold : fam.regular;
  const key = `${fam.name}|${bold && !!fam.bold}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => parse(typeof src === 'string' ? await (await fetch(src)).arrayBuffer() : src))();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** Eigene Schriftdatei hinzufügen; liefert den Namen, unter dem sie auswählbar ist. */
export async function addFontFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let font: Font;
  try {
    font = parse(buf);
  } catch (e) {
    throw new Error(`Schrift „${file.name}“ kann nicht gelesen werden (TTF, OTF oder WOFF – kein WOFF2): ${(e as Error).message}`);
  }
  const full = (font.names as { fullName?: Record<string, string> }).fullName;
  let name = (full && (full.de ?? full.en ?? Object.values(full)[0])) || file.name.replace(/\.[^.]+$/, '');
  // gleichnamige mitgelieferte Schrift nicht überschreiben; eigene Datei erneut geladen -> ersetzen
  if (typeof families.find((f) => f.name === name)?.regular === 'string') name = `${name} (Datei)`;
  const existing = families.find((f) => f.name === name);
  if (existing) existing.regular = buf;
  else families.push({ name, regular: buf });
  cache.set(`${name}|false`, Promise.resolve(font));
  return name;
}
