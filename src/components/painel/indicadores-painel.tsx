import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Award, CodeXml, Flame, TrendingUp, type LucideIcon } from "lucide-react";

import { listarMinhaCarreira } from "@/lib/minha-carreira";
import { formatarDataISO, hojeISO, listarPlanosPdi, situacaoPlano } from "@/lib/pdi";
import { cn } from "@/lib/utils";
import { useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { contarReconhecimentosTrimestre, trimestreAtual } from "@/lib/reconhecimentos";
import { COMPETENCIAS_FEEDBACK, buscarPercentuaisFeedbacks } from "@/lib/feedbacks";
import {
  CardAcessosDiarios,
  type AcessosDiariosData,
} from "@/components/painel/card-acessos-diarios";
import { supabase } from "@/integrations/supabase/client";

const CARD =
  "flex h-[230px] w-[280px] shrink-0 flex-col rounded-2xl border border-border bg-card p-5";

const COR_COMPETENCIA: Record<(typeof COMPETENCIAS_FEEDBACK)[number]["id"], string> = {
  "proatividade-autonomia": "bg-destructive",
  "confiabilidade-transparencia": "bg-emerald-500",
  "encantamento-cliente": "bg-brand",
  "responsabilidade-produtividade": "bg-blue-600",
};

const TITULO_ATIVIDADES = "atividades-painel-titulo";

function HeroCard({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex w-max min-w-full items-stretch gap-4 rounded-2xl bg-panel p-6">
        {children}
      </div>
    </div>
  );
}

// Mesmo visual do card de acessos: ícone grande, rótulo abaixo e pílula de status embaixo.
function CardMetrica({
  icone: Icone,
  rotulo,
  cor,
  valor = "—",
  children,
}: {
  icone: LucideIcon;
  rotulo: string;
  cor: string;
  valor?: string;
  children?: ReactNode;
}) {
  return (
    <article className={CARD}>
      <div className="flex items-center gap-3">
        <Icone className={cn("size-7 shrink-0", cor)} aria-hidden />
        <span className="font-display text-3xl font-bold text-foreground">{valor}</span>
      </div>
      <h3 className="mt-2 text-sm font-semibold text-muted-foreground">{rotulo}</h3>

      <div className="mt-auto">
        {children ?? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            Nada no momento
          </span>
        )}
      </div>
    </article>
  );
}

// Recebidos e enviados no trimestre atual, contando as mesmas publicações da página de Reconhecimentos.
function CardReconhecimentos() {
  const { data: usuario } = useUsuarioLogado();
  const trimestre = trimestreAtual();
  const { data, isError } = useQuery({
    queryKey: ["reconhecimentos-trimestre", usuario?.email ?? "", trimestre.inicio.toISOString()],
    queryFn: () => contarReconhecimentosTrimestre(usuario?.email ?? "", usuario?.setor ?? ""),
    enabled: Boolean(usuario?.email),
  });

  return (
    <article className={CARD}>
      <div className="flex items-center gap-3">
        <Award className="size-7 shrink-0 text-destructive" aria-hidden />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Recebidos
            </p>
            <p className="font-display text-2xl font-bold text-foreground">
              {data ? data.recebidos : "—"}
            </p>
          </div>
          <div>
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Enviados
            </p>
            <p className="font-display text-2xl font-bold text-foreground">
              {data ? data.enviados : "—"}
            </p>
          </div>
        </div>
      </div>
      <h3 className="mt-2 text-sm font-semibold text-muted-foreground">Reconhecimentos</h3>

      <div className="mt-auto">
        {isError ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            Nada no momento
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            {trimestre.rotulo}
          </span>
        )}
      </div>
    </article>
  );
}

function BarraProgresso({ rotulo, valor, cor }: { rotulo: string; valor: number; cor: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 flex-1 text-[0.65rem] font-semibold leading-tight text-white">
          {rotulo}
        </span>
        <span className="shrink-0 text-[0.65rem] font-bold text-muted-foreground">{valor}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={rotulo}
        aria-valuenow={valor}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className={cn("h-full rounded-full", cor)} style={{ width: `${valor}%` }} />
      </div>
    </div>
  );
}

// Média geral de todos os feedbacks recebidos pelo colaborador logado (escala 0–5 convertida em %).
function CardConstancia() {
  const { data: usuario } = useUsuarioLogado();
  const { data: percentuais, isError } = useQuery({
    queryKey: ["feedbacks-percentuais", usuario?.email ?? ""],
    queryFn: () => buscarPercentuaisFeedbacks(usuario?.email ?? ""),
    enabled: Boolean(usuario?.email),
  });

  return (
    <article className={CARD}>
      <div className="flex items-center gap-3">
        <Flame className="size-7 shrink-0 text-brand" aria-hidden />
      </div>
      <h3 className="mt-2 text-sm font-semibold text-muted-foreground">Constância</h3>
      {isError ? (
        <div className="mt-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            Nada no momento
          </span>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {(
            percentuais ??
            COMPETENCIAS_FEEDBACK.map((c) => ({ id: c.id, rotulo: c.rotulo, valor: 0 }))
          ).map((competencia) => (
            <BarraProgresso
              key={competencia.id}
              rotulo={competencia.rotulo}
              valor={competencia.valor}
              cor={COR_COMPETENCIA[competencia.id]}
            />
          ))}
        </div>
      )}
    </article>
  );
}

const MARCOS_ANOS = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30];

function mesesEntre(inicio: Date, fim: Date) {
  return Math.max(
    0,
    (fim.getFullYear() - inicio.getFullYear()) * 12 +
      fim.getMonth() -
      inicio.getMonth() -
      (fim.getDate() < inicio.getDate() ? 1 : 0),
  );
}

function textoTempo(meses: number) {
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  if (anos === 0) return `${resto} ${resto === 1 ? "mês" : "meses"}`;
  return resto === 0 ? `${anos}a` : `${anos}a ${resto}m`;
}

// Jornada na Orcoma: tempo de casa, progresso até o próximo marco e o último passo da carreira.
function CardJornada() {
  const { data: usuario } = useUsuarioLogado();
  const { data: etapas, isError } = useQuery({
    queryKey: ["jornada-orcoma", usuario?.email ?? ""],
    queryFn: () => listarMinhaCarreira(usuario?.email ?? ""),
    enabled: Boolean(usuario?.email),
  });

  const indisponivel = (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
      Nada no momento
    </span>
  );

  if (isError || !etapas || etapas.length === 0) {
    return (
      <CardMetrica icone={TrendingUp} rotulo="Jornada na Orcoma" cor="text-[oklch(0.62_0.15_152)]">
        {isError ? (
          indisponivel
        ) : etapas ? (
          <span className="inline-flex rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            Sua jornada começa aqui
          </span>
        ) : (
          indisponivel
        )}
      </CardMetrica>
    );
  }

  const hoje = new Date();
  const admissao = etapas[0]!.inicio;
  const ultima = etapas[etapas.length - 1]!;
  const meses = mesesEntre(admissao, hoje);
  const anos = meses / 12;
  const proximo = MARCOS_ANOS.find((m) => m > anos);
  const anterior = [...MARCOS_ANOS].reverse().find((m) => m <= anos) ?? 0;
  const progresso = proximo ? Math.round(((anos - anterior) / (proximo - anterior)) * 100) : 100;
  const passo =
    ultima.origem === "alteracao"
      ? `${ultima.cargo} · há ${textoTempo(mesesEntre(ultima.inicio, hoje))}`
      : ultima.cargo;

  return (
    <Link
      to="/minha-carreira"
      className="block shrink-0 rounded-2xl transition hover:brightness-110"
    >
      <article className={CARD}>
        <div className="flex items-center gap-3">
          <TrendingUp className="size-7 shrink-0 text-[oklch(0.62_0.15_152)]" aria-hidden />
          <span className="font-display text-3xl font-bold text-foreground">
            {textoTempo(meses)}
          </span>
        </div>
        <h3 className="mt-2 text-sm font-semibold text-muted-foreground">Jornada na Orcoma</h3>
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-2 text-[0.65rem] font-semibold text-white">
            <span>
              {proximo
                ? `Rumo a ${proximo} ${proximo === 1 ? "ano" : "anos"} de casa`
                : "Veterano da casa"}
            </span>
            <span className="text-muted-foreground">{progresso}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso até o próximo marco de tempo de casa"
            aria-valuenow={progresso}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-brand" style={{ width: `${progresso}%` }} />
          </div>
        </div>
        <div className="mt-auto">
          <span className="line-clamp-2 inline-block rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            {ultima.origem === "alteracao" ? "Último passo: " : "Cargo atual: "}
            {passo}
          </span>
        </div>
      </article>
    </Link>
  );
}

// Progresso dos objetivos dos planos de desenvolvimento ativos e a próxima meta a cumprir.
function CardDesenvolvimento() {
  const { data: usuario } = useUsuarioLogado();
  const { data: planos, isError } = useQuery({
    queryKey: ["pdi-resumo", usuario?.email ?? ""],
    queryFn: () => listarPlanosPdi(usuario?.email ?? ""),
    enabled: Boolean(usuario?.email),
  });

  const pilula =
    "inline-flex rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground";
  if (isError || !planos) {
    return (
      <CardMetrica icone={CodeXml} rotulo="Desenvolvimento" cor="text-[oklch(0.32_0.13_258)]">
        <span className={pilula}>{isError ? "Nada no momento" : "Carregando…"}</span>
      </CardMetrica>
    );
  }

  const ativos = planos.filter((p) => situacaoPlano(p) === "Ativos");
  const objetivos = ativos.flatMap((p) =>
    p.objetivos.map((o) => ({ ...o, prazoFinal: o.prazo ?? p.prazo })),
  );
  const feitos = objetivos.filter((o) => o.concluido).length;
  const percentual = objetivos.length ? Math.round((feitos / objetivos.length) * 100) : 0;
  const proxima = objetivos
    .filter((o) => !o.concluido)
    .sort((a, b) => (a.prazoFinal ?? "9999").localeCompare(b.prazoFinal ?? "9999"))[0];
  const atrasada = Boolean(proxima?.prazoFinal && proxima.prazoFinal < hojeISO());

  return (
    <Link
      to="/planos-desenvolvimento"
      className="block shrink-0 rounded-2xl transition hover:brightness-110"
    >
      <article className={CARD}>
        <div className="flex items-center gap-3">
          <CodeXml className="size-7 shrink-0 text-[oklch(0.32_0.13_258)]" aria-hidden />
          <span className="font-display text-3xl font-bold text-foreground">
            {objetivos.length ? `${percentual}%` : "—"}
          </span>
        </div>
        <h3 className="mt-2 text-sm font-semibold text-muted-foreground">Desenvolvimento</h3>
        {objetivos.length > 0 ? (
          <div className="mt-3">
            <p className="text-[0.65rem] font-semibold text-white">
              {feitos} de {objetivos.length} metas concluídas
            </p>
            <div
              role="progressbar"
              aria-label="Metas do plano de desenvolvimento concluídas"
              aria-valuenow={percentual}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full rounded-full bg-brand" style={{ width: `${percentual}%` }} />
            </div>
          </div>
        ) : null}
        <div className="mt-auto">
          {objetivos.length === 0 ? (
            <span className={pilula}>
              {planos.length === 0 ? "Crie seu primeiro plano" : "Nenhum plano ativo"}
            </span>
          ) : proxima ? (
            <span
              className={cn(
                "line-clamp-2 inline-block rounded-full px-3 py-1.5 text-xs font-semibold",
                atrasada ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground",
              )}
            >
              {atrasada ? "Atrasada: " : "Próxima: "}
              {proxima.descricao}
              {proxima.prazoFinal ? ` · até ${formatarDataISO(proxima.prazoFinal)}` : ""}
            </span>
          ) : (
            <span className={pilula}>Todas as metas concluídas 🎉</span>
          )}
        </div>
      </article>
    </Link>
  );
}

// Entradas de hoje da pessoa logada, comparadas com a média da empresa (log de "Entrou no sistema").
function CardAcessos() {
  const { data: usuario } = useUsuarioLogado();
  const { data } = useQuery({
    queryKey: ["acessos-diarios", usuario?.email ?? ""],
    queryFn: async () => {
      // A função ainda não consta na tipagem gerada do banco.
      const { data, error } = await (
        supabase as unknown as {
          rpc: (n: string) => PromiseLike<{ data: unknown; error: Error | null }>;
        }
      ).rpc("acessos_diarios_comparativo");
      if (error) throw error;
      return data as AcessosDiariosData;
    },
    enabled: Boolean(usuario?.email),
  });
  return <CardAcessosDiarios dados={data ?? null} />;
}

export function IndicadoresPainel({ acoes }: { acoes?: ReactNode }) {
  return (
    <section aria-labelledby={TITULO_ATIVIDADES} className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2
          id={TITULO_ATIVIDADES}
          className="font-display text-xl font-semibold text-muted-foreground"
        >
          Acompanhe suas atividades!
        </h2>
        {acoes}
      </div>

      <div className="mt-4">
        <HeroCard>
          <CardAcessos />
          <CardJornada />
          <CardDesenvolvimento />
          <CardReconhecimentos />
          <CardConstancia />
        </HeroCard>
      </div>
    </section>
  );
}
