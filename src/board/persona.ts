import { SHAPE_IDS, type ShapeId } from "./shapes.generated";

/**
 * Official Grok Bot production palette (GrokBot_Colors_for Production, ver 02).
 * Order matches the shipped app's persona colour list so the same seed picks
 * the same hue family a guest would get inside Grok Bot.
 */
export const BRAND = {
  brown: "#97683D",
  red: "#FF263C",
  orange: "#FF6700",
  amber: "#FF9800",
  green: "#00C972",
  teal: "#00BCA6",
  blue: "#1084FE",
  purple: "#9159FE",
  pink: "#FF309B",
  grey: "#777777",
  white: "#FFFFFF",
  black: "#000000",
} as const;

export type BrandColor = keyof typeof BRAND;

export const PERSONA_COLORS = [
  "brown",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "grey",
] as const satisfies readonly BrandColor[];

export type PersonaColor = (typeof PERSONA_COLORS)[number];

export type Persona = {
  shape: ShapeId;
  color: PersonaColor;
  hex: string;
};

/* Deterministic selectors ported from the shipped Grok Bot 0.18 persona code
 * (b-nnett/grok-bot-0.18-reconstructed, onboarding character). A guest keeps
 * the same bot every time they show up on the wall. */

function fnv1a(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function mulberry(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 1831565813) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function colorIndex(seed: string): number {
  const mixed = (fnv1a(seed) ^ Math.imul(1, 2654435769)) >>> 0;
  return Math.floor(mulberry((mixed ^ 2654435769) >>> 0)() * PERSONA_COLORS.length);
}

function shapeIndex(seed: string): number {
  let hash = fnv1a(seed);
  hash = Math.imul(hash ^ (hash >>> 16), 73244475);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) % SHAPE_IDS.length;
}

export function normalizeSeed(seed: string): string {
  return seed.trim().toLowerCase();
}

export function personaFor(seed: string): Persona {
  const key = normalizeSeed(seed) || "guest";
  const color = PERSONA_COLORS[colorIndex(key)] ?? "blue";
  const shape = SHAPE_IDS[shapeIndex(key)] ?? "circle";
  return { shape, color, hex: BRAND[color] };
}
