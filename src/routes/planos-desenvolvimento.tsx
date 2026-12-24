import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, CheckCircle2, ClipboardCheck, Circle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { CriarPlanoDialog } from "@/components/pdi/criar-plano-dialog";
import { CartaoColaborador } from "@/components/ferias/cartao-colaborador";
import { PerfilColaboradorDialog } from "@/components/perfil/perfil-colaborador-dialog";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { podeProgramarFerias, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { listarEquipePdiDoGestor, ordenarPorGraduacao } from "@/lib/colaboradores-diretorio";
import { listarSetoresGerenciados } from "@/lib/setores";
import { buscarPessoasOrganograma } from "@/lib/organograma-dados";
import {
  alternarObjetivoPdi,
  excluirPlanoPdi,
  formatarDataISO,
  hojeISO,
  listarExclusoesPdi,
  listarPdiLiderado,
  listarPlanosPdi,
  situacaoPlano,
  type ObjetivoPdi,
  type PlanoLiderado,
  type PlanoPdi,
  type TarefaLiderado,
} from "@/lib/pdi";
import { sanitizarComunicadoHtml } from "@/lib/sanitizar-comunicado";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/planos-desenvolvimento")({
  head: () => ({
    meta: [{ title: "Planos de Desenvolvimento — Orcoma Orkomakers" }],
  }),
  component: PlanosDesenvolvimento,
});

const ABAS = ["Ativos", "Finalizados", "Expirados"] as const;
type Aba = (typeof ABAS)[number];

// Um plano da lista: o próprio gestor (editável) ou um liderado da equipe (só leitura).
type ItemPlano =
  | {
      tipo: "proprio";
      chave: string;
      situacao: Aba;
      plano: PlanoPdi;
      donoEmail: string;
      donoNome: string;
    }
  | {
      tipo: "equipe";
      chave: string;
      situacao: Aba;
      plano: PlanoLiderado;
      donoEmail: string;
      donoNome: string;
    };

// Mesma regra de situacaoPlano, para os planos lidos da equipe.
function situacaoLiderado(plano: PlanoLiderado): Aba {
  if (plano.finalizado) return "Finalizados";
  if (plano.prazo && plano.prazo < hojeISO()) return "Expirados";
  return "Ativos";
}

// Abrir e fechar: a altura cresce ou encolhe, com fade. Usado em todo conteúdo que abre ao clicar.
const TRANSICAO_ABERTURA = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: { duration: 0.25, ease: "easeInOut" as const },
};

// Tarefa de um liderado, no formato de sub-card: título, tipo, barra azul e chevron que mostra o detalhe.
function CartaoTarefaEquipe({ tarefa }: { tarefa: TarefaLiderado }) {
  const [aberta, setAberta] = useState(false);
  const percentual = tarefa.concluido ? 100 : 0;
  return (
    <div className="grid gap-2 rounded-xl border border-panel-active bg-background p-4">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={aberta}
        onClick={() => setAberta((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setAberta((v) => !v);
          }
        }}
        className="flex cursor-pointer items-start justify-between gap-3"
      >
        <div className="min-w-0">
          <p className="font-semibold text-white">{tarefa.descricao}</p>
          {tarefa.tipo ? <p className="text-xs text-white/60">{tarefa.tipo}</p> : null}
        </div>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-white/60 transition-transform",
            aberta && "rotate-180",
          )}
          aria-hidden
        />
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-blue-600" style={{ width: `${percentual}%` }} />
      </div>
      <div className="flex items-center justify-between text-xs text-white/70">
        <span className="font-semibold text-blue-400">{percentual}%</span>
        <span>{tarefa.concluido ? "Concluída" : "Pendente"}</span>
      </div>
      <AnimatePresence initial={false}>
        {aberta && tarefa.detalhe ? (
          <motion.div key="detalhe" {...TRANSICAO_ABERTURA} className="overflow-hidden">
            <div
              className="text-sm text-white/80 [overflow-wrap:anywhere] [&_a]:text-brand [&_a]:underline [&_li]:list-item [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: sanitizarComunicadoHtml(tarefa.detalhe) }}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// Cabeçalho de um plano na lista: título, datas, etiquetas (tipo e categoria) e barra de progresso.
function CabecalhoPlano({
  titulo,
  dono,
  tipo,
  categoria,
  dataInicio,
  prazo,
  feitos,
  total,
  rotulo,
  acao,
  aberto,
  aoAlternar,
}: {
  titulo: string;
  dono?: string;
  tipo: string | null;
  categoria: string | null;
  dataInicio: string | null;
  prazo: string | null;
  feitos: number;
  total: number;
  rotulo: string;
  acao?: ReactNode;
  aberto: boolean;
  aoAlternar: () => void;
}) {
  const percentual = total ? Math.round((feitos / total) * 100) : 0;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={aberto}
      onClick={aoAlternar}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          aoAlternar();
        }
      }}
      className="cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {dono ? (
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">{dono}</p>
          ) : null}
          <h3 className="font-medium uppercase text-white">{titulo}</h3>
          <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-white/70">
            {dataInicio ? <span>Iniciou {formatarDataISO(dataInicio)}</span> : null}
            {prazo ? <span>Previsto {formatarDataISO(prazo)}</span> : null}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-start justify-end gap-2">
          {tipo ? (
            <span className="rounded bg-brand px-2 py-0.5 text-xs font-semibold text-slate-900">
              {tipo}
            </span>
          ) : null}
          {categoria ? (
            <span className="rounded bg-brand px-2 py-0.5 text-xs font-semibold text-slate-900">
              {categoria}
            </span>
          ) : null}
          {acao ? (
            <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              {acao}
            </span>
          ) : null}
          <ChevronDown
            className={cn("size-4 text-white/60 transition-transform", aberto && "rotate-180")}
            aria-hidden
          />
        </div>
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-green-600" style={{ width: `${percentual}%` }} />
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-white/70">
        <span className="font-semibold text-green-500">{percentual}%</span>
        <span>
          {feitos} de {total} {rotulo}
        </span>
      </div>
    </div>
  );
}

function PlanosDesenvolvimento() {
  const [aba, setAba] = useState<Aba>("Ativos");
  // "todos" mostra o próprio gestor e a equipe; senão, o e-mail de uma pessoa.
  const [pessoaFiltro, setPessoaFiltro] = useState<string>("todos");
  // Perfil aberto pelo olho de um cartão da equipe (só leitura).
  const [perfilAberto, setPerfilAberto] = useState<string | null>(null);
  const { data: usuario, isPending: carregandoUsuario } = useUsuarioLogado();
  const emailUsuario = usuario?.email ?? "";
  const queryClient = useQueryClient();
  const [criarAberto, setCriarAberto] = useState(false);
  // Cards da lista: o conteúdo (tarefas ou objetivos) aparece ao clicar no card.
  const [cardsAbertos, setCardsAbertos] = useState<Set<string>>(() => new Set());
  function alternarCard(chave: string) {
    setCardsAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(chave)) proximo.delete(chave);
      else proximo.add(chave);
      return proximo;
    });
  }
  const { data: exclusoes = [] } = useQuery({
    queryKey: ["pdi-exclusoes", emailUsuario],
    queryFn: () => listarExclusoesPdi(emailUsuario),
    enabled: Boolean(emailUsuario),
  });

  const { data: planos = [] } = useQuery({
    queryKey: ["pdi-planos", emailUsuario],
    queryFn: () => listarPlanosPdi(emailUsuario),
    enabled: Boolean(emailUsuario),
  });

  async function recarregar() {
    await queryClient.invalidateQueries({ queryKey: ["pdi-planos"] });
    await queryClient.invalidateQueries({ queryKey: ["pdi-resumo"] });
  }
  async function alternar(plano: PlanoPdi, objetivo: ObjetivoPdi) {
    try {
      await alternarObjetivoPdi(plano, objetivo);
      await recarregar();
    } catch {
      toast.error("Não foi possível atualizar o objetivo.");
    }
  }
  async function excluir(plano: PlanoPdi) {
    if (!window.confirm(`Excluir o plano "${plano.titulo}"?`)) return;
    try {
      await excluirPlanoPdi(plano.id);
      await recarregar();
    } catch {
      toast.error("Não foi possível excluir o plano.");
    }
  }
  // Mesma regra da Programação de Férias: quem gerencia vê a própria equipe; os demais, a do gestor direto.
  // A equipe sempre inclui o próprio usuário, que aparece destacado.
  const gestorDoUsuario = usuario?.gestorDiretoEmail || emailUsuario;
  // Quem gerencia um setor (vínculo em setor_gestores) também vê a equipe desse setor, além dos liderados diretos.
  const setoresGerenciados = useQuery({
    queryKey: ["setores-gerenciados", emailUsuario],
    queryFn: () => listarSetoresGerenciados(emailUsuario),
    enabled: Boolean(emailUsuario),
  });
  const gerenciaEquipe = podeProgramarFerias(usuario) || (setoresGerenciados.data?.length ?? 0) > 0;
  const emailGestor = gerenciaEquipe ? emailUsuario : gestorDoUsuario;
  const organograma = useQuery({
    queryKey: ["organograma"],
    queryFn: buscarPessoasOrganograma,
    enabled: Boolean(emailGestor),
  });
  const equipeDireta = useQuery({
    queryKey: ["equipe-pdi", emailGestor],
    queryFn: () => listarEquipePdiDoGestor(emailGestor),
    enabled: Boolean(emailGestor),
  });
  const lider = organograma.data?.find(
    (pessoa) => pessoa.email.trim().toLowerCase() === emailGestor.trim().toLowerCase(),
  );
  const equipe = useMemo(
    () =>
      ordenarPorGraduacao(equipeDireta.data ?? []).filter(
        (pessoa) => pessoa.email !== lider?.email,
      ),
    [equipeDireta.data, lider?.email],
  );
  const carregandoEquipe =
    carregandoUsuario || equipeDireta.isPending || setoresGerenciados.isPending || organograma.isPending;
  const erroEquipe = equipeDireta.isError || organograma.isError;

  // Planos da equipe: só para quem é líder (o RPC pdi_planos_liderado aceita só liderados diretos).
  const podeVerPlanosEquipe = Boolean(emailUsuario) && emailGestor === emailUsuario;
  const planosEquipe = useQueries({
    queries: equipe.map((pessoa) => ({
      queryKey: ["pdi-liderado", pessoa.email],
      queryFn: () => listarPdiLiderado(pessoa.email),
      enabled: podeVerPlanosEquipe,
    })),
  });
  const itens: ItemPlano[] = [
    ...planos.map((plano): ItemPlano => ({
      tipo: "proprio",
      chave: `eu-${plano.id}`,
      situacao: situacaoPlano(plano),
      plano,
      donoEmail: emailUsuario,
      donoNome: usuario?.nome ?? "Você",
    })),
    ...(podeVerPlanosEquipe
      ? equipe.flatMap((pessoa, i) =>
          (planosEquipe[i]?.data ?? []).map((plano): ItemPlano => ({
            tipo: "equipe",
            chave: `${pessoa.email}-${plano.id}`,
            situacao: situacaoLiderado(plano),
            plano,
            donoEmail: pessoa.email,
            donoNome: pessoa.nome,
          })),
        )
      : []),
  ];
  const itensDaAba = itens.filter(
    (item) =>
      item.situacao === aba && (pessoaFiltro === "todos" || item.donoEmail === pessoaFiltro),
  );

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 space-y-6 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="rounded-2xl border border-panel-active bg-panel p-6">
          <h1 className="font-display text-xl font-semibold text-white">Meu Desenvolvimento</h1>
        </section>

        {exclusoes.length > 0 ? (
          <section className="grid gap-3 rounded-2xl border border-red-400/40 bg-panel p-6">
            <h2 className="font-display text-lg font-semibold text-white">
              PDIs excluídos pelo gestor
            </h2>
            {exclusoes.map((exclusao) => (
              <div
                key={exclusao.id}
                className="grid gap-1 rounded-xl border border-panel-active bg-background p-4"
              >
                <p className="font-semibold text-white">
                  {exclusao.planoTitulo || "PDI sem título"}
                  {exclusao.planoCategoria ? (
                    <span className="ml-2 text-sm font-normal text-white/60">
                      {exclusao.planoCategoria}
                    </span>
                  ) : null}
                </p>
                <p className="text-sm text-white/80">
                  <span className="font-semibold text-white">Motivo: </span>
                  {exclusao.motivo}
                </p>
                <p className="text-xs text-white/50">
                  Excluído em {new Date(exclusao.excluidoEm).toLocaleDateString("pt-BR")}
                </p>
              </div>
            ))}
          </section>
        ) : null}

        <section className="rounded-2xl border border-panel-active bg-panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" className="flex gap-1 rounded-lg bg-background p-1">
              {ABAS.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={aba === item}
                  onClick={() => setAba(item)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-semibold transition",
                    aba === item ? "bg-brand text-slate-900" : "text-white hover:bg-panel-active",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
            {podeVerPlanosEquipe && equipe.length > 0 ? (
              <div className="grid gap-1">
                <label htmlFor="filtro-pessoa-pdi" className="text-xs font-semibold text-white/70">
                  Pessoa
                </label>
                <select
                  id="filtro-pessoa-pdi"
                  value={pessoaFiltro}
                  onChange={(e) => setPessoaFiltro(e.target.value)}
                  className="rounded-lg border border-panel-active bg-background px-3 py-2 text-sm text-white outline-none focus:border-brand"
                >
                  <option value="todos">Eu e minha equipe</option>
                  <option value={emailUsuario}>Só eu</option>
                  {equipe.map((pessoa) => (
                    <option key={pessoa.email} value={pessoa.email}>
                      {pessoa.nome}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setCriarAberto(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110"
            >
              <Plus className="size-4" aria-hidden />
              Criar um plano
            </button>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
            <div
              className={cn(
                "flex min-h-[26rem] flex-col rounded-2xl bg-background p-6",
                itensDaAba.length === 0 && "items-center justify-center p-8 text-center",
              )}
            >
              {itensDaAba.length > 0 ? (
                <ul className="grid gap-4">
                  {itensDaAba.map((item) => {
                    if (item.tipo === "equipe") {
                      const tarefas = item.plano.blocos.flatMap((b) => b.tarefas);
                      const feitasEquipe = tarefas.filter((t) => t.concluido).length;
                      return (
                        <li
                          key={item.chave}
                          className="rounded-xl border border-panel-active bg-panel p-4"
                        >
                          <CabecalhoPlano
                            titulo={item.plano.titulo}
                            dono={item.donoNome}
                            tipo={item.plano.tipo}
                            categoria={item.plano.categoria}
                            dataInicio={item.plano.dataInicio}
                            prazo={item.plano.prazo}
                            feitos={feitasEquipe}
                            total={tarefas.length}
                            rotulo="tarefas"
                            aberto={cardsAbertos.has(item.chave)}
                            aoAlternar={() => alternarCard(item.chave)}
                          />
                          <AnimatePresence initial={false}>
                            {cardsAbertos.has(item.chave) ? (
                              <motion.div
                                key="corpo"
                                {...TRANSICAO_ABERTURA}
                                className="overflow-hidden"
                              >
                                <div className="mt-3 grid gap-5">
                                  {item.plano.blocos.map((bloco, i) => (
                                    <div key={`${bloco.titulo}-${i}`} className="grid gap-3">
                                      <div>
                                        {bloco.titulo ? (
                                          <p className="font-semibold text-white">{bloco.titulo}</p>
                                        ) : null}
                                        {bloco.descricao ? (
                                          <p className="text-sm text-white/70">{bloco.descricao}</p>
                                        ) : null}
                                      </div>
                                      {bloco.tarefas.map((tarefa) => (
                                        <CartaoTarefaEquipe key={tarefa.id} tarefa={tarefa} />
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              </motion.div>
                            ) : null}
                          </AnimatePresence>
                        </li>
                      );
                    }
                    const plano = item.plano;
                    const feitos = plano.objetivos.filter((o) => o.concluido).length;
                    return (
                      <li
                        key={plano.id}
                        className="rounded-xl border border-panel-active bg-panel p-4"
                      >
                        <CabecalhoPlano
                          titulo={plano.titulo}
                          tipo={plano.tipo}
                          categoria={plano.categoria}
                          dataInicio={plano.dataInicio}
                          prazo={plano.prazo}
                          feitos={feitos}
                          total={plano.objetivos.length}
                          rotulo="objetivos"
                          aberto={cardsAbertos.has(`eu-${plano.id}`)}
                          aoAlternar={() => alternarCard(`eu-${plano.id}`)}
                          acao={
                            <button
                              type="button"
                              aria-label={`Excluir o plano ${plano.titulo}`}
                              onClick={() => excluir(plano)}
                              className="rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white"
                            >
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          }
                        />
                        <AnimatePresence initial={false}>
                          {cardsAbertos.has(`eu-${plano.id}`) ? (
                            <motion.div
                              key="objetivos"
                              {...TRANSICAO_ABERTURA}
                              className="overflow-hidden"
                            >
                              <ul className="mt-3 grid gap-2">
                                {plano.objetivos.map((objetivo) => (
                                  <li key={objetivo.id}>
                                    <label className="flex cursor-pointer items-start gap-2 text-sm text-white">
                                      <input
                                        type="checkbox"
                                        checked={objetivo.concluido}
                                        onChange={() => alternar(plano, objetivo)}
                                        className="mt-0.5 size-4 accent-[var(--color-brand,#facc15)]"
                                      />
                                      <span
                                        className={cn(
                                          objetivo.concluido && "text-white/50 line-through",
                                        )}
                                      >
                                        {objetivo.descricao}
                                        {objetivo.prazo ? (
                                          <span className="ml-2 text-xs text-white/60">
                                            até {formatarDataISO(objetivo.prazo)}
                                          </span>
                                        ) : null}
                                      </span>
                                    </label>
                                  </li>
                                ))}
                              </ul>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </li>
                    );
                  })}
                </ul>
              ) : itens.length === 0 ? (
                <>
                  <div className="flex size-40 items-center justify-center rounded-full bg-panel-active">
                    <ClipboardCheck className="size-16 text-brand" aria-hidden />
                  </div>
                  <p className="mt-6 font-semibold text-white">Nenhum plano ativo no momento</p>
                  <p className="mt-1 text-sm text-white">
                    Crie um plano para transformar seus objetivos em próximos passos.
                  </p>
                </>
              ) : (
                <p className="text-sm text-white">Nenhum plano em "{aba}".</p>
              )}
            </div>

            <aside className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Minha equipe</h2>
                {carregandoEquipe ? (
                  <p className="mt-3 text-sm text-white/70">Carregando…</p>
                ) : erroEquipe ? (
                  <p className="mt-3 text-sm text-red-400">Não consegui carregar a equipe.</p>
                ) : (
                  <div className="mt-3 grid gap-6">
                    {lider && (
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/70">
                          Líder
                        </p>
                        <CartaoColaborador
                          lider
                          voce={lider.email === emailUsuario}
                          nome={lider.nome}
                          cargo={lider.cargo}
                          fotoUrl={lider.fotoUrl ?? ""}
                          dataAdmissao={lider.dataAdmissao}
                          aoVerPerfil={() => setPerfilAberto(lider.email)}
                        />
                      </div>
                    )}
                    {equipe.length > 0 && (
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/70">
                          Equipe
                        </p>
                        <ul className="grid gap-3">
                          {equipe.map((pessoa) => (
                            <li key={pessoa.id}>
                              <CartaoColaborador
                                voce={pessoa.email === emailUsuario}
                                nome={pessoa.nome}
                                cargo={pessoa.cargoVisivel}
                                fotoUrl={pessoa.fotoUrl}
                                dataAdmissao={pessoa.dataAdmissao}
                                subLider={pessoa.subliderArea}
                                aoVerPerfil={() => setPerfilAberto(pessoa.email)}
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {!lider && equipe.length === 0 && (
                      <p className="rounded-xl bg-background p-3 text-sm text-white">
                        Nenhum colaborador ativo encontrado na sua equipe.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </section>
      </main>
      <CriarPlanoDialog
        aberto={criarAberto}
        email={emailUsuario}
        onFechar={() => setCriarAberto(false)}
        onCriado={recarregar}
      />
      <PerfilColaboradorDialog email={perfilAberto} onFechar={() => setPerfilAberto(null)} />
    </div>
  );
}
