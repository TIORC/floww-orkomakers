// Gera o código que o candidato envia ao RH. É o inverso de decodeCode (disc-core.js).
// Portado de diagnostico-disc.html (encodeDoc) sem alterar o formato: códigos antigos continuam legíveis.
import { BASE, CONTROL, T2, type DocDisc } from "./disc-core";

const L1: string[] = [...BASE.map((a) => a.w), ...CONTROL];
const L2: string[] = BASE.map((a) => a.w);

function bits(sel: string[], lista: string[]): string {
  let b = 0n;
  lista.forEach((w, i) => {
    if (sel.includes(w)) b |= 1n << BigInt(i);
  });
  return b.toString(36);
}

const limpa = (t: string | null | undefined) => String(t ?? "").replace(/[|]/g, "/");

export function codificarDoc(doc: DocDisc): string {
  if (doc.t2.length !== T2.length) throw new Error("A ordenação precisa ter 10 perguntas.");
  const partes = [
    "3",
    limpa(doc.nome),
    limpa(doc.empresa),
    limpa(doc.cargo),
    limpa(doc.setor),
    bits(doc.p1.sel, L1),
    bits(doc.p2.sel, L2),
    doc.t2.map((r) => r.seq.join("")).join(""),
    [
      doc.p1.ms,
      doc.p1.firstMs,
      doc.p1.unmarks,
      doc.p2.ms,
      doc.p2.firstMs,
      doc.p2.unmarks,
      doc.focus.blurs,
      doc.focus.awayMs,
      doc.totalMs,
    ].join(","),
    doc.t2.map((r) => r.ms).join(","),
    limpa(doc.areaDesejada),
    String(doc.talentos || 0),
  ];
  return btoa(unescape(encodeURIComponent(partes.join("|")))).replace(/=+$/, "");
}
