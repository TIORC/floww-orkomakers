import { useEffect, useRef, useState } from "react";

import {
  BASE,
  CONTROL,
  HEX,
  K,
  SETORES_LISTA,
  T2,
  ehCandidatoTxt,
  type DocDisc,
  type Fator,
  type LinhaT2,
} from "@/lib/disc/disc-core";
import { codificarDoc } from "@/lib/disc/disc-codigo";
import { decodeCode } from "@/lib/disc/disc-core";
import { RelatorioDisc } from "@/components/disc/relatorio-disc";

// Diagnóstico DISC do candidato: duas listas de palavras, ordenação de 10 grupos e duas perguntas finais.
// Ao terminar, o candidato copia um código e envia ao RH, que gera o relatório (ver /relatorio-disc).
// Regras de cálculo: src/lib/disc/disc-core.js. Não altere as palavras aqui sem revisar o núcleo.

type Etapa = "intro" | "lista" | "ordem" | "final" | "fim";
type Parte = { sel: string[]; ms: number; firstMs: number; unmarks: number };

const TITULOS_LISTA = [
  {
    titulo: "Eu sou…",
    sub: "Marque todas as palavras que descrevem como você realmente é, no trabalho e fora dele.",
  },
  {
    titulo: "O meu ambiente de trabalho espera que eu seja…",
    sub: "Agora pense na sua função: marque tudo o que a empresa, a liderança e o cargo esperam de você, mesmo que não seja o seu jeito natural.",
  },
];

const MINIMO_MARCADAS = 5;
const SETOR_CANDIDATO = "Processo seletivo";

function embaralhar<T>(lista: readonly T[]): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

// Etapa 1 inclui as palavras de controle; a etapa 2 (ambiente) usa só as 40 palavras base.
const POOL_LISTA: string[][] = [[...BASE.map((a) => a.w), ...CONTROL], BASE.map((a) => a.w)];

function Barra() {
  return (
    <div className="mb-6 flex h-2 max-w-xs overflow-hidden rounded" aria-hidden="true">
      {K.map((k) => (
        <span key={k} className="flex-1" style={{ background: HEX[k] }} />
      ))}
    </div>
  );
}

// Nome vem da inscrição. Empresa, cargo e setor não são pedidos ao candidato: o setor fica fixo
// em "Processo seletivo", que é o que faz o teste usar as perguntas e opções de candidato.
// Ao concluir, o código é salvo na inscrição (salvarResultado). Se falhar, o candidato fica na última tela e pode tentar de novo.
// aoFinalizar: chamado no fim, quando o candidato quer voltar ao formulário para enviar a candidatura.
export default function TesteDisc({
  nomeCandidato,
  salvarResultado,
  aoFinalizar,
}: {
  nomeCandidato: string;
  salvarResultado: (codigo: string) => Promise<void>;
  aoFinalizar?: (codigo: string) => void;
}) {
  const nome = nomeCandidato.trim();
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState("");
  const [etapa, setEtapa] = useState<Etapa>("intro");
  const [parteIdx, setParteIdx] = useState(0);
  const [itens, setItens] = useState<string[]>([]);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [partes, setPartes] = useState<Parte[]>([]);
  const [t2Idx, setT2Idx] = useState(0);
  const [t2Seq, setT2Seq] = useState<Fator[]>([]);
  const [t2Ordem, setT2Ordem] = useState<Fator[]>([]);
  const [t2Linhas, setT2Linhas] = useState<LinhaT2[]>([]);
  const [talentos, setTalentos] = useState(0);
  const [area, setArea] = useState("");
  const [codigo, setCodigo] = useState("");
  const tempo = useRef({ t0: 0, inicio: 0, primeiro: null as number | null, desmarques: 0 });
  const foco = useRef({ blurs: 0, awayMs: 0, awaySince: null as number | null });

  const ativo = etapa !== "intro" && etapa !== "fim";

  // Monitora saídas da página e bloqueia copiar/recortar enquanto a avaliação está em curso.
  useEffect(() => {
    if (!ativo) return;
    const sai = () => {
      if (foco.current.awaySince !== null) return;
      foco.current.blurs++;
      foco.current.awaySince = performance.now();
    };
    const volta = () => {
      if (foco.current.awaySince === null) return;
      foco.current.awayMs += performance.now() - foco.current.awaySince;
      foco.current.awaySince = null;
    };
    const visibilidade = () => (document.hidden ? sai() : volta());
    const bloqueia = (e: Event) => e.preventDefault();
    const eventos = ["copy", "cut", "contextmenu"] as const;
    document.addEventListener("visibilitychange", visibilidade);
    window.addEventListener("blur", sai);
    window.addEventListener("focus", volta);
    eventos.forEach((ev) => document.addEventListener(ev, bloqueia));
    return () => {
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("blur", sai);
      window.removeEventListener("focus", volta);
      eventos.forEach((ev) => document.removeEventListener(ev, bloqueia));
    };
  }, [ativo]);

  function comecarParte(i: number) {
    setItens(embaralhar(POOL_LISTA[i] ?? []));
    setMarcadas([]);
    setParteIdx(i);
    tempo.current = { ...tempo.current, inicio: performance.now(), primeiro: null, desmarques: 0 };
    setEtapa("lista");
  }

  function iniciar() {
    tempo.current = { t0: performance.now(), inicio: 0, primeiro: null, desmarques: 0 };
    foco.current = { blurs: 0, awayMs: 0, awaySince: null };
    setPartes([]);
    comecarParte(0);
  }

  function alternar(palavra: string) {
    if (marcadas.includes(palavra)) {
      setMarcadas((m) => m.filter((x) => x !== palavra));
      tempo.current.desmarques++;
    } else {
      setMarcadas((m) => [...m, palavra]);
      if (tempo.current.primeiro === null) tempo.current.primeiro = performance.now();
    }
  }

  function continuarLista() {
    const t = tempo.current;
    const fim = performance.now();
    const parte: Parte = {
      sel: marcadas,
      ms: Math.round(fim - t.inicio),
      firstMs: Math.round((t.primeiro ?? fim) - t.inicio),
      unmarks: t.desmarques,
    };
    setPartes([...partes, parte]);
    if (parteIdx === 0) comecarParte(1);
    else comecarOrdem();
  }

  function comecarOrdem() {
    setT2Idx(0);
    setT2Linhas([]);
    setT2Seq([]);
    setT2Ordem(embaralhar(K));
    tempo.current.inicio = performance.now();
    setEtapa("ordem");
  }

  // Toque para colocar o grupo na próxima posição; tocar de novo num grupo já marcado tira o número dele.
  function tocarGrupo(f: Fator) {
    if (t2Seq.includes(f)) {
      setT2Seq(t2Seq.filter((x) => x !== f));
      return;
    }
    setT2Seq([...t2Seq, f]);
  }

  function proximaOrdem() {
    const linha: LinhaT2 = {
      row: t2Idx,
      seq: t2Seq,
      ms: Math.round(performance.now() - tempo.current.inicio),
    };
    setT2Linhas([...t2Linhas, linha]);
    const proxima = t2Idx + 1;
    if (proxima < T2.length) {
      setT2Idx(proxima);
      setT2Seq([]);
      setT2Ordem(embaralhar(K));
      tempo.current.inicio = performance.now();
    } else {
      setEtapa("final");
    }
  }

  async function concluir() {
    if (salvando) return;
    const f = foco.current;
    const agora = performance.now();
    const doc: DocDisc = {
      nome,
      empresa: "",
      cargo: "",
      setor: SETOR_CANDIDATO,
      attempts: 1,
      finishedAt: new Date().toISOString(),
      p1: partes[0] ?? { sel: [], ms: 0, firstMs: 0, unmarks: 0 },
      p2: partes[1] ?? { sel: [], ms: 0, firstMs: 0, unmarks: 0 },
      t2: t2Linhas,
      focus: {
        blurs: f.blurs,
        awayMs: Math.round(f.awayMs + (f.awaySince !== null ? agora - f.awaySince : 0)),
      },
      totalMs: Math.round(agora - tempo.current.t0),
      talentos,
      areaDesejada: area,
    };
    const codigoGerado = codificarDoc(doc);
    setSalvando(true);
    setErroSalvar("");
    try {
      await salvarResultado(codigoGerado);
      setCodigo(codigoGerado);
      setEtapa("fim");
    } catch (erro) {
      setErroSalvar(erro instanceof Error ? erro.message : "Não foi possível salvar a sua avaliação. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  const candidato = ehCandidatoTxt(SETOR_CANDIDATO);
  const opcoesArea = candidato
    ? SETORES_LISTA.filter((s) => s !== "Processo seletivo")
    : ["Quero continuar na minha área", ...SETORES_LISTA.filter((s) => s !== "Processo seletivo")];

  if (etapa === "intro") {
    return (
      <div className="grid gap-4 p-6 sm:p-8">
        <Barra />
        <h1 className="font-display text-3xl font-bold">Diagnóstico comportamental</h1>
        <p className="text-slate-700">
          São três etapas curtas, em torno de 10 a 15 minutos no total. Responda de uma vez só, sem interrupções: se a
          página for recarregada, você recomeça. Reserve um momento tranquilo e sem interrupções.
        </p>
        <p className="text-sm text-slate-600">
          Não existe resposta certa nem perfil melhor. Responda pensando em como você é de verdade, não em como
          gostaria de ser. A primeira impressão costuma ser a mais precisa. Depois de avançar não é possível voltar.
        </p>
        <label className="grid gap-1 sm:max-w-xl">
          <span className="text-sm font-semibold">Nome completo</span>
          <input
            type="text"
            value={nome}
            readOnly
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-3 text-slate-700"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-40"
            disabled={nome.length < 3}
            onClick={iniciar}
          >
            Começar
          </button>
        </div>
      </div>
    );
  }

  if (etapa === "lista") {
    const info = TITULOS_LISTA[parteIdx];
    const n = marcadas.length;
    return (
      <div className="grid gap-4 p-6 sm:p-8">
        <p className="text-sm text-slate-600">
          Etapa <b>{parteIdx + 1}</b> de 3
        </p>
        <div className="h-1 max-w-xs overflow-hidden rounded bg-slate-200">
          <div className="h-full bg-slate-900" style={{ width: `${parteIdx === 0 ? 5 : 35}%` }} />
        </div>
        <h2 className="font-display text-2xl font-bold">{info?.titulo}</h2>
        <p className="text-slate-600">{info?.sub}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={info?.titulo}>
          {itens.map((palavra) => {
            const on = marcadas.includes(palavra);
            return (
              <button
                key={palavra}
                type="button"
                aria-pressed={on}
                onClick={() => alternar(palavra)}
                className={`rounded-full border-2 px-4 py-2 text-base transition ${
                  on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white hover:border-slate-400"
                }`}
              >
                {palavra}
              </button>
            );
          })}
        </div>
        <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-slate-200 bg-white py-3">
          <div>
            <div className="font-semibold">
              {n} {n === 1 ? "marcada" : "marcadas"}
            </div>
            <div className="text-sm text-slate-500">Marque no mínimo 5. O mais comum é entre 10 e 25.</div>
          </div>
          <button
            type="button"
            className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-40"
            disabled={n < MINIMO_MARCADAS}
            onClick={continuarLista}
          >
            Continuar
          </button>
        </div>
      </div>
    );
  }

  if (etapa === "ordem") {
    return (
      <div className="grid gap-4 p-6 sm:p-8">
        <p className="text-sm text-slate-600">
          Etapa <b>3</b> de 3 · pergunta <b>{t2Idx + 1}</b> de {T2.length}
        </p>
        <div className="h-1 max-w-xs overflow-hidden rounded bg-slate-200">
          <div className="h-full bg-slate-900" style={{ width: `${65 + (t2Idx / T2.length) * 35}%` }} />
        </div>
        <h2 className="font-display text-2xl font-bold">
          Ordene os quatro grupos, do que mais parece com você para o que menos parece
        </h2>
        <p className="text-slate-600">
          Toque primeiro no grupo que mais combina com você. Depois no segundo, no terceiro e, por último, no que menos
          combina. Todos os quatro precisam ser tocados.
        </p>
        <div className="grid max-w-2xl gap-3">
          {t2Ordem.map((f) => {
            const pos = t2Seq.indexOf(f);
            const marcado = pos >= 0;
            return (
              <button
                key={f}
                type="button"
                onClick={() => tocarGrupo(f)}
                aria-pressed={marcado}
                className={`flex items-center gap-4 rounded-xl border-2 bg-white p-4 text-left text-base transition ${
                  marcado ? "border-slate-900" : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full border-2 font-semibold ${
                    marcado ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 text-slate-400"
                  }`}
                >
                  {marcado ? 4 - pos : "–"}
                </span>
                <span>{T2[t2Idx]?.[f]}</span>
              </button>
            );
          })}
        </div>
        <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-slate-200 bg-white py-3">
          <button
            type="button"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            onClick={() => setT2Seq([])}
          >
            Refazer esta pergunta
          </button>
          <button
            type="button"
            className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-40"
            disabled={t2Seq.length < 4}
            onClick={proximaOrdem}
          >
            {t2Idx === T2.length - 1 ? "Concluir a ordenação" : "Próxima pergunta"}
          </button>
        </div>
      </div>
    );
  }

  if (etapa === "final") {
    return (
      <div className="grid gap-6 p-6 sm:p-8">
        <p className="text-sm text-slate-600">Para finalizar</p>
        <h2 className="font-display text-2xl font-bold">Duas últimas perguntas</h2>
        <fieldset className="grid gap-3">
          <legend className="font-semibold">
            {candidato
              ? "O quanto o seu trabalho atual, ou o último, usa aquilo que você faz de melhor?"
              : "O quanto o seu trabalho hoje usa aquilo que você faz de melhor?"}
          </legend>
          <div className="flex gap-2" role="group">
            {[1, 2, 3, 4, 5].map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={talentos === v}
                onClick={() => setTalentos(v)}
                className={`flex-1 rounded-xl border-2 py-4 text-lg font-semibold transition ${
                  talentos === v ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-sm text-slate-500">
            <span>Quase nada</span>
            <span>Totalmente</span>
          </div>
        </fieldset>
        <label className="grid gap-2">
          <span className="font-semibold">
            {candidato
              ? "Em qual área você gostaria de atuar?"
              : "Se pudesse escolher, em qual área você gostaria de atuar daqui a dois anos?"}
          </span>
          <select
            className="rounded-lg border border-slate-300 bg-white px-3 py-3"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          >
            <option value="">Selecione…</option>
            {opcoesArea.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            <option value="Ainda não sei">Ainda não sei</option>
          </select>
        </label>
        <div className="grid gap-2 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-500">Responda as duas para concluir.</span>
            <button
              type="button"
              className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-40"
              disabled={!(talentos > 0 && area) || salvando}
              onClick={concluir}
            >
              {salvando ? "Salvando..." : "Concluir avaliação"}
            </button>
          </div>
          {erroSalvar && <p role="alert" className="text-sm text-red-600">{erroSalvar}</p>}
        </div>
      </div>
    );
  }

  // etapa "fim": o resultado já está salvo na inscrição e não pode ser refeito.
  return (
    <div className="grid gap-6 p-6 sm:p-8">
      <Barra />
      <h1 className="font-display text-3xl font-bold">Avaliação concluída</h1>
      <p className="text-slate-700">
        Obrigado. As suas respostas foram registradas. Esta avaliação só pode ser feita uma vez, por isso não é possível
        refazê-la.
      </p>
      <RelatorioDisc doc={decodeCode(codigo)} visaoCandidato />
      {aoFinalizar && (
        <div className="flex justify-center">
          <button type="button" className="rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-500" onClick={() => aoFinalizar(codigo)}>
            Encerrar e Enviar a candidatura!
          </button>
        </div>
      )}
    </div>
  );
}

