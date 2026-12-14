import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { PainelDisc } from "@/components/disc/painel-disc";
import { podeVerMenuRH, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { listarColaboradoresDisc } from "@/lib/disc-colaboradores";

export const Route = createFileRoute("/relatorio-disc")({
  head: () => ({
    meta: [{ title: "Relatório DISC — Orcoma Orkomakers" }],
  }),
  component: RelatorioDiscPage,
});

function RelatorioDiscPage() {
  const { data: usuario } = useUsuarioLogado();
  const podeVer = podeVerMenuRH(usuario);

  // Dados de toda a equipe: só são buscados para quem tem acesso ao menu de RH.
  const { data: colaboradores = [], isPending, isError } = useQuery({
    queryKey: ["disc-colaboradores"],
    queryFn: listarColaboradoresDisc,
    enabled: podeVer,
  });

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <div className="mb-8">
          <p className="text-sm text-white/80">Relatórios e Pesquisas</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">Relatório DISC</h1>
        </div>

        {podeVer ? (
          isPending ? (
            <p className="py-12 text-center text-sm text-white/80">Carregando...</p>
          ) : isError ? (
            <p className="py-12 text-center text-sm text-white/80">Não foi possível carregar os dados da equipe.</p>
          ) : (
            <PainelDisc colaboradores={colaboradores} />
          )
        ) : (
          <p className="py-12 text-center text-sm text-white/80">Você não tem acesso a este relatório.</p>
        )}
      </main>
    </div>
  );
}
