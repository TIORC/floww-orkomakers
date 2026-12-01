import { createFileRoute, Link } from "@tanstack/react-router";
import TesteDisc from "@/components/inscricao/teste-disc";

// Página do teste DISC, aberta depois que a inscrição é registrada.
export const Route = createFileRoute("/inscricao_/$vagaId/disc")({
  validateSearch: (busca: Record<string, unknown>): { candidatura?: string } =>
    typeof busca["candidatura"] === "string" ? { candidatura: busca["candidatura"] } : {},
  head: () => ({
    meta: [{ title: "Teste DISC — Orcoma Orkomakers" }],
  }),
  component: TesteDiscPage,
});

function TesteDiscPage() {
  const { vagaId } = Route.useParams();
  const { candidatura } = Route.useSearch();

  return (
    <main className="min-h-screen bg-blue-800 px-4 py-10 text-white sm:px-6">
      <div className="mx-auto grid w-[80vw] gap-4">
        <div>
          <Link to="/inscricao/$vagaId" params={{ vagaId }} className="text-sm font-semibold text-white underline">
            Voltar à vaga
          </Link>
        </div>
        {candidatura ? (
          <section className="rounded-2xl bg-white text-slate-900 shadow-xl">
            {candidatura === "teste" ? (
              <p className="px-6 pt-4 text-xs font-semibold text-amber-700">Modo de teste: nenhuma inscrição foi registrada.</p>
            ) : null}
            <TesteDisc />
          </section>
        ) : (
          <section className="grid gap-3 rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
            <h1 className="font-display text-2xl font-semibold">Teste DISC</h1>
            <p className="text-sm text-slate-600">Não encontramos a sua inscrição. Volte e preencha o formulário novamente.</p>
          </section>
        )}
      </div>
    </main>
  );
}
