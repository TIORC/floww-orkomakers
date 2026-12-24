import { createFileRoute } from "@tanstack/react-router";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Filter, Plus, Search, Settings } from "lucide-react";

import { CriarPdiEquipeDialog } from "@/components/pdi/criar-pdi-equipe-dialog";
import { VerPdiLiderado, type PessoaPdi } from "@/components/pdi/ver-pdi-liderado-dialog";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { podeVerVisaoGestor, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import {
  listarEquipePdiDoGestor,
  ordenarPorGraduacao,
  type ColaboradorDoSetor,
} from "@/lib/colaboradores-diretorio";
import { listarSetoresGerenciados } from "@/lib/setores";
import { getIniciais } from "@/lib/iniciais";
import { CATEGORIAS_PDI, listarSituacaoPdiEquipe } from "@/lib/pdi";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/planos-desenvolvimento_/gestao")({
  head: () => ({
    meta: [{ title: "Gestão dos Planos de Desenvolvimento — Orcoma Orkomakers" }],
  }),
  component: GestaoPlanosPage,
});

const COR_EM_DIA = "#38bdf8";
const COR_ATRASADO = "#1e40af";

// Anel com a porcentagem e o rótulo ao lado.
function Anel({
  percentual,
  cor,
  rotulo,
  valor,
}: {
  percentual: number;
  cor: string;
  rotulo: string;
  valor: string;
}) {
  const raio = 18;
  const circunferencia = 2 * Math.PI * raio;
  return (
    <div className="flex items-center gap-2">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
        <circle cx="22" cy="22" r={raio} fill="none" stroke="#1e2a44" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={raio}
          fill="none"
          stroke={cor}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circunferencia}
          strokeDashoffset={circunferencia * (1 - percentual / 100)}
          transform="rotate(-90 22 22)"
        />
        <text x="22" y="25.5" textAnchor="middle" fontSize="10" fontWeight="600" fill="#fff">
          {percentual}%
        </text>
      </svg>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-white">{rotulo}</p>
        <p className="text-xs text-white/70">{valor}</p>
      </div>
    </div>
  );
}

// Card de uma categoria: PDIs ativos, barra de em dia x atrasados e os dois anéis.
function CardCategoria({
  nome,
  emDia,
  atrasados,
}: {
  nome: string;
  emDia: number;
  atrasados: number;
}) {
  const ativos = emDia + atrasados;
  const percentualEmDia = ativos ? Math.round((emDia / ativos) * 100) : 0;
  const percentualAtrasado = ativos ? Math.round((atrasados / ativos) * 100) : 0;
  return (
    <div className="rounded-2xl border border-panel-active bg-background p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-display text-xl font-semibold text-white">{nome}</p>
        <span className="shrink-0 text-sm text-white/70">{ativos} ativos</span>
      </div>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#0b2a5a]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${percentualEmDia}%`, backgroundColor: COR_EM_DIA }}
        />
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-4">
        <Anel
          percentual={percentualEmDia}
          cor={COR_EM_DIA}
          rotulo="Em dia"
          valor={`${emDia} Planos`}
        />
        <Anel
          percentual={percentualAtrasado}
          cor={COR_ATRASADO}
          rotulo="Atrasados"
          valor={`${atrasados} Planos`}
        />
      </div>
    </div>
  );
}

// Card da pessoa no formato da referência: foto grande à esquerda e, à direita, nome, cargo e o progresso dos PDIs.
function CardPessoaPdi({
  pessoa,
  ativos,
  concluidos,
  gestor,
  onAbrir,
}: {
  pessoa: ColaboradorDoSetor;
  ativos: number;
  concluidos: number;
  gestor: { nome: string; fotoUrl: string | null };
  onAbrir: () => void;
}) {
  const total = ativos + concluidos;
  const percentual = total ? Math.round((concluidos / total) * 100) : 0;
  const raio = 18;
  const circunferencia = 2 * Math.PI * raio;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onAbrir}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onAbrir();
      }}
      className="flex min-h-[200px] cursor-pointer overflow-hidden rounded-2xl border border-panel-active bg-background transition hover:border-brand"
    >
      <div className="relative w-[40%] shrink-0 overflow-hidden bg-[#0b2a5a]">
        {pessoa.fotoUrl ? (
          <img src={pessoa.fotoUrl} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center font-display text-3xl font-bold text-white/80">
            {getIniciais(pessoa.nome) || "—"}
          </span>
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-gradient-to-r from-transparent to-background"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <p className="truncate font-display text-xl font-semibold text-white">{pessoa.nome}</p>
        <p className="truncate text-base text-white/70">{pessoa.cargoVisivel || "Sem cargo"}</p>
        <div className="mt-2 flex min-w-0 items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-panel-active bg-panel text-[11px] font-semibold text-brand">
            {gestor.fotoUrl ? (
              <img src={gestor.fotoUrl} alt="" loading="lazy" className="size-full object-cover" />
            ) : (
              getIniciais(gestor.nome) || "—"
            )}
          </span>
          <span className="truncate text-sm text-white/80">{gestor.nome}</span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <span className="text-sm text-white/70">
            {ativos} {ativos === 1 ? "PDI ativo" : "PDIs ativos"}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-white/70">Concluídos</span>
            <svg width="56" height="56" viewBox="0 0 44 44" aria-hidden>
              <circle cx="22" cy="22" r={raio} fill="none" stroke="#1e2a44" strokeWidth="4" />
              <circle
                cx="22"
                cy="22"
                r={raio}
                fill="none"
                stroke="#22c55e"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={circunferencia}
                strokeDashoffset={circunferencia * (1 - percentual / 100)}
                transform="rotate(-90 22 22)"
              />
              <text x="22" y="25.5" textAnchor="middle" fontSize="10" fontWeight="600" fill="#fff">
                {percentual}%
              </text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

// Primeira etapa: escolher qual colaborador vai receber o plano.
function SeletorPessoaPdi({
  aberto,
  membros,
  gestor,
  onFechar,
  onEscolher,
}: {
  aberto: boolean;
  membros: ColaboradorDoSetor[];
  gestor: { nome: string; fotoUrl: string | null };
  onFechar: () => void;
  onEscolher: (email: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const filtrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return termo
      ? membros.filter((p) => p.nome.toLocaleLowerCase("pt-BR").includes(termo))
      : membros;
  }, [membros, busca]);

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90vh] w-[94vw] max-w-[1000px] overflow-hidden border-panel-active bg-panel">
        <DialogHeader>
          <DialogTitle className="text-foreground">
            Escolha qual colaborador irá realizar esse plano
          </DialogTitle>
          <p className="text-sm text-white/70">
            Escolha quem vai fazer este desenvolvimento individual.
          </p>
        </DialogHeader>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60"
              aria-hidden
            />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Busque por uma pessoa"
              className="pl-9"
            />
          </div>
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-brand px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand/10"
          >
            <Filter className="size-4" aria-hidden /> Filtros
          </button>
        </div>

        {filtrados.length === 0 ? (
          <p className="mt-4 text-sm text-white/80">Nenhuma pessoa encontrada.</p>
        ) : (
          <ul className="mt-4 grid max-h-[60vh] gap-3 overflow-y-auto pr-2">
            {filtrados.map((pessoa) => (
              <li
                key={pessoa.id}
                className="flex items-stretch overflow-hidden rounded-xl border border-panel-active bg-background"
              >
                <span className="flex w-24 shrink-0 items-center justify-center overflow-hidden bg-[#0b2a5a] font-display text-xl font-bold text-white/80">
                  {pessoa.fotoUrl ? (
                    <img
                      src={pessoa.fotoUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : (
                    getIniciais(pessoa.nome) || "—"
                  )}
                </span>
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-3">
                  <p className="truncate font-semibold text-white">{pessoa.nome}</p>
                  <p className="truncate text-sm text-white/70">
                    {pessoa.cargoVisivel || "Sem cargo"}
                  </p>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-panel-active bg-panel text-[8px] font-semibold text-brand">
                      {gestor.fotoUrl ? (
                        <img src={gestor.fotoUrl} alt="" className="size-full object-cover" />
                      ) : (
                        getIniciais(gestor.nome) || "—"
                      )}
                    </span>
                    <span className="truncate text-xs text-white/80">{gestor.nome}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center pr-4">
                  <button
                    type="button"
                    onClick={() => onEscolher(pessoa.email)}
                    className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110"
                  >
                    Criar plano de desenvolvimento
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

const PALETA = [
  "#3b82f6",
  "#ef4444",
  "#f59e0b",
  "#22c55e",
  "#a855f7",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#6366f1",
  "#14b8a6",
  "#e11d48",
];

// Pizza com a quantidade de planos por departamento e a legenda ao lado.
function GraficoDepartamentos({ dados }: { dados: { nome: string; quantidade: number }[] }) {
  const total = dados.reduce((acc, d) => acc + d.quantidade, 0);
  return (
    <div className="min-w-0 rounded-2xl border border-panel-active bg-panel p-5">
      <p className="font-display text-lg font-semibold text-white">
        Todos os planos por departamento
      </p>
      {total === 0 ? (
        <p className="mt-6 text-sm text-white/80">Nenhum plano na equipe ainda.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-4 xl:flex-row xl:items-center">
          <div className="h-72 min-w-0 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dados}
                  dataKey="quantidade"
                  nameKey="nome"
                  outerRadius="90%"
                  stroke="none"
                >
                  {dados.map((d, i) => (
                    <Cell key={d.nome} fill={PALETA[i % PALETA.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(valor: number) => `${valor} planos`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="grid min-w-0 gap-1.5 text-xs text-white/80 xl:w-64">
            {dados.map((d, i) => (
              <li key={d.nome} className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: PALETA[i % PALETA.length] }}
                  aria-hidden
                />
                <span className="truncate">{d.nome}</span>
                <span className="ml-auto shrink-0 text-white/60">
                  {Math.round((d.quantidade / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function GestaoPlanosPage() {
  const { data: usuario, isPending } = useUsuarioLogado();
  const email = usuario?.email ?? "";
  // Gestor de setor (vínculo em setor_gestores) também acessa a gestão, para a equipe desse setor.
  const setoresGerenciados = useQuery({
    queryKey: ["setores-gerenciados", email],
    queryFn: () => listarSetoresGerenciados(email),
    enabled: Boolean(email),
  });
  const podeVer = podeVerVisaoGestor(usuario) || (setoresGerenciados.data?.length ?? 0) > 0;
  const queryClient = useQueryClient();
  const [escolhendoPessoa, setEscolhendoPessoa] = useState(false);
  const [criandoPdi, setCriandoPdi] = useState(false);
  const [pessoaEscolhida, setPessoaEscolhida] = useState("");
  const [pessoaVista, setPessoaVista] = useState<PessoaPdi | null>(null);
  const [aba, setAba] = useState<"ativos" | "finalizados">("ativos");
  const [busca, setBusca] = useState("");

  const equipe = useQuery({
    queryKey: ["planos-gestao-equipe", email],
    queryFn: () => listarEquipePdiDoGestor(email),
    enabled: podeVer && Boolean(email),
  });
  const situacoes = useQuery({
    queryKey: ["planos-gestao-situacao", email],
    queryFn: listarSituacaoPdiEquipe,
    enabled: podeVer && Boolean(email),
  });

  // Por categoria: PDIs em dia (em desenvolvimento no prazo) e atrasados (prazo vencido sem finalizar).
  const porCategoria = useMemo(
    () =>
      CATEGORIAS_PDI.map((nome) => {
        const linhas = (situacoes.data ?? []).filter((l) => l.categoria === nome);
        const soma = (situacao: string) =>
          linhas.filter((l) => l.situacao === situacao).reduce((acc, l) => acc + l.quantidade, 0);
        return { nome, emDia: soma("em_desenvolvimento"), atrasados: soma("pendencia") };
      }),
    [situacoes.data],
  );

  const totalAtivos = porCategoria.reduce((acc, c) => acc + c.emDia + c.atrasados, 0);
  const totalFinalizados = (situacoes.data ?? [])
    .filter((l) => l.situacao === "concluido")
    .reduce((acc, l) => acc + l.quantidade, 0);

  // Por pessoa: PDIs ativos (em dia ou atrasados) e concluídos, a partir da contagem do banco.
  const pdisPorPessoa = useMemo(() => {
    const mapa: Record<string, { ativos: number; concluidos: number }> = {};
    for (const linha of situacoes.data ?? []) {
      const chave = linha.colaboradorEmail.toLowerCase();
      const atual = mapa[chave] ?? { ativos: 0, concluidos: 0 };
      if (linha.situacao === "concluido") atual.concluidos += linha.quantidade;
      else atual.ativos += linha.quantidade;
      mapa[chave] = atual;
    }
    return mapa;
  }, [situacoes.data]);

  // Quantidade de planos por departamento (todos os planos da equipe, ativos e finalizados).
  const dadosDepartamento = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const linha of situacoes.data ?? []) {
      const nome = linha.departamento || "Sem departamento";
      mapa[nome] = (mapa[nome] ?? 0) + linha.quantidade;
    }
    return Object.entries(mapa)
      .map(([nome, quantidade]) => ({ nome, quantidade }))
      .sort((a, b) => b.quantidade - a.quantidade);
  }, [situacoes.data]);

  const membros = useMemo(
    () =>
      ordenarPorGraduacao(equipe.data ?? []).filter(
        (p) => p.email.toLowerCase() !== email.toLowerCase(),
      ),
    [equipe.data, email],
  );
  const membrosFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return termo
      ? membros.filter((p) => p.nome.toLocaleLowerCase("pt-BR").includes(termo))
      : membros;
  }, [membros, busca]);

  const opcoesPdi = useMemo(
    () =>
      membros.map((p) => ({
        email: p.email,
        nome: p.nome,
        cargo: p.cargoVisivel,
        fotoUrl: p.fotoUrl,
      })),
    [membros],
  );

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="rounded-2xl border border-panel-active bg-panel p-6 sm:p-8">
          <header className="flex items-start gap-3">
            <Settings className="mt-1 size-6 shrink-0 text-brand" aria-hidden />
            <div>
              <h1 className="font-display text-3xl font-semibold text-white">
                Gestão dos Planos de Desenvolvimento
              </h1>
              <p className="mt-2 text-sm text-white/80">Acompanhe os PDIs da sua equipe.</p>
            </div>
          </header>

          {isPending ? (
            <p className="mt-8 text-sm text-white/80">Carregando...</p>
          ) : !podeVer ? (
            <p className="mt-8 text-sm text-white/80">
              Esta tela é restrita a gestores, administradores e ao desenvolvedor do sistema.
            </p>
          ) : (
            <>
              <div className="mt-8 grid gap-4 md:grid-cols-3">
                {porCategoria.map((c) => (
                  <CardCategoria
                    key={c.nome}
                    nome={c.nome}
                    emDia={c.emDia}
                    atrasados={c.atrasados}
                  />
                ))}
              </div>
              {situacoes.isError ? (
                <p className="mt-3 text-sm text-red-400">
                  Não consegui carregar os PDIs da equipe.
                </p>
              ) : null}

              <div className="mt-8 rounded-2xl border border-panel-active bg-background p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex rounded-lg border border-panel-active bg-panel p-1 text-sm font-semibold">
                    <button
                      type="button"
                      onClick={() => setAba("ativos")}
                      className={cn(
                        "rounded-md px-4 py-1.5 transition",
                        aba === "ativos" ? "bg-brand text-slate-900" : "text-white/70",
                      )}
                    >
                      Ativos ({totalAtivos})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAba("finalizados")}
                      className={cn(
                        "rounded-md px-4 py-1.5 transition",
                        aba === "finalizados" ? "bg-brand text-slate-900" : "text-white/70",
                      )}
                    >
                      Finalizados ({totalFinalizados})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEscolhendoPessoa(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:brightness-110"
                  >
                    <Plus className="size-4" aria-hidden /> Criar um novo plano de desenvolvimento
                  </button>
                </div>

                <div className="mt-4 grid gap-6 lg:grid-cols-2">
                  <div className="min-w-0">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60"
                        aria-hidden
                      />
                      <Input
                        value={busca}
                        onChange={(e) => setBusca(e.target.value)}
                        placeholder="Busque por uma pessoa"
                        className="pl-9"
                      />
                    </div>

                    {equipe.isPending ? (
                      <p className="mt-6 text-sm text-white/80">Carregando equipe...</p>
                    ) : equipe.isError ? (
                      <p className="mt-6 text-sm text-red-400">Não consegui carregar a equipe.</p>
                    ) : membrosFiltrados.length === 0 ? (
                      <p className="mt-6 text-sm text-white/80">
                        {membros.length === 0
                          ? "Nenhum colaborador ativo na sua equipe."
                          : "Nenhuma pessoa encontrada com essa busca."}
                      </p>
                    ) : (
                      <ul className="mt-5 grid max-h-[70vh] gap-4 overflow-y-auto pr-2">
                        {membrosFiltrados.map((pessoa) => {
                          const pdis = pdisPorPessoa[pessoa.email.toLowerCase()] ?? {
                            ativos: 0,
                            concluidos: 0,
                          };
                          return (
                            <li key={pessoa.id}>
                              <CardPessoaPdi
                                pessoa={pessoa}
                                ativos={pdis.ativos}
                                concluidos={pdis.concluidos}
                                onAbrir={() =>
                                  setPessoaVista({
                                    email: pessoa.email,
                                    nome: pessoa.nome,
                                    cargo: pessoa.cargoVisivel,
                                    fotoUrl: pessoa.fotoUrl,
                                  })
                                }
                                gestor={{
                                  nome: usuario?.nome ?? "",
                                  fotoUrl: usuario?.fotoUrl ?? null,
                                }}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <GraficoDepartamentos dados={dadosDepartamento} />
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {pessoaVista ? (
        <VerPdiLiderado pessoa={pessoaVista} onFechar={() => setPessoaVista(null)} />
      ) : null}

      <SeletorPessoaPdi
        aberto={escolhendoPessoa}
        membros={membros}
        gestor={{ nome: usuario?.nome ?? "", fotoUrl: usuario?.fotoUrl ?? null }}
        onFechar={() => setEscolhendoPessoa(false)}
        onEscolher={(email) => {
          setPessoaEscolhida(email);
          setEscolhendoPessoa(false);
          setCriandoPdi(true);
        }}
      />

      <CriarPdiEquipeDialog
        key={pessoaEscolhida}
        aberto={criandoPdi}
        membros={opcoesPdi}
        pessoaInicial={pessoaEscolhida}
        gestor={{ nome: usuario?.nome ?? "", fotoUrl: usuario?.fotoUrl ?? null }}
        onFechar={() => setCriandoPdi(false)}
        onCriado={() => queryClient.invalidateQueries({ queryKey: ["planos-gestao-situacao"] })}
      />
    </div>
  );
}
