import { useMemo } from "react";

import {
  BRIDGE,
  CONTROL,
  DEV,
  DIMS,
  F,
  FACT,
  HEX,
  K,
  computeReport,
  fmt,
  profileName,
  rankOf,
  type DocDisc,
  type Pct,
  type Resultado,
} from "@/lib/disc/disc-core";

// Relatório DISC para o RH. Portado de diagnostico-disc.html (reportHTML e devPlanHTML).
// Os números e textos vêm de src/lib/disc/disc-core.js; aqui só há apresentação.

function Donut({ pct, rotulo, sub }: { pct: Pct; rotulo: string; sub: string }) {
  const C = 2 * Math.PI * 70;
  let off = 0;
  return (
    <div className="relative size-44 shrink-0">
      <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Distribuição dos fatores">
        {K.map((k) => {
          const len = (pct[k] / 100) * C;
          const seg = (
            <circle
              key={k}
              cx="90"
              cy="90"
              r="70"
              fill="none"
              stroke={HEX[k]}
              strokeWidth="30"
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-off}
              transform="rotate(-90 90 90)"
            />
          );
          off += len;
          return seg;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="text-3xl leading-none">{rotulo}</strong>
        <span className="mt-1 text-xs text-slate-500">{sub}</span>
      </div>
    </div>
  );
}

const CARD = "rounded-2xl border border-slate-200 bg-white p-6";
const METRICA = "rounded-xl bg-slate-50 p-4";

// visaoCandidato: o candidato vê só o perfil natural. O que o ambiente de trabalho pede fica restrito ao RH.
export function RelatorioDisc({ doc, visaoCandidato = false }: { doc: DocDisc; visaoCandidato?: boolean }) {
  const X = useMemo(() => computeReport(doc), [doc]);
  const P = X.prof;
  const tens = [...K.flatMap((k) => X.c1.tens[k])];
  const data = doc.finishedAt ? new Date(doc.finishedAt).toLocaleDateString("pt-BR") : "";
  const cor = (lvl: "ok" | "warn" | "bad") => (lvl === "ok" ? "bg-emerald-50" : lvl === "bad" ? "bg-red-50" : "bg-amber-50");
  const confCor = X.conf >= 80 ? "ok" : X.conf >= 60 ? "warn" : "bad";

  const moves = K.map((k) => ({ k, d: X.ambPct[k] - X.finalPct[k] }))
    .filter((m) => Math.abs(m.d) >= 8)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));

  const energia: [("ok" | "warn" | "bad"), string] =
    X.adequacao >= 85
      ? ["ok", "Baixo esforço de adaptação: a pessoa tende a se sentir à vontade na função."]
      : X.adequacao >= 70
        ? ["warn", "Esforço moderado de adaptação: atende ao que é pedido, mas gasta energia em alguns pontos."]
        : [
            "bad",
            "Alto esforço de adaptação: o ambiente pede um comportamento bem diferente do natural. Há risco de desgaste, desmotivação ou queda de desempenho no médio prazo.",
          ];
  const exigTxt =
    X.exig > 1.3
      ? "Marcou bem mais palavras para o ambiente do que para si: percebe um nível de exigência alto."
      : X.exig < 0.75
        ? "Marcou menos palavras para o ambiente do que para si: percebe pouca clareza sobre o que se espera dela."
        : "A quantidade de expectativas percebidas é equilibrada em relação à autoimagem.";

  const recom =
    X.conf >= 80
      ? "O resultado pode ser usado com segurança como base para devolutiva e desenvolvimento."
      : X.conf >= 60
        ? "Use o resultado com cautela e confirme os pontos principais em conversa com a pessoa."
        : "Recomenda-se não usar este resultado para decisões. Converse com a pessoa e, se fizer sentido, libere uma nova aplicação.";

  return (
    <div className="grid gap-6">
      <div className={CARD}>
        <div className="mb-4 flex h-2 max-w-xs overflow-hidden rounded" aria-hidden="true">
          {K.map((k) => (
            <span key={k} className="flex-1" style={{ background: HEX[k] }} />
          ))}
        </div>
        <p className="text-sm text-slate-500">
          {doc.nome}
          {doc.cargo ? `, ${doc.cargo}` : ""}
          {doc.setor ? ` – ${doc.setor}` : ""}
          {data ? ` · ${data}` : ""}
        </p>
        <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-center">
          <Donut pct={X.finalPct} rotulo={`${P.p}${P.s ?? ""}`} sub={`${X.finalPct[P.p]}% ${F[P.p].nome}`} />
          <div>
            <h1 className="font-display text-4xl font-bold">{P.nome}</h1>
            <p className="mt-2 text-slate-700">
              Perfil dominante em <b>{F[P.p].nome}</b> ({X.finalPct[P.p]}%)
              {P.s ? (
                <>
                  , com apoio de <b>{F[P.s].nome}</b> ({X.finalPct[P.s]}%)
                </>
              ) : null}
              .
            </p>
            <span className={`mt-2 inline-block rounded-full px-3 py-1 text-sm ${cor(confCor)}`}>
              Confiabilidade {X.confLbl.toLowerCase()} · {X.conf}%
            </span>
          </div>
        </div>
      </div>

      <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Distribuição dos fatores</h2>
        <p className="mt-1 text-sm text-slate-600">
          O perfil natural é o equilíbrio entre o teste das palavras e o teste de ordenação.
          {!visaoCandidato && " O perfil exigido vem da etapa sobre o ambiente."}
        </p>
        <div className="mt-4 grid gap-4">
          {K.map((k) => (
            <div key={k} className="grid gap-2 sm:grid-cols-[9rem_1fr] sm:items-center">
              <div>
                <div className="font-semibold">{F[k].nome}</div>
                <div className="text-xs text-slate-500">{F[k].perfil}</div>
              </div>
              <div className="grid gap-1">
                <Trilha valor={X.finalPct[k]} cor={HEX[k]} />
                {!visaoCandidato && <Trilha valor={X.ambPct[k]} cor={HEX[k]} leve />}
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Natural {X.finalPct[k]}%</span>
                  {!visaoCandidato && <span>Ambiente {X.ambPct[k]}%</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-slate-500">
          <span>Perfil natural</span>
          {!visaoCandidato && <span className="opacity-60">Perfil exigido pelo ambiente</span>}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2 pr-3 font-semibold">Fator</th>
                <th className="py-2 pr-3 font-semibold">Lista de palavras</th>
                <th className="py-2 pr-3 font-semibold">Ordenação</th>
                <th className="py-2 pr-3 font-semibold">Natural final</th>
                {!visaoCandidato && <th className="py-2 pr-3 font-semibold">Ambiente</th>}
              </tr>
            </thead>
            <tbody>
              {K.map((k) => (
                <tr key={k} className="border-b">
                  <td className="py-2 pr-3">{F[k].nome}</td>
                  <td className="py-2 pr-3">{X.listPct[k]}%</td>
                  <td className="py-2 pr-3">{X.t2Pct ? `${X.t2Pct[k]}%` : "–"}</td>
                  <td className="py-2 pr-3">
                    <b>{X.finalPct[k]}%</b>
                  </td>
                  {!visaoCandidato && <td className="py-2 pr-3">{X.ambPct[k]}%</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {X.t2Pct && <ComparativoTestes X={X} />}

      <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Como a pessoa atua</h2>
        <div className="mt-4 grid gap-4">
          {DIMS.map(([k, rotulo]) => {
            let t = textoFator(P.p, k);
            if (P.s) t += ` Com ${F[P.s].nome.toLowerCase()} como fator de apoio, ${F[P.s].mod[k] ?? ""}.`;
            if (k === "pressao" && tens.length)
              t += ` A própria pessoa se reconheceu como: ${tens.map((w) => w.toLowerCase()).join(", ")}.`;
            return (
              <div key={k} className="border-l-4 pl-4" style={{ borderColor: HEX[P.p] }}>
                <h3 className="font-semibold">{rotulo}</h3>
                <p className="text-slate-700">{t}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className={CARD}>
        <div className="grid gap-4 md:grid-cols-2">
          <Caixa titulo="Pontos fortes" texto={`${F[P.p].fortes}${P.s ? " " + F[P.s].fortes : ""}`} />
          <Caixa titulo="Pontos de atenção" texto={F[P.p].atencao} />
          <Caixa titulo="O que motiva" texto={F[P.p].motivadores} />
          <Caixa titulo="Como gerir melhor" texto={F[P.p].gestao} />
        </div>
        <h3 className="mt-6 font-semibold">Palavras que escolheu para si</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {doc.p1.sel
            .filter((w) => FACT[w])
            .map((w) => (
              <span key={w} className="rounded-full border px-3 py-1 text-sm">
                {w}
              </span>
            ))}
        </div>
      </section>

      {!visaoCandidato && <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Adaptação ao ambiente</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Metrica valor={`${X.adequacao}%`} rotulo="Adequação entre perfil natural e exigido" />
          <Metrica valor={`${Math.round(X.gap)} pts`} rotulo="Distância de adaptação" />
          <Metrica valor={`${X.exig.toFixed(2)}×`} rotulo="Exigência percebida" />
        </div>
        <p className={`mt-4 rounded-lg p-3 ${cor(energia[0])}`}>{energia[1]}</p>
        <p className="mt-3 text-slate-700">{exigTxt}</p>
        <h3 className="mt-4 font-semibold">O que o ambiente pede de diferente</h3>
        {moves.length ? (
          <ul className="mt-2 list-disc pl-5 text-slate-700">
            {moves.map((m) => (
              <li key={m.k}>
                <b>
                  {F[m.k].nome} {m.d > 0 ? "+" : ""}
                  {m.d} pontos:
                </b>{" "}
                o ambiente pede {m.d > 0 ? F[m.k].up : F[m.k].down}.
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-slate-700">O ambiente pede praticamente o mesmo comportamento que é natural para a pessoa.</p>
        )}
      </section>}

      <PlanoDesenvolvimento X={X} visaoCandidato={visaoCandidato} />

      <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Validade das respostas</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Metrica valor={`${X.conf}%`} rotulo={`Índice de confiabilidade (${X.confLbl.toLowerCase()})`} />
          <Metrica
            valor={fmt(doc.totalMs)}
            rotulo={`Tempo total · etapa 1 ${fmt(doc.p1.ms)} · etapa 2 ${fmt(doc.p2.ms)}`}
          />
          <Metrica valor={X.t2avg ? `${(X.t2avg / 1000).toFixed(1)}s` : "–"} rotulo="Tempo médio por pergunta de ordenação" />
          <Metrica valor={X.t2Split === null ? "–" : `${X.t2Split}%`} rotulo="Consistência interna do teste de ordenação" />
          <Metrica valor={`${X.ctrl.length} de ${CONTROL.length}`} rotulo="Palavras de controle marcadas" />
          <Metrica valor={X.conv === null ? "–" : `${X.conv}%`} rotulo="Convergência entre os dois testes" />
          <Metrica
            valor={`${doc.focus.blurs}`}
            rotulo={`Saídas da página · ${fmt(doc.focus.awayMs)} fora`}
          />
        </div>
        <div className="mt-4 grid gap-2">
          {X.flags.length ? (
            X.flags.map((f, i) => (
              <p key={i} className={`rounded-lg p-3 ${f.lvl === "bad" ? "bg-red-50" : "bg-amber-50"}`}>
                {f.txt}
              </p>
            ))
          ) : (
            <p className="rounded-lg bg-emerald-50 p-3">
              Nenhum indício de manipulação ou resposta descuidada. Tempo, consistência entre os métodos e palavras de
              controle estão dentro do esperado.
            </p>
          )}
        </div>
        <p className="mt-4">
          <b>Recomendação:</b> {recom}
        </p>
        <p className="mt-3 text-sm text-slate-500">
          O DISC descreve tendências de comportamento, não capacidade técnica nem caráter. Use como apoio para devolutiva,
          desenvolvimento e alocação, nunca como critério único de decisão.
        </p>
      </section>
    </div>
  );
}

// Texto de um dos cinco itens de "Como a pessoa atua" para o fator dado.
function textoFator(fator: keyof typeof F, campo: string): string {
  const valor = F[fator][campo];
  return typeof valor === "string" ? valor : "";
}

function Trilha({ valor, cor, leve }: { valor: number; cor: string; leve?: boolean }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full" style={{ width: `${valor}%`, background: cor, opacity: leve ? 0.45 : 1 }} />
    </div>
  );
}

function Metrica({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className={METRICA}>
      <b className="block font-display text-2xl">{valor}</b>
      <span className="text-sm text-slate-500">{rotulo}</span>
    </div>
  );
}

function Caixa({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <h3 className="font-semibold">{titulo}</h3>
      <p className="text-slate-700">{texto}</p>
    </div>
  );
}

function ComparativoTestes({ X }: { X: Resultado }) {
  if (!X.t2Pct) return null;
  const t1 = X.t1Pct;
  const t2 = X.t2Pct;
  const conv = X.conv ?? 0;
  const convTxt =
    conv >= 85
      ? "Os dois testes praticamente coincidem. O perfil está muito bem definido e pode ser usado com confiança."
      : conv >= 70
        ? "Os dois testes apontam a mesma direção, com pequenas diferenças de intensidade. O perfil final é confiável."
        : rankOf(t1)[0] === rankOf(t2)[0]
          ? "Os testes concordam sobre o fator dominante, mas divergem bastante na intensidade dos demais. Vale confirmar os pontos principais na devolutiva."
          : "Os testes apontaram fatores dominantes diferentes. Isso costuma indicar uma pessoa em transição, alguém que responde pensando ora em si, ora no trabalho, ou baixa clareza sobre o próprio comportamento. O perfil final equilibra os dois, mas confirme em conversa antes de usar para decisões.";
  return (
    <section className={CARD}>
      <h2 className="font-display text-xl font-semibold">Comparativo entre os dois testes</h2>
      <p className="mt-1 text-sm text-slate-600">
        Teste 1: lista de palavras. Teste 2: ordenação dos dez grupos de características. O perfil final é o equilíbrio
        entre os dois, com peso igual.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Metrica valor={`${conv}%`} rotulo="Convergência entre os testes" />
        <Metrica valor={profileName(t1).nome} rotulo="Perfil pelo teste 1" />
        <Metrica valor={profileName(t2).nome} rotulo="Perfil pelo teste 2" />
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b text-slate-500">
              <th className="py-2 pr-3 font-semibold">Fator</th>
              <th className="py-2 pr-3 font-semibold">Teste 1</th>
              <th className="py-2 pr-3 font-semibold">Teste 2</th>
              <th className="py-2 pr-3 font-semibold">Diferença</th>
              <th className="py-2 pr-3 font-semibold">Perfil final</th>
            </tr>
          </thead>
          <tbody>
            {K.map((k) => {
              const dd = t2[k] - t1[k];
              return (
                <tr key={k} className="border-b">
                  <td className="py-2 pr-3">
                    {F[k].nome} <span className="text-slate-500">({F[k].perfil})</span>
                  </td>
                  <td className="py-2 pr-3">{t1[k]}%</td>
                  <td className="py-2 pr-3">{t2[k]}%</td>
                  <td className="py-2 pr-3">
                    {dd > 0 ? "+" : ""}
                    {dd} pts
                  </td>
                  <td className="py-2 pr-3">
                    <b>{X.finalPct[k]}%</b>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-slate-700">{convTxt}</p>
    </section>
  );
}

function PlanoDesenvolvimento({ X, visaoCandidato }: { X: Resultado; visaoCandidato: boolean }) {
  const P = X.prof.p;
  // O plano do RH é montado a partir da diferença entre o natural e o ambiente. Para o candidato, fica só o ponto forte natural.
  if (visaoCandidato)
    return (
      <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Pontos fortes a preservar</h2>
        <p className="mt-2 text-slate-700">{F[P].fortes}</p>
      </section>
    );
  let itens = K.map((k) => ({ k, d: X.ambPct[k] - X.finalPct[k] }))
    .filter((m) => Math.abs(m.d) >= 8)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    .slice(0, 2);
  let equilibrio = false;
  if (!itens.length) {
    itens = [{ k: P, d: -1 }];
    equilibrio = true;
  }
  const aviso = X.conf < 60;
  return (
    <>
      <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Plano de desenvolvimento</h2>
        <p className="mt-2 text-slate-700">
          O objetivo é aproximar o comportamento do que a função pede sem que a pessoa deixe de ser quem é. Mudança
          verdadeira acontece quando o novo comportamento se apoia nos pontos fortes naturais, e não quando é imposto.
        </p>
        {aviso && (
          <p className="mt-3 rounded-lg bg-red-50 p-3">
            A confiabilidade das respostas foi baixa. Trate este plano como preliminar e valide cada ponto na conversa de
            devolutiva.
          </p>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Caixa titulo="Pontos fortes a preservar" texto={F[P].fortes} />
          <Caixa
            titulo="Como conduzir"
            texto="Escolha no máximo duas prioridades, combine as ações com a pessoa na devolutiva e acompanhe a cada 30 dias. Reaplique a avaliação em seis meses para medir a evolução."
          />
        </div>
      </section>

      {itens.map((m, i) => {
        const dir = m.d > 0 ? "up" : "down";
        const plano = DEV[m.k][dir];
        let ponte: string;
        if (equilibrio)
          ponte =
            "O seu perfil já está alinhado ao que a função pede. O foco agora é usar o seu ponto forte na medida certa, para que ele não vire excesso.";
        else if (dir === "up")
          ponte =
            m.k === P
              ? "Este já é o seu ponto forte natural: o desenvolvimento é ganhar espaço e confiança para usá-lo mais."
              : (BRIDGE[P + m.k] ?? "");
        else
          ponte = `Você não precisa deixar de ser quem é. O objetivo é usar a ${F[m.k].nome.toLowerCase()} na medida certa e guardar a intensidade para as situações que realmente pedem.`;
        return (
          <section key={m.k} className={CARD}>
            <p className="text-sm text-slate-500">
              Prioridade {i + 1}
              {equilibrio ? "" : ` · ${F[m.k].nome} ${m.d > 0 ? "+" : ""}${m.d} pontos em relação ao natural`}
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold">
              {equilibrio ? "Equilibrar o ponto forte: " : ""}
              {plano.titulo}
            </h2>
            <p className="mt-3 rounded-lg bg-emerald-50 p-3">
              <b>Caminho natural:</b> {ponte}
            </p>
            <h3 className="mt-4 font-semibold">Comportamentos a desenvolver</h3>
            <ul className="mt-1 list-disc pl-5 text-slate-700">
              {plano.comp.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Caixa titulo="Primeiros 30 dias" texto={plano.m30} />
              <Caixa titulo="De 30 a 60 dias" texto={plano.m60} />
              <Caixa titulo="De 60 a 90 dias" texto={plano.m90} />
              <Caixa titulo="Como a liderança apoia" texto={plano.lider} />
            </div>
            <p className="mt-4">
              <b>Sinal de progresso:</b> {plano.ind}
            </p>
          </section>
        );
      })}

      <section className={CARD}>
        <h2 className="font-display text-xl font-semibold">Compromissos combinados na devolutiva</h2>
        <p className="text-sm text-slate-500">Preencha junto com o colaborador.</p>
        <div className="mt-6 grid gap-6">
          <div className="border-b" />
          <div className="border-b" />
          <div className="border-b" />
        </div>
        <div className="mt-8 grid gap-10 sm:grid-cols-2">
          <div className="border-t border-slate-900 pt-1 text-sm text-slate-500">Colaborador</div>
          <div className="border-t border-slate-900 pt-1 text-sm text-slate-500">Liderança</div>
        </div>
      </section>
    </>
  );
}
