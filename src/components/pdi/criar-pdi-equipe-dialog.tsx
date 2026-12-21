import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Pencil,
  FolderPlus,
  ListPlus,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { EditorComunicado } from "@/components/painel/editor-comunicado";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getIniciais } from "@/lib/iniciais";
import {
  CATEGORIAS_PDI,
  criarPdiParaLiderado,
  TEMPOS_PDI,
  TIPOS_TAREFA,
  TIPOS_PDI,
  type CategoriaPdi,
  type ObjetivoNovoPdi,
  type TempoUnidade,
  type TipoPdi,
} from "@/lib/pdi";
import { PDI_MODELOS } from "@/lib/pdi-modelos";
import { cn } from "@/lib/utils";

export type MembroEquipe = { email: string; nome: string; cargo: string; fotoUrl: string };

type Etapa = "escolha" | "novo" | "modelo";
type ObjetivoForm = { descricao: string; prazo: string; tipo: string; detalhe: string };
type BlocoForm = {
  id: string;
  titulo: string;
  descricao: string;
  aberto: boolean;
  objetivos: ObjetivoForm[];
};

function novoBloco(titulo = ""): BlocoForm {
  return {
    id: crypto.randomUUID(),
    titulo,
    descricao: "",
    aberto: true,
    objetivos: [],
  };
}

// Prazo final = data de início + tempo estimado (dias, semanas ou meses). Retorna AAAA-MM-DD.
function calcularPrazo(inicio: string, quantidade: number, unidade: TempoUnidade): string | null {
  if (!inicio || !(quantidade > 0)) return null;
  const [a = 0, m = 1, d = 1] = inicio.split("-").map(Number);
  const data = new Date(a, m - 1, d);
  if (unidade === "Dias") data.setDate(data.getDate() + quantidade);
  if (unidade === "Semanas") data.setDate(data.getDate() + quantidade * 7);
  if (unidade === "Meses") data.setMonth(data.getMonth() + quantidade);
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

const CAMPO =
  "w-full rounded-lg border border-panel-active bg-background px-3 py-2 text-sm text-foreground";

// Modal "Criar Plano de Desenvolvimento Individual": primeiro escolhe o tipo, depois preenche.
export function CriarPdiEquipeDialog({
  aberto,
  membros,
  pessoaInicial = "",
  gestor,
  onFechar,
  onCriado,
}: {
  aberto: boolean;
  membros: MembroEquipe[];
  pessoaInicial?: string;
  gestor: { nome: string; fotoUrl: string | null };
  onFechar: () => void;
  onCriado: () => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>("escolha");
  const [tipo, setTipo] = useState<TipoPdi | "">("");
  const [categoria, setCategoria] = useState<CategoriaPdi | "">("");
  const [titulo, setTitulo] = useState("");
  const [tituloTocado, setTituloTocado] = useState(false);
  const [dataInicio, setDataInicio] = useState("");
  const [tempoQuantidade, setTempoQuantidade] = useState("");
  const [tempoUnidade, setTempoUnidade] = useState<TempoUnidade>("Meses");
  const [modeloId, setModeloId] = useState("");
  const [blocos, setBlocos] = useState<BlocoForm[]>([novoBloco()]);
  const [salvando, setSalvando] = useState(false);
  const [tarefaAlvo, setTarefaAlvo] = useState<{ blocoId: string; indice: number | null } | null>(
    null,
  );

  const pessoa = membros.find((m) => m.email === pessoaInicial) ?? null;
  const prazo = calcularPrazo(dataInicio, Number(tempoQuantidade), tempoUnidade);

  function limpar() {
    setEtapa("escolha");
    setTipo("");
    setCategoria("");
    setTitulo("");
    setTituloTocado(false);
    setDataInicio("");
    setTempoQuantidade("");
    setTempoUnidade("Meses");
    setModeloId("");
    setBlocos([novoBloco()]);
  }

  function fechar() {
    limpar();
    onFechar();
  }

  function escolherModelo(id: string) {
    setModeloId(id);
    const modelo = PDI_MODELOS.find((m) => m.id === id);
    if (!modelo) return;
    setTitulo(modelo.titulo);
    setBlocos([
      {
        ...novoBloco("Objetivos"),
        objetivos: modelo.objetivos.map((o) => ({
          descricao: o.descricao,
          prazo: "",
          tipo: "",
          detalhe: "",
        })),
      },
    ]);
  }

  function alterarBloco(blocoId: string, mudar: (bloco: BlocoForm) => BlocoForm) {
    setBlocos((lista) => lista.map((b) => (b.id === blocoId ? mudar(b) : b)));
  }

  function removerTarefa(blocoId: string, indice: number) {
    alterarBloco(blocoId, (b) => ({ ...b, objetivos: b.objetivos.filter((_, j) => j !== indice) }));
  }

  function salvarTarefa(blocoId: string, indice: number | null, tarefa: ObjetivoForm) {
    alterarBloco(blocoId, (b) => ({
      ...b,
      objetivos:
        indice === null
          ? [...b.objetivos, tarefa]
          : b.objetivos.map((o, i) => (i === indice ? tarefa : o)),
    }));
    setTarefaAlvo(null);
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setTituloTocado(true);
    if (!pessoa) {
      toast.error("Escolha o colaborador.");
      return;
    }
    if (!categoria) {
      toast.error("Escolha a categoria do PDI.");
      return;
    }
    if (!tipo) {
      toast.error("Escolha o tipo de plano.");
      return;
    }
    if (!titulo.trim()) {
      toast.error("O nome do plano é obrigatório.");
      return;
    }
    const preenchidos: ObjetivoNovoPdi[] = blocos.flatMap((b) =>
      b.objetivos
        .filter((o) => o.descricao.trim())
        .map((o) => ({
          descricao: o.descricao.trim(),
          prazo: o.prazo || null,
          tipo: o.tipo || null,
          detalhe: o.detalhe.trim() || null,
          bloco: b.titulo.trim() || null,
          blocoDescricao: b.descricao.trim() || null,
        })),
    );
    if (preenchidos.length === 0) {
      toast.error("Adicione ao menos um objetivo.");
      return;
    }
    setSalvando(true);
    try {
      await criarPdiParaLiderado({
        email: pessoa.email,
        tipo,
        categoria,
        titulo: titulo.trim(),
        prazo,
        dataInicio: dataInicio || null,
        tempoQuantidade: Number(tempoQuantidade) || null,
        tempoUnidade: Number(tempoQuantidade) ? tempoUnidade : null,
        objetivos: preenchidos,
      });
      toast.success("PDI criado!");
      limpar();
      onCriado();
      onFechar();
    } catch (erro) {
      // Erros do Supabase vêm como objeto com `message`, não como Error.
      const mensagem =
        erro && typeof erro === "object" && "message" in erro ? String(erro.message) : "";
      toast.error(mensagem || "Não foi possível criar o PDI.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
      <DialogContent className="max-h-[94vh] w-[96vw] max-w-[1500px] overflow-y-auto border-panel-active bg-panel">
        <DialogHeader>
          <DialogTitle className="text-foreground">
            Criar Plano de Desenvolvimento Individual
          </DialogTitle>
        </DialogHeader>

        {etapa === "escolha" ? (
          <div className="grid gap-4 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setEtapa("novo")}
              className="flex flex-col overflow-hidden rounded-2xl border border-panel-active bg-background text-left transition hover:border-brand"
            >
              <motion.img
                src="/images/ilustracao-novo-pdi.png"
                alt=""
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, y: [0, -8, 0] }}
                transition={{
                  opacity: { duration: 0.6 },
                  y: { duration: 4, repeat: Infinity, ease: "easeInOut" },
                }}
                className="h-96 w-full bg-white object-cover"
              />
              <div className="flex flex-col items-start gap-3 p-6">
                <Plus className="size-8 text-brand" aria-hidden />
                <span className="font-display text-xl font-semibold text-white">
                  Criar um novo PDI
                </span>
                <span className="text-sm text-white/70">
                  Monte o plano do zero, com título, prazo e os objetivos do colaborador.
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setEtapa("modelo")}
              className="flex flex-col overflow-hidden rounded-2xl border border-panel-active bg-background text-left transition hover:border-brand"
            >
              <motion.img
                src="/images/ilustracao-pdi-predefinido.png"
                alt=""
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, y: [0, -8, 0] }}
                transition={{
                  opacity: { duration: 0.6 },
                  y: { duration: 4, repeat: Infinity, ease: "easeInOut" },
                }}
                className="h-96 w-full bg-white object-cover"
              />
              <div className="flex flex-col items-start gap-3 p-6">
                <ClipboardList className="size-8 text-brand" aria-hidden />
                <span className="font-display text-xl font-semibold text-white">
                  Criar PDI já pré-definido
                </span>
                <span className="text-sm text-white/70">
                  Escolha um modelo pronto. Os objetivos podem ser ajustados antes de salvar.
                </span>
              </div>
            </button>
          </div>
        ) : (
          <form className="grid gap-5" onSubmit={salvar}>
            <button
              type="button"
              onClick={() => setEtapa("escolha")}
              className="inline-flex w-fit items-center gap-2 text-sm text-white/70 hover:text-white"
            >
              <ArrowLeft className="size-4" aria-hidden /> Voltar
            </button>

            {/* Cabeçalho: colaborador escolhido e o líder */}
            {pessoa ? (
              <div className="flex overflow-hidden rounded-2xl border border-panel-active bg-background">
                <span className="flex size-40 shrink-0 items-center justify-center overflow-hidden bg-[#0b2a5a] font-display text-4xl font-bold text-white/80">
                  {pessoa.fotoUrl ? (
                    <img src={pessoa.fotoUrl} alt="" className="size-full object-cover" />
                  ) : (
                    getIniciais(pessoa.nome) || "—"
                  )}
                </span>
                <div className="flex min-w-0 flex-col justify-center gap-1 p-5">
                  <p className="font-display text-xl font-semibold text-white">{pessoa.nome}</p>
                  <p className="text-sm text-white/70">{pessoa.cargo || "Sem cargo"}</p>
                  <div className="mt-2 flex items-center gap-2 text-sm text-white/80">
                    <span>Líder:</span>
                    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-panel-active bg-panel text-[11px] font-semibold text-brand">
                      {gestor.fotoUrl ? (
                        <img src={gestor.fotoUrl} alt="" className="size-full object-cover" />
                      ) : (
                        getIniciais(gestor.nome) || "—"
                      )}
                    </span>
                    <span className="truncate">{gestor.nome}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-red-400">Escolha o colaborador antes de criar o plano.</p>
            )}

            {etapa === "modelo" ? (
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                Modelo
                <select
                  className={CAMPO}
                  value={modeloId}
                  onChange={(e) => escolherModelo(e.target.value)}
                  required
                >
                  <option value="">Escolha um modelo</option>
                  {PDI_MODELOS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.titulo}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {/* Linha de campos: categoria, tipo, início e tempo estimado */}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                Categoria
                <select
                  className={CAMPO}
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as CategoriaPdi | "")}
                  required
                >
                  <option value="">Escolha a categoria</option>
                  {CATEGORIAS_PDI.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                Tipo
                <select
                  className={CAMPO}
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoPdi | "")}
                  required
                >
                  <option value="">Escolha o tipo</option>
                  {TIPOS_PDI.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                Data de início
                <Input
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                />
              </label>
              <div className="grid gap-1.5 text-sm font-semibold text-foreground">
                Tempo estimado de conclusão
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    value={tempoQuantidade}
                    onChange={(e) => setTempoQuantidade(e.target.value)}
                    className="w-24"
                  />
                  <div className="inline-flex overflow-hidden rounded-lg border border-panel-active text-sm font-normal">
                    {TEMPOS_PDI.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTempoUnidade(t)}
                        className={cn(
                          "px-3 py-2 transition",
                          tempoUnidade === t
                            ? "bg-brand/15 font-semibold text-brand"
                            : "text-white/70",
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                {prazo ? (
                  <span className="text-xs font-normal text-white/60">
                    Prazo calculado: {prazo.split("-").reverse().join("/")}
                  </span>
                ) : null}
              </div>
            </div>

            {/* Nome do plano */}
            <div className="grid gap-1.5">
              <Input
                required
                maxLength={200}
                value={titulo}
                placeholder="Digite o nome do plano"
                onChange={(e) => setTitulo(e.target.value)}
                onBlur={() => setTituloTocado(true)}
                className="h-12 text-base"
              />
              {tituloTocado && !titulo.trim() ? (
                <span className="text-xs text-red-400">O nome do plano é obrigatório.</span>
              ) : null}
            </div>

            {/* Blocos com objetivos numerados */}
            <div className="grid gap-4">
              <button
                type="button"
                onClick={() => setBlocos((lista) => [...lista, novoBloco()])}
                className="inline-flex w-fit justify-self-center items-center gap-2 text-sm font-semibold text-sky-400 transition hover:underline"
              >
                <FolderPlus className="size-5" aria-hidden /> Adicionar novo bloco
              </button>
              {blocos.map((bloco, numeroBloco) => (
                <div
                  key={bloco.id}
                  className="overflow-hidden rounded-2xl border border-panel-active bg-background"
                >
                  <div className="flex items-center gap-3 p-4">
                    <Input
                      value={bloco.titulo}
                      maxLength={100}
                      placeholder={`Nome do bloco ${numeroBloco + 1}, ex.: Comunicação não-violenta`}
                      onChange={(e) =>
                        alterarBloco(bloco.id, (b) => ({ ...b, titulo: e.target.value }))
                      }
                      className="text-base font-semibold"
                    />
                    <button
                      type="button"
                      aria-label="Remover bloco"
                      disabled={blocos.length === 1}
                      onClick={() => setBlocos((lista) => lista.filter((b) => b.id !== bloco.id))}
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-400 transition hover:bg-red-500/20 disabled:opacity-40"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={bloco.aberto ? "Recolher bloco" : "Expandir bloco"}
                      onClick={() => alterarBloco(bloco.id, (b) => ({ ...b, aberto: !b.aberto }))}
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-panel-active text-white/70 hover:text-white"
                    >
                      {bloco.aberto ? (
                        <ChevronUp className="size-4" aria-hidden />
                      ) : (
                        <ChevronDown className="size-4" aria-hidden />
                      )}
                    </button>
                  </div>

                  <div className="px-4 pb-4">
                    <Input
                      value={bloco.descricao}
                      maxLength={300}
                      placeholder="Escreva uma descrição para esse bloco"
                      onChange={(e) =>
                        alterarBloco(bloco.id, (b) => ({ ...b, descricao: e.target.value }))
                      }
                    />
                  </div>

                  {bloco.aberto ? (
                    <div className="grid gap-3 border-t border-panel-active bg-panel/40 p-4">
                      {bloco.objetivos.map((o, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-3 rounded-xl border border-panel-active bg-background p-3"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-sm font-semibold text-brand">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-white">
                              {o.descricao}
                            </p>
                            {o.tipo ? <p className="text-xs text-white/60">{o.tipo}</p> : null}
                          </div>
                          <button
                            type="button"
                            aria-label="Editar tarefa"
                            onClick={() => setTarefaAlvo({ blocoId: bloco.id, indice: i })}
                            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:text-white"
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover tarefa"
                            onClick={() => removerTarefa(bloco.id, i)}
                            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/60 hover:text-white"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setTarefaAlvo({ blocoId: bloco.id, indice: null })}
                        className="inline-flex w-fit justify-self-center items-center gap-2 text-sm font-semibold text-sky-400 transition hover:underline"
                      >
                        <ListPlus className="size-5" aria-hidden /> Adicionar nova tarefa
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando || !pessoa}>
                {salvando ? "Salvando..." : "Criar PDI"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
      {tarefaAlvo ? (
        <TarefaDialog
          key={`${tarefaAlvo.blocoId}-${tarefaAlvo.indice ?? "nova"}`}
          inicial={
            tarefaAlvo.indice === null
              ? null
              : (blocos.find((b) => b.id === tarefaAlvo.blocoId)?.objetivos[tarefaAlvo.indice] ??
                null)
          }
          onFechar={() => setTarefaAlvo(null)}
          onSalvar={(tarefa) => salvarTarefa(tarefaAlvo.blocoId, tarefaAlvo.indice, tarefa)}
          onExcluir={
            tarefaAlvo.indice === null
              ? undefined
              : () => {
                  removerTarefa(tarefaAlvo.blocoId, tarefaAlvo.indice!);
                  setTarefaAlvo(null);
                }
          }
        />
      ) : null}
    </Dialog>
  );
}

// Modal "Edição de tarefa": nome, tipo e descrição com editor de texto.
function TarefaDialog({
  inicial,
  onFechar,
  onSalvar,
  onExcluir,
}: {
  inicial: ObjetivoForm | null;
  onFechar: () => void;
  onSalvar: (tarefa: ObjetivoForm) => void;
  onExcluir?: (() => void) | undefined;
}) {
  const [nome, setNome] = useState(inicial?.descricao ?? "");
  const [tipo, setTipo] = useState(inicial?.tipo ?? "");
  const [detalhe, setDetalhe] = useState(inicial?.detalhe ?? "");

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!nome.trim()) {
      toast.error("Informe o nome da tarefa.");
      return;
    }
    onSalvar({ descricao: nome.trim(), prazo: "", tipo, detalhe });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] w-[94vw] max-w-[900px] overflow-y-auto border-panel-active bg-panel">
        <DialogHeader>
          <DialogTitle className="text-foreground">Edição de tarefa</DialogTitle>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={enviar}>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            Nome da tarefa
            <Input
              value={nome}
              maxLength={300}
              placeholder="Digite o nome da tarefa"
              onChange={(e) => setNome(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            Tipo da tarefa
            <select className={CAMPO} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Escolha o tipo</option>
              {TIPOS_TAREFA.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-1.5 text-sm font-semibold text-foreground">
            Descrição da tarefa
            <EditorComunicado
              valorInicial={detalhe}
              placeholder="Descreva a tarefa..."
              onChange={(editor) => setDetalhe(editor.getHTML())}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            {onExcluir ? (
              <button
                type="button"
                onClick={onExcluir}
                className="rounded-lg bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition hover:bg-red-500/20"
              >
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={onFechar}>
                Cancelar
              </Button>
              <Button type="submit">Salvar</Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
