import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PlanoYEditor } from "@/components/carreira/plano-y";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { podeVerMenuRH, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { buscarPlanoCarreira, salvarPlanoCarreira } from "@/lib/planos-carreira";

export const Route = createFileRoute("/planos-carreira")({
  head: () => ({ meta: [{ title: "Plano de Carreira — Orcoma Orkomakers" }] }),
  component: PlanoCarreiraPage,
});

function PlanoCarreiraPage() {
  const queryClient = useQueryClient();
  const { data: usuario } = useUsuarioLogado();
  // Só administradores e Desenvolvedor do Sistema veem e editam o plano.
  const temAcesso = podeVerMenuRH(usuario);

  const { data: plano, isPending, isError } = useQuery({
    queryKey: ["plano-carreira"],
    queryFn: buscarPlanoCarreira,
    enabled: temAcesso,
  });

  const salvar = useMutation({
    mutationFn: salvarPlanoCarreira,
    onSuccess: async () => {
      toast.success("Plano de carreira salvo.");
      await queryClient.invalidateQueries({ queryKey: ["plano-carreira"] });
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar o plano."),
  });

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <div className="mb-8">
          <p className="text-sm text-white/80">Planos de Carreira</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">Plano de Carreira em Y</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80">
            Galho de conhecimento técnico à esquerda, galho de gestão de pessoas à direita, e abaixo da linha de poder
            de decisão a coluna compartilhada.
          </p>
        </div>

        <section className="rounded-2xl border border-panel-active bg-panel p-6 sm:p-8">
          {usuario === undefined ? (
            <p className="py-12 text-center text-sm text-white/80">Carregando...</p>
          ) : !temAcesso ? (
            <p className="py-12 text-center text-sm text-white/80">
              Esta página é restrita a administradores e ao Desenvolvedor do Sistema.
            </p>
          ) : isPending ? (
            <p className="py-12 text-center text-sm text-white/80">Carregando...</p>
          ) : isError || !plano ? (
            <p className="py-12 text-center text-sm text-white/80">Não foi possível carregar o plano de carreira.</p>
          ) : (
            <PlanoYEditor
              key={JSON.stringify(plano)}
              inicial={plano}
              editavel={temAcesso}
              salvando={salvar.isPending}
              onSalvar={(novo) => salvar.mutate(novo)}
            />
          )}
        </section>
      </main>
    </div>
  );
}
