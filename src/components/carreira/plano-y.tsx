import { useLayoutEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { PlanoCarreira } from "@/lib/planos-carreira";

type Ramo = keyof PlanoCarreira;

// Geometria em pixels. Os níveis ficam ao lado da diagonal (espinha), nunca sobre ela.
const PASSO = 52; // altura da caixa + espaço entre caixas
const CAIXA_ALTURA = 40;
const CAIXA_LARGURA = 192;
const TOPO = 100; // onde começam os galhos; abaixo dos títulos, com folga para a espessura do traço (72 px)
const FOLGA = 36; // espaço entre a última caixa e a linha de decisão, e entre a linha e a base
const AFASTAMENTO_TOPO = 170; // a espinha começa esse tanto à esquerda/direita do centro
const FOLGA_LINHA = 12; // distância entre a caixa e a linha

// Cores opacas para a linha não aparecer através das caixas.
const ESTILO = {
  especialista: { caixa: "border-indigo-300/50 bg-[#1c2650]", titulo: "Conhecimento Técnico", tituloCor: "text-purple-300" },
  generalista: { caixa: "border-emerald-300/50 bg-[#0f3a33]", titulo: "Gestão de pessoas", tituloCor: "text-emerald-300" },
  base: { caixa: "border-amber-300/50 bg-[#33301c]" },
} as const;

type Geometria = {
  altura: number;
  jx: number;
  yj: number; // linha de decisão (ponto de junção)
  yBase: number; // topo da coluna compartilhada
  espinhaEsq: { x1: number; y1: number };
  espinhaDir: { x1: number; y1: number };
  xEsq: (y: number) => number;
  xDir: (y: number) => number;
};

function calcularGeometria(largura: number, nEsq: number, nDir: number, nBase: number): Geometria {
  const jx = largura / 2;
  const maxN = Math.max(nEsq, nDir);
  const yj = TOPO + maxN * PASSO + FOLGA;
  const yBase = yj + FOLGA;
  const altura = yBase + nBase * PASSO + FOLGA;

  const xsEsq = jx - AFASTAMENTO_TOPO;
  const xsDir = jx + AFASTAMENTO_TOPO;
  // x da espinha em uma altura y: reta de (xs, TOPO) até (jx, yj)
  const xDe = (xs: number) => (y: number) => xs + ((jx - xs) * (y - TOPO)) / (yj - TOPO);

  return {
    altura,
    jx,
    yj,
    yBase,
    espinhaEsq: { x1: xsEsq, y1: TOPO },
    espinhaDir: { x1: xsDir, y1: TOPO },
    xEsq: xDe(xsEsq),
    xDir: xDe(xsDir),
  };
}

const centroDaLinha = (i: number) => TOPO + i * PASSO + CAIXA_ALTURA / 2;

// Plano de carreira em Y: galhos diagonais que convergem para a linha de poder de decisão,
// e abaixo dela uma coluna compartilhada. Os traços são amarelos.
export function PlanoYEditor({
  inicial,
  editavel,
  salvando,
  onSalvar,
}: {
  inicial: PlanoCarreira;
  editavel: boolean;
  salvando: boolean;
  onSalvar: (plano: PlanoCarreira) => void;
}) {
  const [plano, setPlano] = useState<PlanoCarreira>(inicial);
  const containerRef = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(768);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observador = new ResizeObserver(() => setLargura(container.clientWidth));
    observador.observe(container);
    setLargura(container.clientWidth);
    return () => observador.disconnect();
  }, []);

  const g = calcularGeometria(largura, plano.especialista.length, plano.generalista.length, plano.base.length);

  function alterar(ramo: Ramo, indice: number, valor: string) {
    setPlano((atual) => ({ ...atual, [ramo]: atual[ramo].map((v, i) => (i === indice ? valor : v)) }));
  }

  function adicionar(ramo: Ramo) {
    setPlano((atual) => ({ ...atual, [ramo]: [...atual[ramo], ""] }));
  }

  function remover(ramo: Ramo, indice: number) {
    setPlano((atual) => ({ ...atual, [ramo]: atual[ramo].filter((_, i) => i !== indice) }));
  }

  function caixa(ramo: Ramo, indice: number, valor: string, esquerda: number, topo: number) {
    const estilo = ESTILO[ramo];
    const rotulo = "titulo" in estilo ? estilo.titulo : "Base comum";
    return (
      <div
        key={`${ramo}-${indice}`}
        className="group absolute"
        style={{ left: esquerda, top: topo, width: CAIXA_LARGURA, height: CAIXA_ALTURA }}
      >
        <div
          className={`flex h-full w-full items-center justify-center rounded-md border px-3 text-center text-sm font-semibold text-white ${estilo.caixa}`}
        >
          {editavel ? (
            <input
              aria-label={`${rotulo}, nível ${indice + 1}`}
              value={valor}
              onChange={(e) => alterar(ramo, indice, e.target.value)}
              placeholder="Cargo"
              className="w-full bg-transparent text-center text-white outline-none placeholder:text-white/40"
            />
          ) : (
            <span>{valor || "—"}</span>
          )}
        </div>
        {editavel ? (
          <button
            type="button"
            title="Remover nível"
            onClick={() => remover(ramo, indice)}
            className="absolute -right-2 -top-2 hidden rounded-full bg-red-500 p-0.5 text-white group-hover:block"
          >
            <X className="size-3" aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }

  function botaoNivel(ramo: Ramo, esquerda: number, topo: number) {
    return (
      <button
        type="button"
        onClick={() => adicionar(ramo)}
        className="absolute inline-flex w-20 items-center justify-center gap-1 text-xs text-white/50 hover:text-amber-300"
        style={{ left: esquerda - 40, top: topo }}
      >
        <Plus className="size-3" aria-hidden /> nível
      </button>
    );
  }

  const linhaEsq = `M ${g.espinhaEsq.x1} ${g.espinhaEsq.y1} L ${g.jx} ${g.yj}`;
  const linhaDir = `M ${g.espinhaDir.x1} ${g.espinhaDir.y1} L ${g.jx} ${g.yj}`;
  const haste =
    plano.base.length > 0
      ? `M ${g.jx} ${g.yj} L ${g.jx} ${g.yBase + (plano.base.length - 1) * PASSO + CAIXA_ALTURA / 2}`
      : "";

  return (
    <div className="grid gap-4">
      <div ref={containerRef} className="relative mx-auto w-full max-w-3xl" style={{ height: g.altura }}>
        <svg className="pointer-events-none absolute left-0 top-0" width={largura} height={g.altura} aria-hidden>
          <g fill="none" stroke="#facc15" strokeWidth={72} strokeLinecap="round" strokeLinejoin="round">
            <path d={linhaEsq} />
            <path d={linhaDir} />
            <path d={haste} />
          </g>
        </svg>

        {/* Títulos dos galhos */}
        <p
          className={`absolute text-center text-sm font-semibold ${ESTILO.especialista.tituloCor}`}
          style={{ left: g.espinhaEsq.x1 - 150, width: 180, top: 6 }}
        >
          {ESTILO.especialista.titulo}
        </p>
        <p
          className={`absolute text-center text-sm font-semibold ${ESTILO.generalista.tituloCor}`}
          style={{ left: g.espinhaDir.x1 - 30, width: 180, top: 6 }}
        >
          {ESTILO.generalista.titulo}
        </p>

        {/* Galho técnico: caixas à esquerda da espinha */}
        {plano.especialista.map((valor, i) => {
          const y = centroDaLinha(i);
          const borda = g.xEsq(y) - FOLGA_LINHA;
          return caixa("especialista", i, valor, borda - CAIXA_LARGURA, TOPO + i * PASSO);
        })}
        {editavel ? botaoNivel("especialista", g.xEsq(TOPO + plano.especialista.length * PASSO) - FOLGA_LINHA - CAIXA_LARGURA / 2, TOPO + plano.especialista.length * PASSO) : null}

        {/* Galho gestão: caixas à direita da espinha */}
        {plano.generalista.map((valor, i) => {
          const y = centroDaLinha(i);
          const borda = g.xDir(y) + FOLGA_LINHA;
          return caixa("generalista", i, valor, borda, TOPO + i * PASSO);
        })}
        {editavel ? botaoNivel("generalista", g.xDir(TOPO + plano.generalista.length * PASSO) + FOLGA_LINHA + CAIXA_LARGURA / 2, TOPO + plano.generalista.length * PASSO) : null}

        {/* Linha de poder de decisão */}
        <div
          className="absolute inset-x-0 border-t-2 border-dashed border-white/80"
          style={{ top: g.yj }}
        />
        <span
          className="absolute right-0 bg-panel pl-3 text-sm font-semibold text-white/90"
          style={{ top: g.yj - 8 }}
        >
          Poder de decisão
        </span>

        {/* Coluna compartilhada: centralizada na haste */}
        {plano.base.map((valor, i) => caixa("base", i, valor, g.jx - CAIXA_LARGURA / 2, g.yBase + i * PASSO))}
        {editavel
          ? botaoNivel("base", g.jx, g.yBase + plano.base.length * PASSO)
          : null}
      </div>

      {editavel ? (
        <div className="flex justify-end">
          <Button type="button" disabled={salvando} onClick={() => onSalvar(plano)}>
            {salvando ? "Salvando..." : "Salvar plano"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
