import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays } from "lucide-react";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { podeVerMenuRH, podeVerVisaoGestor, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import {
  dataBrasil,
  dataDeTexto,
  dataParaIso,
  somarDias,
  type Alerta,
  type AvaliacaoCiclo,
} from "@/lib/ferias-ciclos";
import {
  avaliarPessoa,
  buscarDadosFerias,
  cancelarGozo,
  registrarGozo,
  salvarDireito,
  salvarIntervalos,
  validarNovoGozo,
  type DadosFerias,
  type PessoaFerias,
} from "@/lib/ferias-controle";

export const Route = createFileRoute("/relatorio-ferias")({
  head: () => ({
    meta: [{ title: "Relatório de Férias — Orcoma Orkomakers" }],
  }),
  component: RelatorioFeriasPage,
});

const CAMPO =
  "h-10 rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand";

const ORDEM_NIVEL = ["vencida", "critico", "alto", "medio", "baixo"] as const;
const ROTULO_NIVEL: Record<string, string> = {
  vencida: "Vencida",
  critico: "Crítico",
  alto: "Alto",
  medio: "Médio",
  baixo: "Baixo",
};
const COR_NIVEL: Record<string, string> = {
  vencida: "bg-red-600 text-white",
  critico: "bg-red-500/20 text-red-300",
  alto: "bg-orange-500/20 text-orange-300",
  medio: "bg-amber-400/20 text-amber-300",
  baixo: "bg-sky-400/15 text-sky-300",
};
const COR_SITUACAO: Record<string, string> = {
  Vencida: "text-red-400",
  Pendente: "text-orange-300",
  Parcial: "text-amber-300",
  Programada: "text-sky-300",
  Concluída: "text-emerald-300",
};

type FiltroSituacao = "todas" | "alerta" | "vencida" | "acumulo" | "pendente";

type Linha = {
  pessoa: PessoaFerias;
  avaliacoes: AvaliacaoCiclo[];
  foco: AvaliacaoCiclo | null;
  alerta: Alerta | null;
  pendencia: number;
  temVencida: boolean;
  temAcumulo: boolean;
  ultimaSaida: Date | null;
  ultimoRetorno: Date | null;
};

function alertaMaisGrave(avaliacoes: AvaliacaoCiclo[]): Alerta | null {
  let melhor: Alerta | null = null;
  for (const avaliacao of avaliacoes) {
    for (const alerta of [avaliacao.alertaVencimento, avaliacao.alertaAcumulo]) {
      if (!alerta) continue;
      if (!melhor || ORDEM_NIVEL.indexOf(alerta.nivel) < ORDEM_NIVEL.indexOf(melhor.nivel)) melhor = alerta;
    }
  }
  return melhor;
}

// Ciclo que a tabela mostra: o saldo pendente mais antigo; se não houver, o ciclo atual.
function cicloEmFoco(avaliacoes: AvaliacaoCiclo[], hoje: Date): AvaliacaoCiclo | null {
  return (
    avaliacoes.find((a) => a.saldo > 0 && a.ciclo.aquisicao <= hoje) ??
    [...avaliacoes].reverse().find((a) => a.ciclo.aquisitivoInicio <= hoje) ??
    avaliacoes[0] ??
    null
  );
}

function textoAlerta(alerta: Alerta): string {
  if (alerta.nivel === "vencida") return `Vencida há ${Math.abs(alerta.diasRestantes)} dias`;
  if (alerta.tipo === "acumulo") return `Novo período em ${alerta.diasRestantes} dias (acúmulo)`;
  return `Vence em ${alerta.diasRestantes} dias`;
}

function RelatorioFeriasPage() {
  const { data: usuario } = useUsuarioLogado();
  const podeGerir = podeVerMenuRH(usuario);
  const podeVer = podeVerVisaoGestor(usuario);
  const hoje = useMemo(() => {
    const agora = new Date();
    agora.setHours(0, 0, 0, 0);
    return agora;
  }, []);

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroSituacao>("todas");
  const [pessoaAberta, setPessoaAberta] = useState<string | null>(null);

  const dadosQuery = useQuery({
    queryKey: ["ferias-dados"],
    queryFn: buscarDadosFerias,
    enabled: podeVer,
  });
  const dados = dadosQuery.data;

  // Administradores e Desenvolvedor veem todos; gestor vê só quem tem como gestor direto.
  const linhas: Linha[] = useMemo(() => {
    if (!dados) return [];
    const emailUsuario = (usuario?.email ?? "").toLowerCase();
    return dados.pessoas
      .filter((pessoa) => podeGerir || pessoa.gestorEmail.toLowerCase() === emailUsuario)
      .map((pessoa) => {
        const avaliacoes = avaliarPessoa(pessoa, dados, hoje) ?? [];
        const chave = pessoa.email.toLowerCase();
        const gozadas = dados.gozos.filter((g) => g.email.toLowerCase() === chave && g.status === "gozada");
        const ultimaSaida = gozadas.reduce<Date | null>((maior, g) => (!maior || g.inicio > maior ? g.inicio : maior), null);
        const ultimoRetorno = gozadas.reduce<Date | null>((maior, g) => {
          const retorno = somarDias(g.fim, 1);
          return !maior || retorno > maior ? retorno : maior;
        }, null);
        return {
          pessoa,
          avaliacoes,
          foco: cicloEmFoco(avaliacoes, hoje),
          alerta: alertaMaisGrave(avaliacoes),
          pendencia: avaliacoes
            .filter((a) => a.ciclo.aquisicao <= hoje && a.saldo > 0)
            .reduce((total, a) => total + a.saldo, 0),
          temVencida: avaliacoes.some((a) => a.situacao === "Vencida"),
          temAcumulo: avaliacoes.some((a) => a.alertaAcumulo),
          ultimaSaida,
          ultimoRetorno,
        };
      });
  }, [dados, usuario, podeGerir, hoje]);

  const visiveis = linhas.filter((linha) => {
    if (busca.trim() && !linha.pessoa.nome.toLowerCase().includes(busca.trim().toLowerCase())) return false;
    if (filtro === "alerta") return linha.alerta !== null;
    if (filtro === "vencida") return linha.temVencida;
    if (filtro === "acumulo") return linha.temAcumulo;
    if (filtro === "pendente") return linha.pendencia > 0;
    return true;
  });

  const resumo = {
    ativos: linhas.length,
    comPendencia: linhas.filter((l) => l.pendencia > 0).length,
    vencidas: linhas.filter((l) => l.temVencida).length,
    proximas: linhas.filter((l) => l.alerta && l.alerta.nivel !== "vencida").length,
    acumulo: linhas.filter((l) => l.temAcumulo).length,
    diasPendentes: linhas.reduce((total, l) => total + l.pendencia, 0),
  };

  const pessoaDetalhe = dados && pessoaAberta ? dados.pessoas.find((p) => p.email === pessoaAberta) : undefined;

  if (usuario === undefined) {
    return <Shell><p className="py-12 text-center text-sm text-white/80">Carregando...</p></Shell>;
  }
  if (!podeVer) {
    return (
      <Shell>
        <p className="py-12 text-center text-sm text-white/80">
          Esta página é restrita a gestores, administradores e ao Desenvolvedor do Sistema.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mb-8">
        <p className="text-sm text-white/80">RH</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">Relatório de Férias</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/80">
          Situação de férias de cada colaborador, ciclo a ciclo. Os alertas avisam antes do vencimento e do acúmulo de
          períodos.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Indicador rotulo="Colaboradores ativos" valor={resumo.ativos} />
        <Indicador rotulo="Com férias pendentes" valor={resumo.comPendencia} />
        <Indicador rotulo="Vencidas" valor={resumo.vencidas} destaque={resumo.vencidas > 0} />
        <Indicador rotulo="Vencem em breve" valor={resumo.proximas} />
        <Indicador rotulo="Risco de acúmulo" valor={resumo.acumulo} />
        <Indicador rotulo="Dias pendentes" valor={resumo.diasPendentes} />
      </div>

      {podeGerir && <ConfiguracaoAlertas intervalos={dados?.intervalos ?? []} usuarioEmail={usuario?.email ?? ""} />}

      <section className="mt-6 rounded-2xl border border-panel-active bg-panel p-6">
        <div className="flex flex-wrap items-end gap-3">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome"
            className={`${CAMPO} w-64`}
            aria-label="Buscar por nome"
          />
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as FiltroSituacao)}
            className={CAMPO}
            aria-label="Filtrar por situação"
          >
            <option value="todas">Todas as situações</option>
            <option value="alerta">Com alerta</option>
            <option value="vencida">Vencidas</option>
            <option value="acumulo">Risco de acúmulo</option>
            <option value="pendente">Com saldo pendente</option>
          </select>
        </div>

        {dadosQuery.isPending ? (
          <p className="mt-6 text-sm text-white/80">Carregando...</p>
        ) : dadosQuery.isError ? (
          <p className="mt-6 text-sm text-red-400">Não foi possível carregar o relatório de férias.</p>
        ) : visiveis.length === 0 ? (
          <p className="mt-6 text-sm text-white/80">Nenhum colaborador encontrado com estes filtros.</p>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[72rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-panel-active text-xs font-semibold uppercase tracking-wide text-panel-label">
                  <th className="px-3 py-2">Nome</th>
                  <th className="px-3 py-2">Admissão</th>
                  <th className="px-3 py-2">Período aquisitivo</th>
                  <th className="px-3 py-2">Limite p/ gozo</th>
                  <th className="px-3 py-2">Última saída</th>
                  <th className="px-3 py-2">Último retorno</th>
                  <th className="px-3 py-2 text-right">Direito</th>
                  <th className="px-3 py-2 text-right">Gozado</th>
                  <th className="px-3 py-2 text-right">Saldo</th>
                  <th className="px-3 py-2">Situação</th>
                  <th className="px-3 py-2">Alerta</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {visiveis.map((linha) => (
                  <tr key={linha.pessoa.email} className="border-b border-panel-active/60 text-white">
                    <td className="px-3 py-2">
                      <p className="font-semibold">{linha.pessoa.nome}</p>
                      <p className="text-xs text-white/60">{[linha.pessoa.setor, linha.pessoa.cargo].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-white/85">{linha.pessoa.admissao || "—"}</td>
                    <td className="px-3 py-2 tabular-nums text-white/85">
                      {linha.foco ? `${dataBrasil(linha.foco.ciclo.aquisitivoInicio)} a ${dataBrasil(linha.foco.ciclo.aquisitivoFim)}` : "—"}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-white/85">
                      {linha.foco ? dataBrasil(linha.foco.ciclo.concessivoFim) : "—"}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-white/85">{linha.ultimaSaida ? dataBrasil(linha.ultimaSaida) : "Nunca"}</td>
                    <td className="px-3 py-2 tabular-nums text-white/85">{linha.ultimoRetorno ? dataBrasil(linha.ultimoRetorno) : "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{linha.foco?.direito ?? "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{linha.foco?.gozado ?? "—"}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{linha.foco?.saldo ?? "—"}</td>
                    <td className={`px-3 py-2 font-semibold ${COR_SITUACAO[linha.foco?.situacao ?? ""] ?? "text-white/80"}`}>
                      {linha.temVencida ? "Vencida" : (linha.foco?.situacao ?? "—")}
                    </td>
                    <td className="px-3 py-2">
                      {linha.alerta ? (
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${COR_NIVEL[linha.alerta.nivel]}`}>
                          {ROTULO_NIVEL[linha.alerta.nivel]} · {textoAlerta(linha.alerta)}
                        </span>
                      ) : (
                        <span className="text-xs text-white/50">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setPessoaAberta(linha.pessoa.email)}
                        className="rounded-md border border-brand px-3 py-1 text-xs font-semibold text-brand hover:bg-brand/10"
                      >
                        Detalhes
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Dialog open={pessoaDetalhe !== undefined} onOpenChange={(aberto) => !aberto && setPessoaAberta(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border-panel-active bg-panel text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-xl">
              <CalendarDays className="size-5 text-brand" aria-hidden />
              {pessoaDetalhe?.nome}
            </DialogTitle>
          </DialogHeader>
          {pessoaDetalhe && dados && (
            <DetalhePessoa
              pessoa={pessoaDetalhe}
              dados={dados}
              hoje={hoje}
              podeGerir={podeGerir}
              usuarioEmail={usuario?.email ?? ""}
            />
          )}
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">{children}</main>
    </div>
  );
}

function Indicador({ rotulo, valor, destaque = false }: { rotulo: string; valor: number; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destaque ? "border-red-500/60 bg-red-500/10" : "border-panel-active bg-panel"}`}>
      <p className="text-xs text-white/70">{rotulo}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">{valor}</p>
    </div>
  );
}

function ConfiguracaoAlertas({ intervalos, usuarioEmail }: { intervalos: number[]; usuarioEmail: string }) {
  const queryClient = useQueryClient();
  const [texto, setTexto] = useState<string | null>(null);
  const valorAtual = texto ?? intervalos.join(", ");

  const salvar = useMutation({
    mutationFn: (dias: number[]) => salvarIntervalos(dias, usuarioEmail),
    onSuccess: async () => {
      toast.success("Intervalos de alerta salvos.");
      setTexto(null);
      await queryClient.invalidateQueries({ queryKey: ["ferias-dados"] });
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar."),
  });

  function enviar() {
    const dias = valorAtual
      .split(",")
      .map((parte) => parte.trim())
      .filter(Boolean)
      .map(Number);
    if (dias.length === 0 || dias.some((d) => !Number.isInteger(d) || d <= 0)) {
      toast.error("Informe números inteiros positivos separados por vírgula.");
      return;
    }
    salvar.mutate([...new Set(dias)]);
  }

  return (
    <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-panel-active bg-panel p-4">
      <div>
        <p className="text-sm font-semibold text-white">Alertas (dias antes)</p>
        <p className="text-xs text-white/70">Ex.: 90, 60, 30, 15. Quanto menor o intervalo, mais grave o alerta.</p>
      </div>
      <input
        value={valorAtual}
        onChange={(e) => setTexto(e.target.value)}
        className={`${CAMPO} w-56`}
        aria-label="Intervalos de alerta em dias"
      />
      <Button type="button" onClick={enviar} disabled={salvar.isPending}>
        {salvar.isPending ? "Salvando..." : "Salvar alertas"}
      </Button>
    </div>
  );
}

function DetalhePessoa({
  pessoa,
  dados,
  hoje,
  podeGerir,
  usuarioEmail,
}: {
  pessoa: PessoaFerias;
  dados: DadosFerias;
  hoje: Date;
  podeGerir: boolean;
  usuarioEmail: string;
}) {
  const queryClient = useQueryClient();
  const avaliacoes = avaliarPessoa(pessoa, dados, hoje) ?? [];
  const chave = pessoa.email.toLowerCase();
  const historico = dados.gozos
    .filter((g) => g.email.toLowerCase() === chave)
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  const [novoInicio, setNovoInicio] = useState("");
  const [novoFim, setNovoFim] = useState("");
  const [novoStatus, setNovoStatus] = useState<"gozada" | "programada">("gozada");
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [direitos, setDireitos] = useState<Record<string, string>>({});
  const [motivoDireito, setMotivoDireito] = useState("");

  const inicioNovo = dataDeTexto(novoInicio);
  const fimNovo = dataDeTexto(novoFim);
  const validacao =
    inicioNovo && fimNovo
      ? validarNovoGozo({ pessoa, dados, novo: { inicio: inicioNovo, fim: fimNovo, status: novoStatus }, hoje })
      : null;

  const invalidar = () => queryClient.invalidateQueries({ queryKey: ["ferias-dados"] });

  const registrar = useMutation({
    mutationFn: () => {
      if (!inicioNovo || !fimNovo || !validacao?.cicloInicio) throw new Error("Preencha as datas do período.");
      return registrarGozo({
        email: pessoa.email,
        nome: pessoa.nome,
        ciclo: validacao.cicloInicio,
        novo: { inicio: inicioNovo, fim: fimNovo, status: novoStatus },
        registradoPor: usuarioEmail,
      });
    },
    onSuccess: async () => {
      toast.success("Férias registradas.");
      setNovoInicio("");
      setNovoFim("");
      await invalidar();
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível registrar."),
  });

  const cancelar = useMutation({
    mutationFn: (id: string) => {
      if (!motivoCancelamento.trim()) throw new Error("Informe o motivo do cancelamento.");
      return cancelarGozo(id, motivoCancelamento.trim(), usuarioEmail);
    },
    onSuccess: async () => {
      toast.success("Período cancelado. O histórico foi mantido.");
      setMotivoCancelamento("");
      await invalidar();
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível cancelar."),
  });

  const ajustarDireito = useMutation({
    mutationFn: (params: { ciclo: string; dias: number }) => {
      if (params.dias !== 30 && !motivoDireito.trim()) throw new Error("Informe o motivo do ajuste.");
      return salvarDireito({
        email: pessoa.email,
        ciclo: params.ciclo,
        dias: params.dias,
        motivo: motivoDireito.trim(),
        ajustadoPor: usuarioEmail,
      });
    },
    onSuccess: async () => {
      toast.success("Direito do ciclo atualizado.");
      await invalidar();
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar."),
  });

  return (
    <div className="grid gap-6">
      <section>
        <h3 className="mb-2 font-display text-base font-semibold">Ciclos</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[60rem] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-panel-active text-panel-label">
                <th className="px-2 py-2">Aquisitivo</th>
                <th className="px-2 py-2">Aquisição</th>
                <th className="px-2 py-2">Concessivo (limite)</th>
                <th className="px-2 py-2 text-right">Direito</th>
                <th className="px-2 py-2 text-right">Gozado</th>
                <th className="px-2 py-2 text-right">Programado</th>
                <th className="px-2 py-2 text-right">Saldo</th>
                <th className="px-2 py-2">Situação</th>
                <th className="px-2 py-2">Alerta</th>
              </tr>
            </thead>
            <tbody>
              {avaliacoes.map((a) => {
                const iso = dataParaIso(a.ciclo.aquisitivoInicio);
                const valorDireito = direitos[iso] ?? String(a.direito);
                const alertas = [a.alertaVencimento, a.alertaAcumulo].filter((x): x is Alerta => x !== null);
                return (
                  <tr key={iso} className="border-b border-panel-active/60">
                    <td className="px-2 py-2 tabular-nums">
                      {dataBrasil(a.ciclo.aquisitivoInicio)} a {dataBrasil(a.ciclo.aquisitivoFim)}
                    </td>
                    <td className="px-2 py-2 tabular-nums">{dataBrasil(a.ciclo.aquisicao)}</td>
                    <td className="px-2 py-2 tabular-nums">
                      {dataBrasil(a.ciclo.concessivoInicio)} a {dataBrasil(a.ciclo.concessivoFim)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {podeGerir ? (
                        <span className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={30}
                            value={valorDireito}
                            onChange={(e) => setDireitos((atual) => ({ ...atual, [iso]: e.target.value }))}
                            className="h-8 w-16 rounded border border-panel-active bg-background px-2 text-right text-white"
                            aria-label={`Direito do ciclo ${dataBrasil(a.ciclo.aquisitivoInicio)}`}
                          />
                          <button
                            type="button"
                            onClick={() => ajustarDireito.mutate({ ciclo: iso, dias: Number(valorDireito) })}
                            className="text-brand hover:underline"
                            disabled={ajustarDireito.isPending}
                          >
                            salvar
                          </button>
                        </span>
                      ) : (
                        a.direito
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{a.gozado}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{a.programado}</td>
                    <td className="px-2 py-2 text-right font-semibold tabular-nums">{a.saldo}</td>
                    <td className={`px-2 py-2 font-semibold ${COR_SITUACAO[a.situacao] ?? ""}`}>{a.situacao}</td>
                    <td className="px-2 py-2">
                      {alertas.length === 0 ? (
                        <span className="text-white/50">—</span>
                      ) : (
                        alertas.map((alerta) => (
                          <span
                            key={alerta.tipo}
                            className={`mr-1 inline-block rounded px-1.5 py-0.5 ${COR_NIVEL[alerta.nivel]}`}
                          >
                            {textoAlerta(alerta)}
                          </span>
                        ))
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {podeGerir && (
          <input
            value={motivoDireito}
            onChange={(e) => setMotivoDireito(e.target.value)}
            placeholder="Motivo do ajuste de direito (obrigatório se não for 30 dias)"
            className={`${CAMPO} mt-3 w-full`}
            aria-label="Motivo do ajuste de direito"
          />
        )}
      </section>

      <section>
        <h3 className="mb-2 font-display text-base font-semibold">Histórico de períodos</h3>
        {historico.length === 0 ? (
          <p className="text-sm text-white/80">Nenhum período registrado.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {historico.map((g) => (
              <li
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-panel-active px-3 py-2"
              >
                <span className="tabular-nums">
                  {dataBrasil(g.inicio)} a {dataBrasil(g.fim)} · {(Math.round((g.fim.getTime() - g.inicio.getTime()) / 86400000) + 1)} dias
                </span>
                <span className={g.status === "cancelada" ? "text-white/50 line-through" : "text-white/85"}>
                  {g.status === "gozada" ? "Gozada" : g.status === "programada" ? "Programada" : "Cancelada"}
                  {g.criadoPor ? ` · por ${g.criadoPor}` : ""}
                  {g.status === "cancelada" && g.motivoCancelamento ? ` · motivo: ${g.motivoCancelamento}` : ""}
                </span>
                {podeGerir && g.status !== "cancelada" && (
                  <button
                    type="button"
                    onClick={() => cancelar.mutate(g.id)}
                    disabled={cancelar.isPending || g.id.startsWith("programacao-")}
                    title={g.id.startsWith("programacao-") ? "Programação antiga: cancele na tela de programação" : "Cancelar período"}
                    className="text-xs text-red-300 hover:underline disabled:opacity-40"
                  >
                    cancelar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {podeGerir && (
          <input
            value={motivoCancelamento}
            onChange={(e) => setMotivoCancelamento(e.target.value)}
            placeholder="Motivo do cancelamento (obrigatório para cancelar)"
            className={`${CAMPO} mt-3 w-full`}
            aria-label="Motivo do cancelamento"
          />
        )}
      </section>

      {podeGerir && (
        <section className="rounded-xl border border-panel-active p-4">
          <h3 className="mb-3 font-display text-base font-semibold">Registrar período de gozo</h3>
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs text-white/80">
              Início
              <input type="date" value={novoInicio} onChange={(e) => setNovoInicio(e.target.value)} className={CAMPO} />
            </label>
            <label className="grid gap-1 text-xs text-white/80">
              Fim
              <input type="date" value={novoFim} onChange={(e) => setNovoFim(e.target.value)} className={CAMPO} />
            </label>
            <label className="grid gap-1 text-xs text-white/80">
              Situação
              <select
                value={novoStatus}
                onChange={(e) => setNovoStatus(e.target.value as "gozada" | "programada")}
                className={CAMPO}
              >
                <option value="gozada">Já gozada</option>
                <option value="programada">Programada</option>
              </select>
            </label>
            <Button
              type="button"
              onClick={() => registrar.mutate()}
              disabled={registrar.isPending || !validacao || validacao.erros.length > 0}
            >
              {registrar.isPending ? "Registrando..." : "Registrar"}
            </Button>
          </div>
          {validacao && inicioNovo && fimNovo && (
            <div className="mt-3 grid gap-1 text-sm">
              {inicioNovo && fimNovo && (
                <p className="text-white/80">
                  {(Math.round((fimNovo.getTime() - inicioNovo.getTime()) / 86400000) + 1)} dias
                  {validacao.cicloInicio ? ` · ciclo de ${dataBrasil(dataDeTexto(validacao.cicloInicio) ?? inicioNovo)}` : ""}
                </p>
              )}
              {validacao.erros.map((erro) => (
                <p key={erro} className="text-red-400">{erro}</p>
              ))}
              {validacao.avisos.map((aviso) => (
                <p key={aviso} className="text-amber-300">{aviso}</p>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
