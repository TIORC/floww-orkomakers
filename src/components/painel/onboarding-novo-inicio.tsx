import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";

import { CursoAcademyDialog } from "@/components/academy/cursos-academy";
import { CONTEUDO_TAREFAS } from "@/components/painel/onboarding-tarefas-conteudo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { capaDoCurso, textoDuracao, type CursoAcademy } from "@/lib/academy";
import {
  PROGRESSOS_TAREFA,
  TAREFAS_ONBOARDING,
  type ProgressoTarefa,
} from "@/lib/onboarding-novo-inicio";
import {
  listarTarefasOnboarding,
  salvarTarefaOnboarding,
  type TarefaOnboardingSalva,
} from "@/lib/onboarding-tarefas";
import { cn } from "@/lib/utils";
import type { ProgressoOnboarding } from "@/hooks/use-onboarding-novo-inicio";

// Modal de uma tarefa: ocupa quase toda a tela no celular e cresce nas telas largas. A área do meio rola.
export const CLASSE_MODAL_TAREFA =
  "flex max-h-[92dvh] w-[min(1040px,94vw)] max-w-[1040px] flex-col gap-0 overflow-hidden border-0 bg-panel p-0 2xl:w-[min(1200px,70vw)] 2xl:max-w-[1200px]";

// Pendência ONBOARDING - Novo Início. Enquanto não concluída, a borda fica vermelha (como o curso obrigatório na vitrine).
// Celular: tudo em coluna. Tablet/notebook: capa e texto lado a lado, checklist embaixo.
// Telas largas (xl+): curso à esquerda e checklist à direita, para usar a largura sem linhas longas demais.
export function CardOnboardingNovoInicio({
  curso,
  progresso,
  concluido,
  className,
}: {
  curso: CursoAcademy;
  progresso: ProgressoOnboarding;
  concluido: boolean;
  className?: string;
}) {
  const capa = capaDoCurso(curso);
  const [cursoAberto, setCursoAberto] = useState(false);

  return (
    <article
      aria-labelledby="onboarding-novo-inicio-titulo"
      className={cn(
        "grid gap-5 rounded-2xl border-2 bg-panel p-4 sm:p-5 xl:items-start xl:gap-8 xl:p-6 2xl:p-8",
        "xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]",
        concluido ? "border-panel-active" : "border-red-600",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        {capa ? (
          <div className="relative aspect-[2/1] w-full shrink-0 overflow-hidden rounded-xl bg-panel-active sm:aspect-video sm:w-56 md:w-64 2xl:w-72">
            <img
              src={capa}
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-cover"
            />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2 2xl:gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-panel-text 2xl:text-sm">
            {concluido ? "Integração concluída" : "Integração obrigatória"}
          </p>
          <h3
            id="onboarding-novo-inicio-titulo"
            className="font-display text-lg font-semibold leading-tight text-foreground sm:text-xl 2xl:text-2xl"
          >
            ONBOARDING - Novo Início
          </h3>
          <p className="text-sm text-panel-text 2xl:text-base">
            {concluido
              ? `Você já assistiu a ${curso.titulo}.`
              : `Assista a ${curso.titulo} até o fim para concluir sua integração.`}
          </p>
          <p className="text-xs text-panel-text 2xl:text-sm">
            {curso.aulas.length} {curso.aulas.length === 1 ? "aula" : "aulas"}
            {curso.cargaHorariaMin ? ` · ${textoDuracao(curso.cargaHorariaMin)}` : ""}
            {" · "}
            {concluido
              ? "100%"
              : `${progresso.n} de ${progresso.total} aulas · ${progresso.percentual}%`}
          </p>
          <button
            type="button"
            onClick={() => setCursoAberto(true)}
            className="mt-1 inline-flex w-full items-center justify-center rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-brand/90 sm:w-auto 2xl:px-6 2xl:py-3 2xl:text-base"
          >
            {concluido ? "Rever o curso" : "Assistir ao curso"}
          </button>
        </div>
      </div>
      <ChecklistTarefasOnboarding className="border-t border-panel-active pt-4 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0" />
      <CursoAcademyDialog
        curso={cursoAberto ? curso : null}
        onFechar={() => setCursoAberto(false)}
      />
    </article>
  );
}

type Dados = { progresso: ProgressoTarefa; aprendizados: string };

// Tarefas de integração pré-definidas. Cada uma abre um modal com o conteúdo, o progresso e os aprendizados.
function ChecklistTarefasOnboarding({ className }: { className?: string }) {
  const queryClient = useQueryClient();
  const { data: usuario } = useUsuarioLogado();
  const email = usuario?.email ?? "";
  const [tarefaAberta, setTarefaAberta] = useState<string | null>(null);

  const tarefas = useQuery({
    queryKey: ["onboarding-tarefas", email],
    queryFn: () => listarTarefasOnboarding(email),
    enabled: Boolean(email),
  });
  const salvar = useMutation({
    mutationFn: ({
      id,
      dados,
    }: {
      id: string;
      dados: Dados & { concluidaEmAnterior: string | null };
    }) => salvarTarefaOnboarding(email, id, dados),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["onboarding-tarefas", email] }),
    onError: () => toast.error("Não foi possível salvar a tarefa."),
  });

  const salvas: Record<string, TarefaOnboardingSalva> = tarefas.data ?? {};
  const total = TAREFAS_ONBOARDING.length;
  const concluidas = TAREFAS_ONBOARDING.filter(
    (t) => salvas[t.id]?.progresso === "concluido",
  ).length;
  const tarefa = TAREFAS_ONBOARDING.find((t) => t.id === tarefaAberta) ?? null;

  return (
    <section aria-labelledby="onboarding-tarefas-titulo" className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4
          id="onboarding-tarefas-titulo"
          className="text-sm font-semibold text-foreground 2xl:text-base"
        >
          Tarefas de integração
        </h4>
        <p className="text-xs text-panel-text 2xl:text-sm">
          <span className="font-semibold text-foreground">{concluidas}</span> de {total} tarefas
        </p>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-500"
          style={{ width: `${Math.round((concluidas / total) * 100)}%` }}
        />
      </div>
      <ol className="mt-4 grid gap-2 2xl:gap-3">
        {TAREFAS_ONBOARDING.map((t, i) => {
          const salva = salvas[t.id];
          const concluida = salva?.progresso === "concluido";
          const rotulo = PROGRESSOS_TAREFA.find(
            (p) => p.valor === (salva?.progresso ?? "nao_iniciado"),
          )?.rotulo;
          return (
            <li key={t.id}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setTarefaAberta(t.id)}
                className={cn(
                  "flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2.5 text-left transition hover:bg-panel-active/40 sm:px-4 sm:py-3 2xl:py-4",
                  concluida ? "border-emerald-600" : "border-panel-active",
                )}
              >
                <span className="w-6 shrink-0 text-sm font-semibold text-panel-text">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={cn(
                    "min-w-[11rem] flex-1 text-sm 2xl:text-base",
                    concluida ? "text-panel-text line-through" : "text-foreground",
                  )}
                >
                  {t.titulo}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-2 text-xs text-panel-text 2xl:text-sm">
                  {concluida && salva?.concluidaEm
                    ? new Date(salva.concluidaEm).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : rotulo}
                  {concluida ? (
                    <CheckCircle2 className="size-5 text-emerald-500" aria-hidden />
                  ) : (
                    <Circle className="size-5 text-panel-text" aria-hidden />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <Dialog open={tarefa !== null} onOpenChange={(aberto) => !aberto && setTarefaAberta(null)}>
        <DialogContent className={CLASSE_MODAL_TAREFA}>
          {tarefa ? (
            <DetalheTarefaOnboarding
              key={tarefa.id}
              tarefa={tarefa}
              numero={TAREFAS_ONBOARDING.indexOf(tarefa) + 1}
              salva={salvas[tarefa.id]}
              salvando={salvar.isPending}
              onSalvar={(dados) =>
                salvar.mutate({
                  id: tarefa.id,
                  dados: { ...dados, concluidaEmAnterior: salvas[tarefa.id]?.concluidaEm ?? null },
                })
              }
              onVoltar={() => setTarefaAberta(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

// Conteúdo de uma tarefa: conteúdo, progresso e aprendizados. Progresso salva ao mudar; aprendizados, ao sair do campo.
export function DetalheTarefaOnboarding({
  tarefa,
  numero,
  salva,
  salvando,
  onSalvar,
  onVoltar,
}: {
  tarefa: (typeof TAREFAS_ONBOARDING)[number];
  numero: number;
  salva: TarefaOnboardingSalva | undefined;
  salvando: boolean;
  onSalvar: (dados: Dados) => void;
  onVoltar: () => void;
}) {
  const progresso: ProgressoTarefa = salva?.progresso ?? "nao_iniciado";
  const aprendizadosSalvos = salva?.aprendizados ?? "";
  const [aprendizados, setAprendizados] = useState(aprendizadosSalvos);
  const conteudo = CONTEUDO_TAREFAS[tarefa.id];

  return (
    <>
      <DialogHeader className="shrink-0 border-b border-panel-active px-4 py-4 pr-12 sm:px-6">
        <DialogTitle className="flex items-start gap-3 text-sm uppercase leading-snug text-foreground sm:text-base">
          <span className="shrink-0 rounded bg-panel-active px-2 py-1 text-xs">
            {String(numero).padStart(2, "0")}
          </span>
          <span className="min-w-0">{tarefa.titulo}</span>
        </DialogTitle>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 text-sm text-panel-text sm:px-6 sm:py-5 2xl:text-base">
        {conteudo ?? <p>Conteúdo desta tarefa ainda não foi cadastrado.</p>}
      </div>
      <div className="grid shrink-0 gap-4 border-t border-panel-active px-4 py-4 sm:px-6 sm:py-5">
        <label className="grid gap-1.5 text-sm">
          <span className="font-semibold text-foreground">Progresso</span>
          <select
            value={progresso}
            disabled={salvando}
            onChange={(e) =>
              onSalvar({ progresso: e.target.value as ProgressoTarefa, aprendizados })
            }
            className="h-10 w-full rounded-md border border-panel-active bg-background px-3 text-sm text-foreground sm:max-w-xs"
          >
            {PROGRESSOS_TAREFA.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-semibold text-foreground">Conte seus maiores aprendizados</span>
          <Textarea
            value={aprendizados}
            onChange={(e) => setAprendizados(e.target.value.slice(0, 5000))}
            onBlur={() => {
              if (aprendizados !== aprendizadosSalvos) onSalvar({ progresso, aprendizados });
            }}
            rows={4}
            placeholder="Escreva aqui..."
            className="bg-background"
          />
        </label>
        <div>
          <Button type="button" variant="outline" onClick={onVoltar} className="w-full sm:w-auto">
            Voltar
          </Button>
        </div>
      </div>
    </>
  );
}
