import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Download, MessageSquarePlus, Search, Send, SlidersHorizontal } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { FeedbackInteracao } from "@/components/painel/feedback-interacao";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { COMPETENCIAS_FEEDBACK } from "@/lib/feedbacks";
import { mediaCompanhiaFeedbacks } from "@/lib/feedbacks.functions";
import { cn } from "@/lib/utils";
import { EnviarFeedbackDialog } from "@/components/painel/enviar-feedback-dialog";

export const Route = createFileRoute("/feedbacks")({
  head: () => ({
    meta: [{ title: "Feedbacks — Orcoma Orkomakers" }],
  }),
  component: Feedbacks,
});

const CORES = {
  enviados: "#38bdf8",
  recebidos: "#facc15",
  media: "#38bdf8",
  usuario: "#facc15",
};

const ABAS = ["Recebidos", "Enviados", "Solicitações Recebidas", "Solicitações Enviadas"] as const;
type Aba = (typeof ABAS)[number];

function dataISO(data: Date) {
  return data.toISOString().slice(0, 10);
}

// Período padrão: últimos três meses até hoje.
function periodoPadrao() {
  const fim = new Date();
  const inicio = new Date(fim);
  inicio.setMonth(inicio.getMonth() - 3);
  return { inicio: dataISO(inicio), fim: dataISO(fim) };
}

// A tipagem gerada não inclui colaboradores_importados (mesmo critério de use-usuario-logado).
const db = supabase as unknown as SupabaseClient<any>;

type Pessoa = { nome: string; departamento: string; fotoUrl: string | null };

function iniciais(nome: string) {
  return nome
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase())
    .join("");
}

function AvatarPessoa({ nome, fotoUrl, className }: { nome: string; fotoUrl: string | null; className?: string }) {
  return (
    <Avatar className={className}>
      {fotoUrl ? <AvatarImage src={fotoUrl} alt={nome} /> : null}
      <AvatarFallback className="bg-panel-active text-white">{iniciais(nome)}</AvatarFallback>
    </Avatar>
  );
}

type FeedbackLinha = {
  id: string;
  autor_id: string;
  autor_email: string;
  destinatario_email: string;
  mensagem: string;
  criado_em: string;
  nota_proatividade_autonomia: number | null;
  nota_confiabilidade_transparencia: number | null;
  nota_encantamento_cliente: number | null;
  nota_responsabilidade_produtividade: number | null;
};

function formatarData(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function mesRotulo(data: Date) {
  return `${String(data.getMonth() + 1).padStart(2, "0")}/${data.getFullYear()}`;
}

// Meses do gráfico mensal, do início ao fim do período.
function mesesDoPeriodo(inicio: string, fim: string) {
  const meses: { mes: string; enviados: number; recebidos: number }[] = [];
  const atual = new Date(`${inicio}T00:00:00`);
  const limite = new Date(`${fim}T00:00:00`);
  while (atual <= limite) {
    const rotulo = `${String(atual.getMonth() + 1).padStart(2, "0")}/${atual.getFullYear()}`;
    if (!meses.some((m) => m.mes === rotulo)) meses.push({ mes: rotulo, enviados: 0, recebidos: 0 });
    atual.setMonth(atual.getMonth() + 1);
  }
  return meses;
}

function Feedbacks() {
  const padrao = periodoPadrao();
  const [periodo, setPeriodo] = useState(padrao);
  const [filtrado, setFiltrado] = useState(padrao);
  const [aba, setAba] = useState<Aba>("Recebidos");
  const [busca, setBusca] = useState("");
  const [feedbackAberto, setFeedbackAberto] = useState(false);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Feedbacks que a pessoa enviou ou recebeu dentro do período filtrado.
  const { data: dados } = useQuery({
    queryKey: ["feedbacks-periodo", filtrado.inicio, filtrado.fim],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const usuario = auth.user;
      if (!usuario?.email) return { email: "", id: "", linhas: [] as FeedbackLinha[] };
      const fimExclusivo = new Date(`${filtrado.fim}T00:00:00`);
      fimExclusivo.setDate(fimExclusivo.getDate() + 1);
      const { data, error } = await supabase
        .from("feedbacks")
        .select("*")
        .or(`autor_id.eq.${usuario.id},destinatario_email.eq.${usuario.email}`)
        .gte("criado_em", new Date(`${filtrado.inicio}T00:00:00`).toISOString())
        .lt("criado_em", fimExclusivo.toISOString())
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return { email: usuario.email, id: usuario.id, linhas: (data ?? []) as FeedbackLinha[] };
    },
  });

  // Nome, departamento e foto de quem aparece nas listas.
  const emailsPessoas = useMemo(
    () =>
      Array.from(
        new Set((dados?.linhas ?? []).flatMap((l) => [l.autor_email, l.destinatario_email].map((e) => e.toLowerCase()))),
      ).sort(),
    [dados],
  );
  const { data: pessoas = {} } = useQuery({
    queryKey: ["feedbacks-pessoas", emailsPessoas],
    enabled: emailsPessoas.length > 0,
    queryFn: async () => {
      const { data, error } = await db
        .from("colaboradores_importados")
        .select("email, nome, nome_completo, departamento, foto_url")
        .in("email", emailsPessoas);
      if (error) throw error;
      const mapa: Record<string, Pessoa> = {};
      for (const c of data ?? []) {
        mapa[String(c.email).toLowerCase()] = {
          nome: c.nome_completo || c.nome,
          departamento: c.departamento ?? "",
          fotoUrl: c.foto_url || null,
        };
      }
      return mapa;
    },
  });
  function pessoaDe(email: string): Pessoa {
    return pessoas[email.toLowerCase()] ?? { nome: email, departamento: "", fotoUrl: null };
  }

  const { recebidos, enviados } = useMemo(() => {
    const linhas = dados?.linhas ?? [];
    return {
      enviados: linhas.filter((l) => l.autor_id === dados?.id),
      recebidos: linhas.filter((l) => l.destinatario_email.toLowerCase() === dados?.email.toLowerCase()),
    };
  }, [dados]);

  const buscarMedia = useServerFn(mediaCompanhiaFeedbacks);
  const { data: mediaCompanhia } = useQuery({
    queryKey: ["feedbacks-media-companhia", filtrado.inicio, filtrado.fim, dados?.linhas.length ?? 0],
    queryFn: () => {
      const fimExclusivo = new Date(`${filtrado.fim}T00:00:00`);
      fimExclusivo.setDate(fimExclusivo.getDate() + 1);
      return buscarMedia({
        data: { inicio: new Date(`${filtrado.inicio}T00:00:00`).toISOString(), fimExclusivo: fimExclusivo.toISOString() },
      });
    },
  });

  const radar = COMPETENCIAS_FEEDBACK.map((competencia) => {
    const notas = recebidos
      .map((l) => l[competencia.campo])
      .filter((n): n is number => typeof n === "number");
    const usuario = notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : 0;
    const media = mediaCompanhia?.find((m) => m.rotulo === competencia.rotulo)?.media ?? 0;
    return { categoria: competencia.rotulo, usuario, media };
  });
  const mensal = mesesDoPeriodo(filtrado.inicio, filtrado.fim).map((m) => ({
    ...m,
    enviados: enviados.filter((l) => mesRotulo(new Date(l.criado_em)) === m.mes).length,
    recebidos: recebidos.filter((l) => mesRotulo(new Date(l.criado_em)) === m.mes).length,
  }));

  const listaAba = aba === "Recebidos" ? recebidos : aba === "Enviados" ? enviados : [];
  const termo = busca.trim().toLowerCase();
  const listaFiltrada = listaAba.filter((l) => {
    const pessoa = pessoaDe(aba === "Recebidos" ? l.autor_email : l.destinatario_email);
    return !termo || `${pessoa.nome} ${pessoa.departamento}`.toLowerCase().includes(termo);
  });
  const selecionado = listaFiltrada.find((l) => l.id === selecionadoId) ?? null;
  const contagem: Record<Aba, number> = { Recebidos: recebidos.length, Enviados: enviados.length, "Solicitações Recebidas": 0, "Solicitações Enviadas": 0 };

  function aplicarFiltro(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFiltrado(periodo);
  }

  function limpar() {
    setPeriodo(padrao);
    setFiltrado(padrao);
  }

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <EnviarFeedbackDialog aberto={feedbackAberto} onFechar={() => {
          setFeedbackAberto(false);
          void queryClient.invalidateQueries({ queryKey: ["feedbacks-periodo"] });
        }}
      />
      <main className="min-w-0 flex-1 space-y-6 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <Card className="border-panel-active bg-panel text-white">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle className="text-foreground">Feedbacks</CardTitle>
              <p className="mt-1 text-sm text-white">Dê, solicite e receba feedbacks de forma construtiva.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="bg-brand text-slate-900 shadow hover:bg-brand/90">
                <MessageSquarePlus className="mr-2 size-4" /> Solicitar Feedback
              </Button>
              <Button onClick={() => setFeedbackAberto(true)} className="bg-brand text-slate-900 shadow hover:bg-brand/90">
                <Send className="mr-2 size-4" /> Enviar Feedback
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form className="flex flex-wrap items-end gap-3" onSubmit={aplicarFiltro}>
              <label className="grid gap-1 text-sm text-foreground">
                Data início
                <Input
                  type="date"
                  value={periodo.inicio}
                  onChange={(event) => setPeriodo((p) => ({ ...p, inicio: event.target.value }))}
                  required
                />
              </label>
              <label className="grid gap-1 text-sm text-foreground">
                Data final
                <Input
                  type="date"
                  value={periodo.fim}
                  onChange={(event) => setPeriodo((p) => ({ ...p, fim: event.target.value }))}
                  required
                />
              </label>
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="ghost" onClick={limpar} className="text-foreground">
                  Limpar
                </Button>
                <Button type="submit" className="bg-brand text-slate-900 shadow hover:bg-brand/90">
                  <SlidersHorizontal className="mr-2 size-4" />
                  Filtrar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <section className="space-y-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">Dados do período</h2>
            <p className="text-sm text-white">
              Dados relacionados aos feedbacks enviados e recebidos no período filtrado.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-panel-active bg-panel text-white">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-white">Feedbacks recebidos</p>
                  <p className="text-2xl font-bold text-foreground">{recebidos.length}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label="Baixar relatório de feedbacks recebidos" className="text-brand">
                  <Download className="size-5" />
                </Button>
              </CardContent>
            </Card>
            <Card className="border-panel-active bg-panel text-white">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-white">Feedbacks enviados</p>
                  <p className="text-2xl font-bold text-foreground">{enviados.length}</p>
                </div>
                <Send className="size-5 text-brand" aria-hidden />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="border-panel-active bg-panel text-white">
              <CardHeader>
                <CardTitle className="text-base text-foreground">Resumo por item</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[28rem] min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radar} outerRadius="80%">
                      <PolarGrid stroke="oklch(0.4 0.04 260)" />
                      <PolarAngleAxis dataKey="categoria" tick={{ fontSize: 10, fill: "oklch(0.82 0.02 255)" }} />
                      <PolarRadiusAxis domain={[0, 5]} tickCount={6} tick={{ fill: "oklch(0.82 0.02 255)" }} />
                      <Tooltip />
                      <Legend />
                      <Radar name="Feedbacks recebidos" dataKey="usuario" stroke={CORES.usuario} fill={CORES.usuario} fillOpacity={0.3} />
                      <Radar name="Média da Companhia" dataKey="media" stroke={CORES.media} fill={CORES.media} fillOpacity={0.18} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border-panel-active bg-panel text-white">
              <CardHeader>
                <CardTitle className="text-base text-foreground">
                  Resumo mensal de feedbacks enviados e recebidos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-72 min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={mensal}>
                      <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.4 0.04 260)" />
                      <XAxis dataKey="mes" tick={{ fill: "oklch(0.82 0.02 255)" }} />
                      <YAxis allowDecimals={false} tick={{ fill: "oklch(0.82 0.02 255)" }} />
                      <Tooltip />
                      <Legend />
                      <Bar name="Feedbacks enviados" dataKey="enviados" fill={CORES.enviados} radius={[3, 3, 0, 0]} />
                      <Bar name="Feedbacks recebidos" dataKey="recebidos" fill={CORES.recebidos} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section>
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-foreground">Feedbacks do período</h2>
            <p className="text-sm text-white">Listagem dos seus feedbacks e solicitações no período filtrado.</p>
          </div>

          <div role="tablist" aria-label="Tipos de feedback" className="flex flex-wrap gap-2 border-b border-panel-active pb-3">
            {ABAS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={aba === item}
                onClick={() => {
                  setAba(item);
                  setSelecionadoId(null);
                }}
                className={cn(
                  "rounded-md px-3 py-2 text-sm",
                  aba === item
                    ? "bg-brand font-semibold text-slate-900 shadow"
                    : "text-white hover:bg-panel-active/50",
                )}
              >
                {item} ({contagem[item]})
              </button>
            ))}
          </div>

          <div className="mt-4 grid min-h-[20rem] gap-4 lg:grid-cols-[minmax(17rem,0.85fr)_minmax(0,1.5fr)]">
            <Card className="min-w-0 border-panel-active bg-panel text-white">
              <CardContent className="p-4">
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-panel-label" aria-hidden />
                  <Input
                    value={busca}
                    onChange={(event) => setBusca(event.target.value)}
                    placeholder="Filtrar"
                    className="pl-9"
                    aria-label="Filtrar feedbacks"
                  />
                </div>
                {listaFiltrada.length === 0 ? (
                  <p className="p-4 text-sm text-white">Nenhum registro encontrado no período.</p>
                ) : (
                  <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
                    {listaFiltrada.map((l) => {
                      const pessoa = pessoaDe(aba === "Recebidos" ? l.autor_email : l.destinatario_email);
                      return (
                        <li key={l.id}>
                          <button
                            type="button"
                            onClick={() => setSelecionadoId(l.id)}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-md px-3 py-3 text-left text-sm transition hover:bg-panel-active/60",
                              selecionadoId === l.id && "bg-panel-active",
                            )}
                          >
                            <AvatarPessoa nome={pessoa.nome} fotoUrl={pessoa.fotoUrl} className="size-12" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-white">{pessoa.nome}</span>
                              {pessoa.departamento ? (
                                <span className="block truncate text-xs text-white/70">{pessoa.departamento}</span>
                              ) : null}
                            </span>
                            <span className="self-start text-xs text-white/70">
                              {new Date(l.criado_em).toLocaleDateString("pt-BR")}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card className="min-w-0 border-panel-active bg-panel text-white">
              <CardContent className="flex h-full min-h-[16rem] items-center justify-center p-6">
                {selecionado ? (
                  (() => {
                    const autor = pessoaDe(selecionado.autor_email);
                    const destinatario = pessoaDe(selecionado.destinatario_email);
                    return (
                      <div className="flex w-full max-h-[28rem] items-start gap-4 self-start overflow-y-auto">
                        <div className="flex w-40 shrink-0 flex-col items-center gap-3 text-center">
                          {[
                            { rotulo: "De", pessoa: autor },
                            { rotulo: "Para", pessoa: destinatario },
                          ].map(({ rotulo, pessoa }) => (
                            <div key={rotulo} className="flex flex-col items-center gap-1">
                              <span className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/60">
                                {rotulo}
                              </span>
                              <AvatarPessoa nome={pessoa.nome} fotoUrl={pessoa.fotoUrl} className="size-14" />
                              <p className="text-sm font-semibold text-white">{pessoa.nome}</p>
                            </div>
                          ))}
                          <p className="text-xs text-white/70">
                            {new Date(selecionado.criado_em).toLocaleDateString("pt-BR")}
                          </p>
                        </div>
                        <div className="min-w-0 flex-1 space-y-3">
                          <div className="rounded-xl bg-panel-active p-4">
                            <p className="whitespace-pre-wrap break-words text-sm text-white">{selecionado.mensagem}</p>
                          </div>
                          <ul className="flex flex-wrap gap-2">
                            {COMPETENCIAS_FEEDBACK.filter((c) => selecionado[c.campo] !== null).map((c) => (
                              <li
                                key={c.id}
                                className="rounded bg-brand px-2 py-1 text-xs font-bold text-slate-900"
                              >
                                {c.rotulo}: {selecionado[c.campo]}
                              </li>
                            ))}
                          </ul>
                          <FeedbackInteracao
                            key={selecionado.id}
                            feedbackId={selecionado.id}
                            meuId={dados?.id ?? ""}
                            meuEmail={dados?.email ?? ""}
                            nomeDe={(email) => pessoaDe(email).nome}
                            podeResponder={selecionado.destinatario_email.toLowerCase() === (dados?.email ?? "").toLowerCase()}
                          />
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-sm text-white">Selecione um feedback para ver os detalhes.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
