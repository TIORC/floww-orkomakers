// Testes do DISC. As verificações 1 a 10 são as do arquivo original (disc-core.test.js), sem alteração de regra.
// Os demais testes cobrem o caminho completo: respostas → código → decodificação → relatório.
import { describe, expect, it } from "vitest";

import * as core from "./disc-core";
import { codificarDoc } from "./disc-codigo";
import type { DocDisc, Fator } from "./disc-core";

const K = core.K;

function monta(selD: number, selI: number, selS: number, selC: number, ordem: Fator[], extras: Partial<DocDisc> = {}): DocDisc {
  const pega = (f: Fator, n: number) => core.WORDS[f].n.slice(0, n);
  const sel = [...pega("D", selD), ...pega("I", selI), ...pega("S", selS), ...pega("C", selC)];
  return {
    nome: "Teste",
    empresa: "Orcoma",
    cargo: "Analista",
    setor: "Fiscal",
    attempts: 1,
    finishedAt: new Date().toISOString(),
    p1: { sel, ms: 180000, firstMs: 4000, unmarks: 1 },
    p2: { sel: [...pega("D", 3), ...pega("C", 6)], ms: 120000, firstMs: 3000, unmarks: 0 },
    t2: Array.from({ length: 10 }, (_, i) => ({ row: i, seq: ordem, ms: 12000 })),
    focus: { blurs: 0, awayMs: 0 },
    totalMs: 320000,
    talentos: 4,
    areaDesejada: "Qualidade",
    ...extras,
  };
}

const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe("DISC — verificações do núcleo (originais)", () => {
  it("1. percentuais somam exatamente 100 em 1000 combinações", () => {
    const piores: number[][] = [];
    for (let a = 1; a <= 10; a++)
      for (let b = 1; b <= 10; b++)
        for (let c = 1; c <= 10; c++) {
          const X = core.computeReport(monta(a, b, c, 11 - a, ["D", "I", "S", "C"]));
          const soma = K.reduce((s, k) => s + X.finalPct[k], 0);
          if (soma !== 100) piores.push([a, b, c, soma]);
        }
    expect(piores).toEqual([]);
  });

  it("2. quem marca só palavras de D e ordena D primeiro tem dominante D", () => {
    const execut = core.computeReport(monta(10, 2, 2, 2, ["D", "I", "S", "C"]));
    expect(execut.prof.p).toBe("D");
  });

  it("3. a etapa 2 não influencia o perfil final, mas influencia o ambiente", () => {
    const base = monta(8, 3, 3, 3, ["D", "I", "S", "C"]);
    const alt = copia(base);
    alt.p2.sel = core.WORDS.S.n.slice(0, 9);
    const r1 = core.computeReport(base);
    const r2 = core.computeReport(alt);
    expect(K.every((k) => r1.finalPct[k] === r2.finalPct[k])).toBe(true);
    expect(K.some((k) => r1.ambPct[k] !== r2.ambPct[k])).toBe(true);
  });

  it("4. dominantes diferentes com margem pequena geram alerta leve; com margem real, alerta grave", () => {
    const equil = core.computeReport(monta(7, 6, 6, 6, ["I", "D", "S", "C"]));
    const nitido = core.computeReport(monta(11, 1, 1, 1, ["S", "C", "I", "D"]));
    const fEquil = equil.flags.find((f) => /margem pequena/.test(f.txt));
    const fNitido = nitido.flags.find((f) => /dominantes diferentes/.test(f.txt));
    expect(fEquil && fEquil.lvl !== "bad").toBe(true);
    expect(fNitido && fNitido.lvl === "bad").toBe(true);
  });

  it("5. duas palavras de controle descontam pelo menos 25 pontos", () => {
    const limpo = monta(6, 4, 4, 4, ["D", "I", "S", "C"]);
    const comControle = copia(limpo);
    comControle.p1.sel = [...comControle.p1.sel, ...core.CONTROL.slice(0, 2)];
    const a = core.computeReport(limpo).conf;
    const b = core.computeReport(comControle).conf;
    expect(b).toBeLessThanOrEqual(a - 25);
  });

  it("6. etapa respondida em 20s desconta pelo menos 15 pontos", () => {
    const limpo = monta(6, 4, 4, 4, ["D", "I", "S", "C"]);
    const rapido = copia(limpo);
    rapido.p1.ms = 20000;
    expect(core.computeReport(rapido).conf).toBeLessThanOrEqual(core.computeReport(limpo).conf - 15);
  });

  it("7. os mesmos dados brutos produzem sempre o mesmo resultado", () => {
    const limpo = monta(6, 4, 4, 4, ["D", "I", "S", "C"]);
    const x1 = core.computeReport(limpo);
    const x2 = core.computeReport(limpo);
    expect(JSON.stringify(x1.finalPct)).toBe(JSON.stringify(x2.finalPct));
    expect(x1.conf).toBe(x2.conf);
  });

  it("8. fator de apoio aparece quando passa do limiar", () => {
    const comSec = core.computeReport(monta(10, 7, 2, 2, ["D", "I", "S", "C"]));
    expect(comSec.prof.s).not.toBeNull();
  });

  it("9. assinatura devolve dominante, fator mais fraco e intensidade", () => {
    const A = core.assinatura(core.computeReport(monta(6, 4, 4, 4, ["D", "I", "S", "C"])));
    expect(K).toContain(A.p);
    expect(K).toContain(A.baixo);
    expect(A.inten).toBeTruthy();
  });

  it("10. armadilhasLider devolve ao menos uma leitura", () => {
    const arm = core.armadilhasLider(core.computeReport(monta(6, 4, 4, 4, ["D", "I", "S", "C"])));
    expect(Array.isArray(arm)).toBe(true);
    expect(arm.length).toBeGreaterThanOrEqual(1);
  });
});

// PRNG determinístico para gerar muitas avaliações variadas sem flutuar entre execuções.
function gerador(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function docAleatorio(rnd: () => number): DocDisc {
  const todas = [...core.BASE.map((a) => a.w), ...core.CONTROL];
  const escolhe = (lista: string[]) => lista.filter(() => rnd() < 0.35);
  const ordem = (): Fator[] => {
    const a: Fator[] = [...K];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j] as Fator, a[i] as Fator];
    }
    return a;
  };
  return {
    nome: "Ana Beatriz Ção | teste",
    empresa: "Orcoma",
    cargo: "Analista Fiscal",
    setor: "Processo seletivo",
    attempts: 1,
    finishedAt: new Date().toISOString(),
    p1: { sel: escolhe(todas), ms: 60000 + Math.floor(rnd() * 200000), firstMs: 3000, unmarks: Math.floor(rnd() * 3) },
    p2: { sel: escolhe(core.BASE.map((a) => a.w)), ms: 60000 + Math.floor(rnd() * 200000), firstMs: 2000, unmarks: 0 },
    t2: Array.from({ length: 10 }, (_, i) => ({ row: i, seq: ordem(), ms: 5000 + Math.floor(rnd() * 20000) })),
    focus: { blurs: Math.floor(rnd() * 2), awayMs: Math.floor(rnd() * 5000) },
    totalMs: 400000,
    talentos: 1 + Math.floor(rnd() * 5),
    areaDesejada: "TI",
  };
}

describe("DISC — código do candidato (ida e volta)", () => {
  it("o código decodificado gera o mesmo resultado que as respostas originais, em 300 avaliações", () => {
    const rnd = gerador(20261209);
    for (let n = 0; n < 300; n++) {
      const doc = docAleatorio(rnd);
      const original = core.computeReport(doc);
      const volta = core.decodeCode(codificarDoc(doc));
      const recalculado = core.computeReport(volta);
      expect(recalculado.finalPct).toEqual(original.finalPct);
      expect(recalculado.ambPct).toEqual(original.ambPct);
      expect(recalculado.conf).toBe(original.conf);
      expect(recalculado.prof.nome).toBe(original.prof.nome);
      // o separador "|" do código é trocado por "/" no nome, por design
      expect(volta.nome).toBe(doc.nome.replace(/\|/g, "/"));
      expect(volta.areaDesejada).toBe(doc.areaDesejada);
      expect(volta.talentos).toBe(doc.talentos);
    }
  });

  it("preserva palavras de controle e a seleção exata da etapa 1", () => {
    const doc = monta(3, 3, 3, 3, ["D", "I", "S", "C"]);
    doc.p1.sel = [...doc.p1.sel, core.CONTROL[1] as string];
    const volta = core.decodeCode(codificarDoc(doc));
    expect([...volta.p1.sel].sort()).toEqual([...doc.p1.sel].sort());
  });

  it("recusa código adulterado ou de outro formato", () => {
    expect(() => core.decodeCode("não é um código")).toThrow();
    expect(() => core.decodeCode(btoa("9|x|y"))).toThrow();
  });

  it("recusa ordenação que não tem 10 perguntas", () => {
    const doc = monta(3, 3, 3, 3, ["D", "I", "S", "C"]);
    doc.t2 = doc.t2.slice(0, 9);
    expect(() => codificarDoc(doc)).toThrow();
  });
});
