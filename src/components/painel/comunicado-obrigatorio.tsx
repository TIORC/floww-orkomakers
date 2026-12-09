import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  confirmarComunicadoObrigatorio,
  listarComunicadosObrigatorios,
  type ComunicadoObrigatorio,
} from "@/lib/comunicados-obrigatorios.functions";
import { sanitizarComunicadoHtml } from "@/lib/sanitizar-comunicado";

// Pop-up obrigatório: mostra os comunicados novos destinados a quem está logado.
// Não tem botão de fechar; só sai depois de marcar "Li" e "Estou de Acordo".
export function ComunicadoObrigatorioPopup() {
  const listar = useServerFn(listarComunicadosObrigatorios);
  const { data: pendentes = [] } = useQuery({
    queryKey: ["comunicados-obrigatorios"],
    queryFn: () => listar(),
  });
  const atual = pendentes[0];
  if (!atual) return null;
  return <LeituraObrigatoria key={atual.id} comunicado={atual} total={pendentes.length} />;
}

function LeituraObrigatoria({ comunicado, total }: { comunicado: ComunicadoObrigatorio; total: number }) {
  const [li, setLi] = useState(false);
  const [deAcordo, setDeAcordo] = useState(false);
  const queryClient = useQueryClient();
  const confirmar = useServerFn(confirmarComunicadoObrigatorio);

  const enviar = useMutation({
    mutationFn: () => confirmar({ data: { comunicadoId: comunicado.id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["comunicados-obrigatorios"] });
      queryClient.invalidateQueries({ queryKey: ["comunicados"] });
      queryClient.invalidateQueries({ queryKey: ["comunicados-leitura"] });
    },
    onError: (erro: Error) => toast.error(erro.message || "Não foi possível registrar sua confirmação."),
  });

  const podeContinuar = li && deAcordo && !enviar.isPending;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="comunicado-obrigatorio-titulo"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-panel-active bg-panel shadow-2xl">
        <header className="border-b border-panel-active px-6 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">
            Comunicado obrigatório{total > 1 ? ` (1 de ${total})` : ""}
          </p>
          <h2 id="comunicado-obrigatorio-titulo" className="mt-1 font-display text-xl font-semibold text-white">
            {comunicado.titulo}
          </h2>
          <p className="mt-1 text-xs text-white/70">{new Date(comunicado.publicado_em).toLocaleString("pt-BR")}</p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {comunicado.mensagem_html ? (
            <div
              className="text-sm text-white/90 [&_a]:text-brand [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-brand [&_blockquote]:pl-3 [&_blockquote]:italic [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
              dangerouslySetInnerHTML={{ __html: sanitizarComunicadoHtml(comunicado.mensagem_html) }}
            />
          ) : (
            <p className="whitespace-pre-line text-sm text-white/90">{comunicado.mensagem}</p>
          )}
        </div>

        <footer className="space-y-3 border-t border-panel-active px-6 py-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-white">
            <input
              type="checkbox"
              checked={li}
              onChange={(e) => setLi(e.target.checked)}
              className="h-5 w-5 cursor-pointer accent-brand"
            />
            Li o comunicado
          </label>
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-green-400">
            <input
              type="checkbox"
              checked={deAcordo}
              onChange={(e) => setDeAcordo(e.target.checked)}
              className="h-5 w-5 cursor-pointer accent-green-500"
            />
            Estou de Acordo
          </label>
          <button
            type="button"
            disabled={!podeContinuar}
            onClick={() => enviar.mutate()}
            className="w-full rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white shadow hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {enviar.isPending ? "Registrando..." : "Confirmar leitura e continuar"}
          </button>
          {!podeContinuar && !enviar.isPending ? (
            <p className="text-center text-xs text-white/70">Marque as duas opções para continuar.</p>
          ) : null}
        </footer>
      </div>
    </div>
  );
}
