import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RelatorioDisc } from "./relatorio-disc";
import { codificarDoc } from "@/lib/disc/disc-codigo";
import { BASE, CONTROL, decodeCode, type DocDisc, type Fator } from "@/lib/disc/disc-core";

const ORDENS: Fator[][] = [
  ["D", "I", "S", "C"],
  ["C", "S", "I", "D"],
  ["S", "D", "C", "I"],
  ["I", "C", "D", "S"],
];

function gerador(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Avaliações variadas e extremos (tudo marcado, o mínimo permitido), todas passando pelo código.
function casos(): DocDisc[] {
  const rnd = gerador(7);
  const todas = [...BASE.map((a) => a.w), ...CONTROL];
  const base = BASE.map((a) => a.w);
  const lista: DocDisc[] = [];
  for (let n = 0; n < 40; n++) {
    const p1 = todas.filter(() => rnd() < 0.3);
    const p2 = base.filter(() => rnd() < 0.3);
    lista.push({
      nome: `Pessoa ${n}`,
      cargo: "Cargo",
      setor: "Setor",
      attempts: 1,
      finishedAt: new Date().toISOString(),
      p1: { sel: p1.length >= 5 ? p1 : todas.slice(0, 5), ms: 60000 + n * 1000, firstMs: 3000, unmarks: n % 4 },
      p2: { sel: p2.length >= 5 ? p2 : base.slice(0, 5), ms: 90000, firstMs: 2000, unmarks: 0 },
      t2: Array.from({ length: 10 }, (_, i) => ({ row: i, seq: ORDENS[(n + i) % ORDENS.length] as Fator[], ms: 8000 })),
      focus: { blurs: n % 3, awayMs: n * 100 },
      totalMs: 300000,
      talentos: 1 + (n % 5),
      areaDesejada: "Qualidade",
    });
  }
  lista.push({ ...lista[0]!, p1: { sel: todas, ms: 200000, firstMs: 1000, unmarks: 0 }, p2: { sel: base, ms: 200000, firstMs: 1000, unmarks: 0 } });
  lista.push({ ...lista[0]!, p1: { sel: todas.slice(0, 5), ms: 10000, firstMs: 1000, unmarks: 9 }, p2: { sel: base.slice(0, 5), ms: 10000, firstMs: 1000, unmarks: 9 } });
  return lista;
}

describe("Relatório DISC — robustez", () => {
  it("renderiza sem erro para 42 avaliações variadas e extremas, todas lidas do código", () => {
    for (const doc of casos()) {
      const lido = decodeCode(codificarDoc(doc));
      const html = renderToStaticMarkup(<RelatorioDisc doc={lido} />);
      expect(html).toContain("Validade das respostas");
      expect(html).toContain("Plano de desenvolvimento");
      expect(html).not.toContain("NaN");
      expect(html).not.toContain("undefined");
    }
  });
});
