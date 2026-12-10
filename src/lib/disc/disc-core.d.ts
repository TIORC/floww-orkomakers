// Tipos do núcleo DISC (disc-core.js). Mantenha em sincronia com o JS.

export type Fator = "D" | "I" | "S" | "C";
export type Pct = Record<Fator, number>;

export const K: Fator[];
export const WORDS: Record<Fator, { n: string[]; t: string[] }>;
export const CONTROL: string[];
export const CONTRA: string[][];
export const BASE: { w: string; f: Fator; t: boolean }[];
export const FACT: Record<string, { w: string; f: Fator; t: boolean }>;
export const T2: Record<Fator, string>[];
export const HEX: Record<Fator, string>;
export const COMBO: Record<string, string>;
export const DIMS: [string, string][];
export const BRIDGE: Record<string, string>;
export const MIN_REF: number;
export const SETORES_LISTA: string[];

export type InfoFator = {
  nome: string;
  perfil: string;
  fortes: string;
  atencao: string;
  motivadores: string;
  gestao: string;
  mod: Record<string, string>;
  up: string;
  down: string;
  [campo: string]: string | Record<string, string>;
};
export const F: Record<Fator, InfoFator>;

export type DevPlano = {
  titulo: string;
  comp: string[];
  m30: string;
  m60: string;
  m90: string;
  lider: string;
  ind: string;
};
export const DEV: Record<Fator, { up: DevPlano; down: DevPlano }>;

export type Sel = { sel: string[]; ms: number; firstMs: number; unmarks: number };
export type LinhaT2 = { row: number; seq: string[]; ms: number };

/** Respostas brutas de uma avaliação (formato de computeReport). */
export type DocDisc = {
  nome: string;
  empresa?: string;
  cargo: string;
  setor: string;
  attempts: number;
  finishedAt: string;
  p1: Sel;
  p2: Sel;
  t2: LinhaT2[];
  focus: { blurs: number; awayMs: number };
  totalMs: number;
  talentos: number;
  areaDesejada: string;
  fc?: { g: number; mais: Fator; menos: Fator; ms: number; rep: boolean }[];
};

export type Perfil = { p: Fator; s: Fator | null; nome: string };
export type Flag = { txt: string; lvl: "warn" | "bad" | "ok" };

export type Resultado = {
  s1: Set<string>;
  s2: Set<string>;
  c1: { raw: Pct; tens: Record<Fator, string[]> };
  listPct: Pct;
  ambPct: Pct;
  fcPct: Pct;
  fcStretch: Pct;
  t1Pct: Pct;
  t2Pct: Pct | null;
  conv: number | null;
  t2avg: number;
  t2Split: number | null;
  hasFC: boolean;
  finalPct: Pct;
  net: Pct;
  mais: Pct;
  menos: Pct;
  repCons: number | null;
  r: number;
  agreeTop: 0 | 1 | 2;
  fcAvg: number;
  flags: Flag[];
  conf: number;
  confLbl: "Alta" | "Moderada" | "Baixa";
  ctrl: string[];
  prof: Perfil;
  profA: Perfil;
  adequacao: number;
  gap: number;
  exig: number;
};

export function toPct(obj: Pct): Pct;
export function rankOf(pct: Pct): Fator[];
export function profileName(pct: Pct): Perfil;
export function pearson(a: number[], b: number[]): number;
export function dist(a: Pct, b: Pct): number;
export function mediaPct(lista: Pct[]): Pct | null;
export function assinatura(X: Resultado): {
  p: Fator;
  s: Fator | null;
  baixo: Fator;
  v: number;
  inten: string;
  vb: number;
  pct: Pct;
};
export function tensoesDe(X: Resultado): string[];
export function computeReport(d: DocDisc): Resultado;
export function decodeCode(code: string): DocDisc;
export function ehCandidatoTxt(t: string | null | undefined): boolean;
export function chaveSetor(t: string | null | undefined): string;
export function armadilhasLider(X: Resultado): [string, string][];
export function palavrasNat(d: DocDisc): Record<Fator, string[]>;
export function fmt(ms: number): string;
