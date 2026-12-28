import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Printer,
  Search,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { DescricaoCargoPrevia, mesAnoAtual } from "@/components/cargos/descricao-cargo-previa";
import {
  podeExcluirCargo,
  podeExcluirDescritivoCargo,
  podeRenomearCargo,
  useUsuarioLogado,
} from "@/hooks/use-usuario-logado";
import {
  EXTRA_VAZIO,
  excluirCargo,
  excluirDescritivoCargo,
  listarCargos,
  renomearCargo,
  temDescritivo,
  salvarDescritivoCargo,
  type CampoExtra,
  type Cargo,
  type ChaveTexto,
  type DescritivoDetalhes,
} from "@/lib/cargos";

export const Route = createFileRoute("/descritivo-cargos")({
  head: () => ({
    meta: [{ title: "Descritivo de Cargos — Orcoma Orkomakers" }],
  }),
  component: DescritivoCargosPage,
});

const CAMPO =
  "h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand";

// Ordem da lista: cargo (A-Z, padrão), setor (A-Z, e dentro do setor por cargo) ou hierarquia (a ordem de listarCargos).
type OrdemCargos = "nome" | "setor" | "hierarquia";

function DescritivoCargosPage() {
  const queryClient = useQueryClient();
  const [busca, setBusca] = useState("");
  const [setorFiltro, setSetorFiltro] = useState("");
  const [ordem, setOrdem] = useState<OrdemCargos>("nome");
  const [renomeando, setRenomeando] = useState<Cargo | null>(null);
  const [novoNome, setNovoNome] = useState("");
  const [renomeandoSalvando, setRenomeandoSalvando] = useState(false);
  const [editando, setEditando] = useState<Cargo | null>(null);
  const [porPagina, setPorPagina] = useState<10 | 25>(10);
  const [pagina, setPagina] = useState(1);
  const { data: usuario } = useUsuarioLogado();
  const podeExcluir = podeExcluirDescritivoCargo(usuario);
  const podeApagarCargo = podeExcluirCargo(usuario);
  const [excluindo, setExcluindo] = useState<Cargo | null>(null);
  const [excluindoCargo, setExcluindoCargo] = useState<Cargo | null>(null);
  const [apagando, setApagando] = useState(false);
  const [visualizando, setVisualizando] = useState<Cargo | null>(null);
  const [detalhes, setDetalhes] = useState<DescritivoDetalhes | null>(null);
  const [salvando, setSalvando] = useState(false);
  const podeRenomear = podeRenomearCargo(usuario);

  // Ao abrir um documento, o título da aba vira o nome do arquivo: é o nome sugerido ao salvar como PDF.
  useEffect(() => {
    if (!visualizando) return;
    const tituloOriginal = document.title;
    document.title = `Descrição de Cargos - ${visualizando.nome}`;
    return () => {
      document.title = tituloOriginal;
    };
  }, [visualizando]);

  const {
    data: cargos = [],
    isPending,
    isError,
  } = useQuery({ queryKey: ["cargos"], queryFn: listarCargos });

  const setores = useMemo(
    () =>
      Array.from(new Set(cargos.map((c) => c.setor).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      ),
    [cargos],
  );

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return cargos.filter((c) => {
      if (setorFiltro && c.setor !== setorFiltro) return false;
      if (!termo) return true;
      return (
        c.nome.toLowerCase().includes(termo) ||
        c.setor.toLowerCase().includes(termo) ||
        c.descritivo.toLowerCase().includes(termo)
      );
    });
  }, [cargos, busca, setorFiltro]);

  // Área e departamento começam com o setor do cargo, para não digitar de novo.
  function detalhesDoCargo(cargo: Cargo): DescritivoDetalhes {
    const d = cargo.descritivoDetalhes;
    return { ...d, area: d.area || cargo.setor, departamento: d.departamento || cargo.setor };
  }

  const ordenados = useMemo(() => {
    if (ordem === "hierarquia") return filtrados;
    return [...filtrados].sort((a, b) =>
      ordem === "setor"
        ? a.setor.localeCompare(b.setor, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR")
        : a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }, [filtrados, ordem]);

  const totalPaginas = Math.max(1, Math.ceil(ordenados.length / porPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const inicio = (paginaAtual - 1) * porPagina;
  const visiveis = useMemo(
    () => ordenados.slice(inicio, inicio + porPagina),
    [ordenados, inicio, porPagina],
  );

  function abrir(cargo: Cargo) {
    setVisualizando(null);
    setEditando(cargo);
    setDetalhes(detalhesDoCargo(cargo));
  }

  function alterarExtra(indice: number, parte: Partial<CampoExtra>) {
    setDetalhes((atual) =>
      atual
        ? { ...atual, extras: atual.extras.map((e, i) => (i === indice ? { ...e, ...parte } : e)) }
        : atual,
    );
  }

  function adicionarExtra() {
    setDetalhes((atual) =>
      atual ? { ...atual, extras: [...atual.extras, { ...EXTRA_VAZIO }] } : atual,
    );
  }

  function removerExtra(indice: number) {
    setDetalhes((atual) =>
      atual ? { ...atual, extras: atual.extras.filter((_, i) => i !== indice) } : atual,
    );
  }

  function alterar(campo: ChaveTexto, valor: string) {
    setDetalhes((atual) => (atual ? { ...atual, [campo]: valor } : atual));
  }

  function fechar() {
    setEditando(null);
    setDetalhes(null);
  }

  async function confirmarExclusao() {
    if (!excluindo) return;
    setApagando(true);
    try {
      await excluirDescritivoCargo(excluindo.id);
      await queryClient.invalidateQueries({ queryKey: ["cargos"] });
      toast.success("Descritivo excluído.");
      setExcluindo(null);
      setVisualizando(null);
    } catch {
      toast.error("Não foi possível excluir o descritivo.");
    } finally {
      setApagando(false);
    }
  }

  async function confirmarExclusaoCargo() {
    if (!excluindoCargo) return;
    setApagando(true);
    try {
      await excluirCargo(excluindoCargo.id);
      await queryClient.invalidateQueries({ queryKey: ["cargos"] });
      toast.success("Cargo excluído.");
      setExcluindoCargo(null);
      setVisualizando(null);
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : "";
      toast.error(
        mensagem.includes("foreign key") || mensagem.includes("violates")
          ? "Não é possível excluir: este cargo está vinculado a uma vaga."
          : "Não foi possível excluir o cargo.",
      );
    } finally {
      setApagando(false);
    }
  }

  function abrirRenomear(cargo: Cargo) {
    setRenomeando(cargo);
    setNovoNome(cargo.nome);
  }

  async function confirmarRenomear() {
    if (!renomeando) return;
    setRenomeandoSalvando(true);
    try {
      await renomearCargo(renomeando.id, novoNome);
      await queryClient.invalidateQueries({ queryKey: ["cargos"] });
      toast.success("Cargo renomeado.");
      setRenomeando(null);
      setVisualizando(null);
    } catch (erro) {
      // O banco devolve a mensagem em português (nome repetido no setor, sem permissão, nome curto).
      const mensagem = (erro as { message?: string } | null)?.message ?? "";
      toast.error(mensagem || "Não foi possível renomear o cargo.");
    } finally {
      setRenomeandoSalvando(false);
    }
  }

  async function salvar() {
    if (!editando || !detalhes) return;
    setSalvando(true);
    try {
      await salvarDescritivoCargo(editando.id, { ...detalhes, revisao: mesAnoAtual() });
      await queryClient.invalidateQueries({ queryKey: ["cargos"] });
      toast.success("Descritivo salvo.");
      fechar();
    } catch {
      toast.error("Não foi possível salvar o descritivo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="rounded-2xl border border-panel-active bg-panel p-6">
          <h1 className="font-display text-2xl font-bold text-white">Descritivo de Cargos</h1>
          <p className="mt-1 text-sm text-white/80">
            Descreva as atividades e responsabilidades de cada cargo.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <label className="relative min-w-64 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60"
                aria-hidden
              />
              <input
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setPagina(1);
                }}
                placeholder="Buscar por cargo, setor ou descritivo"
                aria-label="Buscar cargo"
                className={`${CAMPO} pl-9`}
              />
            </label>
            <select
              value={setorFiltro}
              onChange={(e) => {
                setSetorFiltro(e.target.value);
                setPagina(1);
              }}
              aria-label="Filtrar por setor"
              className={`${CAMPO} w-auto min-w-52`}
            >
              <option value="">Todos os setores</option>
              {setores.map((setor) => (
                <option key={setor} value={setor}>
                  {setor}
                </option>
              ))}
            </select>
            <select
              value={ordem}
              onChange={(e) => {
                setOrdem(e.target.value as OrdemCargos);
                setPagina(1);
              }}
              aria-label="Ordenar cargos"
              className={`${CAMPO} w-auto min-w-56`}
            >
              <option value="nome">Ordem: cargo (A–Z)</option>
              <option value="setor">Ordem: setor (A–Z)</option>
              <option value="hierarquia">Ordem: hierarquia</option>
            </select>
          </div>

          {isPending ? (
            <p className="mt-6 text-sm text-white/70">Carregando cargos...</p>
          ) : isError ? (
            <p className="mt-6 text-sm text-destructive">Não foi possível carregar os cargos.</p>
          ) : filtrados.length === 0 ? (
            <p className="mt-6 text-sm text-white/70">Nenhum cargo encontrado.</p>
          ) : (
            <ul className="mt-6 flex flex-col gap-3">
              {visiveis.map((cargo) => (
                <li
                  key={cargo.id}
                  className="relative flex gap-4 overflow-hidden rounded-xl border border-panel-active bg-background p-4"
                >
                  {/* Símbolo do sistema ao fundo, com 4% de opacidade. Vem antes do conteúdo, então fica por baixo. */}
                  <img
                    src="/images/logo-orcoma-floww.png"
                    alt=""
                    aria-hidden
                    className="pointer-events-none absolute left-1/2 top-1/2 w-80 max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.04]"
                  />
                  <div className="relative min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h2 className="font-semibold text-white">
                          <button
                            type="button"
                            onClick={() => setVisualizando(cargo)}
                            title="Abrir o documento do cargo"
                            className="rounded text-left transition hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          >
                            {cargo.nome}
                          </button>
                        </h2>
                        <span className="mt-1 inline-block rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-slate-900">
                          {cargo.setor}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {podeRenomear && (
                          <button
                            type="button"
                            onClick={() => abrirRenomear(cargo)}
                            aria-label={`Renomear cargo ${cargo.nome}`}
                            title="Renomear cargo"
                            className="rounded-lg p-2 text-white/70 transition hover:bg-panel-active hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          >
                            <SquarePen className="size-4" aria-hidden />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => abrir(cargo)}
                          aria-label={`Editar descritivo de ${cargo.nome}`}
                          className="rounded-lg p-2 text-white/70 transition hover:bg-panel-active hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <Pencil className="size-4" aria-hidden />
                        </button>
                        {podeApagarCargo && (
                          <button
                            type="button"
                            onClick={() => setExcluindoCargo(cargo)}
                            aria-label={`Excluir cargo ${cargo.nome}`}
                            title="Excluir cargo"
                            className="rounded-lg p-2 text-white/70 transition hover:bg-destructive/20 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                    </div>
                    <p
                      className={`mt-3 whitespace-pre-line text-sm ${cargo.descritivo ? "text-white/85" : "text-white/50"}`}
                    >
                      {cargo.descritivo || "Sem descritivo cadastrado."}
                    </p>
                  </div>
                  <PreviaDoCargo
                    cargo={cargo}
                    detalhes={detalhesDoCargo(cargo)}
                    aoAbrir={() => setVisualizando(cargo)}
                  />
                </li>
              ))}
            </ul>
          )}

          {!isPending && !isError && filtrados.length > 0 && (
            <nav
              aria-label="Paginação"
              className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-white/85"
            >
              <p>
                {inicio + 1}–{Math.min(inicio + porPagina, filtrados.length)} de {filtrados.length}{" "}
                cargos
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2">
                  Por página
                  <select
                    value={porPagina}
                    onChange={(e) => {
                      setPorPagina(Number(e.target.value) as 10 | 25);
                      setPagina(1);
                    }}
                    className={`${CAMPO} h-9 w-auto`}
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPagina(paginaAtual - 1)}
                    disabled={paginaAtual <= 1}
                    aria-label="Página anterior"
                    className="rounded-lg border border-panel-active p-2 text-white transition hover:bg-panel-active disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                  </button>
                  <span className="min-w-24 text-center">
                    Página {paginaAtual} de {totalPaginas}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPagina(paginaAtual + 1)}
                    disabled={paginaAtual >= totalPaginas}
                    aria-label="Próxima página"
                    className="rounded-lg border border-panel-active p-2 text-white transition hover:bg-panel-active disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            </nav>
          )}
        </section>
      </main>

      {visualizando &&
        (() => {
          const d = detalhesDoCargo(visualizando);
          const folha = (
            <DescricaoCargoPrevia
              cargo={visualizando.nome}
              detalhes={d}
              revisao={d.revisao || mesAnoAtual()}
            />
          );
          return (
            <>
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
                role="presentation"
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="documento-titulo"
                  className="flex max-h-[95vh] w-full max-w-4xl flex-col rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2
                        id="documento-titulo"
                        className="font-display text-xl font-semibold text-white"
                      >
                        {visualizando.nome}
                      </h2>
                      <p className="text-sm text-white/80">
                        Descrição de Cargos · {visualizando.setor}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110"
                      >
                        <Printer className="size-4" aria-hidden />
                        Imprimir
                      </button>
                      <button
                        type="button"
                        onClick={() => abrir(visualizando)}
                        className="flex items-center gap-2 rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active"
                      >
                        <Pencil className="size-4" aria-hidden />
                        Editar
                      </button>
                      {podeExcluir && temDescritivo(visualizando) && (
                        <button
                          type="button"
                          onClick={() => setExcluindo(visualizando)}
                          className="flex items-center gap-2 rounded-lg border border-destructive/50 px-4 py-2 text-sm font-semibold text-destructive transition hover:bg-destructive/10"
                        >
                          <Trash2 className="size-4" aria-hidden />
                          Excluir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setVisualizando(null)}
                        aria-label="Fechar"
                        className="rounded-lg border border-panel-active p-2 text-white transition hover:bg-panel-active"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-xl bg-slate-300/20 p-3">
                    {folha}
                  </div>
                </div>
              </div>
              {createPortal(<div className="somente-impressao">{folha}</div>, document.body)}
            </>
          );
        })()}

      {renomeando && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="renomear-cargo-titulo"
            className="w-full max-w-md rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
          >
            <h2
              id="renomear-cargo-titulo"
              className="font-display text-lg font-semibold text-white"
            >
              Renomear cargo
            </h2>
            <p className="mt-2 text-sm text-white/80">
              Setor <strong>{renomeando.setor}</strong>. Os colaboradores deste setor que têm o
              cargo atual passam a ter o novo nome, e continuam vendo o descritivo.
            </p>
            <label className="mt-4 grid gap-1.5 text-sm font-semibold text-white">
              Nome do cargo
              <input
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                maxLength={120}
                autoFocus
                className={`${ENTRADA} h-10`}
              />
            </label>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRenomeando(null)}
                disabled={renomeandoSalvando}
                className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarRenomear}
                disabled={
                  renomeandoSalvando ||
                  novoNome.trim().length < 2 ||
                  novoNome.trim() === renomeando.nome
                }
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {renomeandoSalvando ? "Salvando..." : "Salvar nome"}
              </button>
            </div>
          </div>
        </div>
      )}

      {excluindoCargo && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="excluir-cargo-titulo"
            className="w-full max-w-md rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
          >
            <h2 id="excluir-cargo-titulo" className="font-display text-lg font-semibold text-white">
              Excluir cargo?
            </h2>
            <p className="mt-2 text-sm text-white/80">
              O cargo <strong>{excluindoCargo.nome}</strong>, suas senioridades e o descritivo serão
              apagados. Essa ação não pode ser desfeita.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setExcluindoCargo(null)}
                disabled={apagando}
                className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExclusaoCargo}
                disabled={apagando}
                className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {apagando ? "Excluindo..." : "Excluir cargo"}
              </button>
            </div>
          </div>
        </div>
      )}

      {excluindo && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="excluir-titulo"
            className="w-full max-w-md rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
          >
            <h2 id="excluir-titulo" className="font-display text-lg font-semibold text-white">
              Excluir descritivo?
            </h2>
            <p className="mt-2 text-sm text-white/80">
              O descritivo de <strong>{excluindo.nome}</strong> será apagado. O cargo e as
              senioridades continuam cadastrados. Essa ação não pode ser desfeita.
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setExcluindo(null)}
                disabled={apagando}
                className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExclusao}
                disabled={apagando}
                className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {apagando ? "Excluindo..." : "Excluir"}
              </button>
            </div>
          </div>
        </div>
      )}

      {editando && detalhes && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="descritivo-titulo"
            className="flex max-h-[95vh] w-full max-w-7xl flex-col rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
          >
            <h2 id="descritivo-titulo" className="font-display text-xl font-semibold text-white">
              Descritivo do cargo
            </h2>
            <p className="mt-1 text-sm text-white/80">
              <strong>{editando.nome}</strong> · {editando.setor}
            </p>

            <div className="mt-4 grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
              <div className="grid content-start gap-3 overflow-y-auto pr-1">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo
                    label="Carreira"
                    valor={detalhes.carreira}
                    onChange={(v) => alterar("carreira", v)}
                  />
                  <Campo label="Área" valor={detalhes.area} onChange={(v) => alterar("area", v)} />
                  <Campo
                    label="Departamento"
                    valor={detalhes.departamento}
                    onChange={(v) => alterar("departamento", v)}
                  />
                  <Campo
                    label="Subordinação do cargo"
                    valor={detalhes.subordinacao}
                    onChange={(v) => alterar("subordinacao", v)}
                  />
                </div>
                <Campo
                  label="Supervisão sobre"
                  valor={detalhes.supervisao}
                  onChange={(v) => alterar("supervisao", v)}
                />
                <Area
                  label="Missão"
                  valor={detalhes.missao}
                  onChange={(v) => alterar("missao", v)}
                  linhas={4}
                  max={2000}
                />
                <Area
                  label="Responsabilidades"
                  dica="Uma por linha"
                  valor={detalhes.responsabilidades}
                  onChange={(v) => alterar("responsabilidades", v)}
                  linhas={7}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Area
                    label="Competências técnicas · Vivência"
                    dica="Um item por linha"
                    valor={detalhes.vivencia}
                    onChange={(v) => alterar("vivencia", v)}
                    linhas={4}
                  />
                  <Area
                    label="Competências técnicas · Desenvolvimento interno"
                    dica="Um item por linha"
                    valor={detalhes.desenvolvimentoInterno}
                    onChange={(v) => alterar("desenvolvimentoInterno", v)}
                    linhas={4}
                  />
                  <Area
                    label="Comportamentais · Observáveis em seleção"
                    dica="Um item por linha"
                    valor={detalhes.observaveisSelecao}
                    onChange={(v) => alterar("observaveisSelecao", v)}
                    linhas={4}
                  />
                  <Area
                    label="Comportamentais · Observáveis internamente"
                    dica="Um item por linha"
                    valor={detalhes.observaveisInternamente}
                    onChange={(v) => alterar("observaveisInternamente", v)}
                    linhas={4}
                  />
                </div>

                {detalhes.extras.map((extra, i) => (
                  <div key={i} className="grid gap-3 rounded-xl border border-panel-active p-3">
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <Campo
                          label="Título do novo campo"
                          valor={extra.titulo}
                          onChange={(v) => alterarExtra(i, { titulo: v })}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removerExtra(i)}
                        aria-label={`Remover campo ${extra.titulo || i + 1}`}
                        className="mb-0.5 rounded-lg p-2.5 text-white/70 transition hover:bg-panel-active hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-white">
                      <input
                        type="checkbox"
                        checked={extra.duasColunas}
                        onChange={(e) => alterarExtra(i, { duasColunas: e.target.checked })}
                        className="size-4 accent-[var(--color-brand)]"
                      />
                      Dividir em duas colunas (ex.: Mínimo e Desejável)
                    </label>
                    <div className={`grid gap-3 ${extra.duasColunas ? "sm:grid-cols-2" : ""}`}>
                      <div className="grid gap-3">
                        {extra.duasColunas && (
                          <Campo
                            label="Título da coluna 1"
                            valor={extra.rotulo1}
                            onChange={(v) => alterarExtra(i, { rotulo1: v })}
                          />
                        )}
                        <Area
                          label="Conteúdo"
                          dica="Um item por linha"
                          valor={extra.conteudo}
                          onChange={(v) => alterarExtra(i, { conteudo: v })}
                          linhas={4}
                        />
                      </div>
                      {extra.duasColunas && (
                        <div className="grid gap-3">
                          <Campo
                            label="Título da coluna 2"
                            valor={extra.rotulo2}
                            onChange={(v) => alterarExtra(i, { rotulo2: v })}
                          />
                          <Area
                            label="Conteúdo"
                            dica="Um item por linha"
                            valor={extra.conteudo2}
                            onChange={(v) => alterarExtra(i, { conteudo2: v })}
                            linhas={4}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={adicionarExtra}
                  className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-brand/60 px-4 py-2.5 text-sm font-semibold text-brand transition hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Plus className="size-4" aria-hidden />
                  Adicionar campo
                </button>
              </div>

              <div
                className="min-h-0 overflow-y-auto rounded-xl bg-slate-300/20 p-3"
                aria-label="Prévia do documento"
              >
                <DescricaoCargoPrevia
                  cargo={editando.nome}
                  detalhes={detalhes}
                  revisao={mesAnoAtual()}
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={fechar}
                className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={salvar}
                disabled={salvando}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {salvando ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Prévia do documento no canto direito do card: miniatura apagada, só para ver o formato. Clicar abre o documento.
function PreviaDoCargo({
  cargo,
  detalhes,
  aoAbrir,
}: {
  cargo: Cargo;
  detalhes: DescritivoDetalhes;
  aoAbrir: () => void;
}) {
  const preenchido = temDescritivo(cargo);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={aoAbrir}
      onKeyDown={(evento) => {
        if (evento.key === "Enter" || evento.key === " ") {
          evento.preventDefault();
          aoAbrir();
        }
      }}
      aria-label={`Abrir o documento de ${cargo.nome}`}
      title="Abrir o documento do cargo"
      className="group relative hidden h-48 w-[156px] shrink-0 cursor-pointer overflow-hidden rounded-lg border border-panel-active bg-white/[0.03] transition hover:border-brand/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:block"
    >
      {preenchido ? (
        <div
          aria-hidden
          className="pointer-events-none w-[780px] origin-top-left scale-[0.2] opacity-50 transition duration-200 group-hover:opacity-75"
        >
          <DescricaoCargoPrevia
            cargo={cargo.nome}
            detalhes={detalhes}
            revisao={detalhes.revisao || mesAnoAtual()}
          />
        </div>
      ) : (
        <span className="flex h-full items-center justify-center px-3 text-center text-xs text-white/40">
          Documento ainda não preenchido
        </span>
      )}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-background to-transparent"
      />
    </div>
  );
}

const ENTRADA =
  "w-full rounded-lg border border-panel-active bg-background px-3 text-sm font-normal text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand";

function Campo({
  label,
  valor,
  onChange,
}: {
  label: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-white">
      {label}
      <input
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        maxLength={200}
        className={`${ENTRADA} h-10`}
      />
    </label>
  );
}

function Area({
  label,
  dica,
  valor,
  onChange,
  linhas,
  max = 3000,
}: {
  label: string;
  dica?: string;
  valor: string;
  onChange: (v: string) => void;
  linhas: number;
  max?: number;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-white">
      <span>
        {label}
        {dica && <span className="ml-2 text-xs font-normal text-white/60">{dica}</span>}
      </span>
      <textarea
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        maxLength={max}
        rows={linhas}
        className={`${ENTRADA} py-2`}
      />
    </label>
  );
}
