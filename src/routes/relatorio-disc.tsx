import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { RelatorioDisc } from "@/components/disc/relatorio-disc";
import { decodeCode, type DocDisc } from "@/lib/disc/disc-core";

export const Route = createFileRoute("/relatorio-disc")({
  head: () => ({
    meta: [{ title: "Relatório DISC — Orcoma Orkomakers" }],
  }),
  component: RelatorioDiscPage,
});

// Lê o código enviado pelo candidato no fim do teste e mostra o relatório. Nada é gravado.
function RelatorioDiscPage() {
  const [codigo, setCodigo] = useState("");
  const [enviado, setEnviado] = useState("");

  const resultado = useMemo<{ doc: DocDisc } | { erro: string } | null>(() => {
    if (!enviado) return null;
    try {
      return { doc: decodeCode(enviado) };
    } catch {
      return { erro: "Não foi possível ler este código. Confira se ele foi copiado por inteiro." };
    }
  }, [enviado]);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <div className="mb-8">
          <p className="text-sm text-white/80">Relatórios e Pesquisas</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">Relatório DISC</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80">
            Cole o código enviado pelo candidato ou colaborador para gerar o relatório. O código contém as respostas
            da avaliação; o relatório não é salvo.
          </p>
        </div>

        <section className="rounded-2xl border border-panel-active bg-panel p-6">
          <label className="grid gap-2">
            <span className="text-sm font-semibold text-white">Código da avaliação</span>
            <textarea
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              rows={5}
              className="w-full break-all rounded-lg border border-panel-active bg-background p-3 font-mono text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
          <button
            type="button"
            onClick={() => setEnviado(codigo.trim())}
            disabled={!codigo.trim()}
            className="mt-4 h-10 rounded-lg border border-brand px-4 text-sm font-semibold text-brand transition hover:bg-brand/10 disabled:opacity-40"
          >
            Gerar relatório
          </button>
          {resultado && "erro" in resultado && <p className="mt-4 text-sm text-red-400">{resultado.erro}</p>}
        </section>

        {resultado && "doc" in resultado && (
          <div className="mt-6 rounded-2xl bg-white p-4 text-slate-900 sm:p-6">
            <RelatorioDisc doc={resultado.doc} />
          </div>
        )}
      </main>
    </div>
  );
}
