import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sanitizarComunicadoHtml } from "@/lib/sanitizar-comunicado";
import { formatarDataISO, listarPdiLiderado } from "@/lib/pdi";
import { getIniciais } from "@/lib/iniciais";

export type PessoaPdi = { email: string; nome: string; cargo: string; fotoUrl: string };

// Leitura do PDI de um liderado: planos, blocos e tarefas (somente leitura).
export function VerPdiLiderado({ pessoa, onFechar }: { pessoa: PessoaPdi; onFechar: () => void }) {
  const planos = useQuery({
    queryKey: ["pdi-liderado", pessoa.email],
    queryFn: () => listarPdiLiderado(pessoa.email),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[92vh] w-[94vw] max-w-[1100px] overflow-y-auto border-panel-active bg-panel">
        <DialogHeader>
          <DialogTitle className="text-foreground">PDI de {pessoa.nome}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-4 rounded-2xl border border-panel-active bg-background p-4">
          <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-panel-active bg-panel text-xl font-semibold text-brand">
            {pessoa.fotoUrl ? (
              <img src={pessoa.fotoUrl} alt="" className="size-full object-cover" />
            ) : (
              getIniciais(pessoa.nome) || "—"
            )}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-white">{pessoa.nome}</p>
            <p className="text-sm text-white/70">{pessoa.cargo || "Sem cargo"}</p>
          </div>
        </div>

        {planos.isPending ? (
          <p className="mt-6 text-sm text-white/80">Carregando PDI...</p>
        ) : planos.isError ? (
          <p className="mt-6 text-sm text-red-400">
            {planos.error instanceof Error
              ? planos.error.message
              : "Não foi possível carregar o PDI."}
          </p>
        ) : planos.data.length === 0 ? (
          <p className="mt-6 text-sm text-white/80">Esta pessoa ainda não tem PDI.</p>
        ) : (
          <div className="mt-6 grid gap-6">
            {planos.data.map((plano) => (
              <section
                key={plano.id}
                className="grid gap-4 rounded-2xl border border-panel-active bg-background p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-xl font-semibold text-white">{plano.titulo}</p>
                    <p className="mt-1 text-sm text-white/70">
                      {[plano.categoria, plano.tipo].filter(Boolean).join(" · ") || "Sem categoria"}
                    </p>
                  </div>
                  <div className="text-right text-sm text-white/70">
                    <p>
                      {plano.dataInicio
                        ? `Início ${formatarDataISO(plano.dataInicio)}`
                        : "Sem data de início"}
                    </p>
                    {plano.prazo ? <p>Prazo {formatarDataISO(plano.prazo)}</p> : null}
                    <p className={plano.finalizado ? "text-green-400" : undefined}>
                      {plano.finalizado ? "Finalizado" : "Em andamento"}
                    </p>
                  </div>
                </div>

                {plano.blocos.map((bloco, i) => (
                  <div
                    key={`${bloco.titulo}-${i}`}
                    className="grid gap-3 rounded-xl border border-panel-active bg-panel/40 p-4"
                  >
                    <div>
                      <p className="font-semibold text-white">{bloco.titulo || "Sem bloco"}</p>
                      {bloco.descricao ? (
                        <p className="text-sm text-white/70">{bloco.descricao}</p>
                      ) : null}
                    </div>
                    <ul className="grid gap-2">
                      {bloco.tarefas.map((t) => (
                        <li
                          key={t.id}
                          className="flex gap-3 rounded-lg border border-panel-active bg-background p-3"
                        >
                          {t.concluido ? (
                            <CheckCircle2
                              className="mt-0.5 size-5 shrink-0 text-green-400"
                              aria-label="Concluída"
                            />
                          ) : (
                            <Circle
                              className="mt-0.5 size-5 shrink-0 text-white/50"
                              aria-label="Pendente"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-white">{t.descricao}</p>
                            {t.tipo ? <p className="text-xs text-white/60">{t.tipo}</p> : null}
                            {t.detalhe ? (
                              <div
                                className="mt-2 text-sm text-white/80 [&_a]:text-brand [&_a]:underline [&_li]:list-item [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
                                dangerouslySetInnerHTML={{
                                  __html: sanitizarComunicadoHtml(t.detalhe),
                                }}
                              />
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
