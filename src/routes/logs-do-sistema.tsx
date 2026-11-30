import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { podeVerLogsSistema, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { carregarLogsDoSistema } from "@/lib/logs-do-sistema";
import { cn } from "@/lib/utils";

const TAMANHO_PAGINA = 300;

const CAMPO =
  "h-10 rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand";

export const Route = createFileRoute("/logs-do-sistema")({
  head: () => ({
    meta: [{ title: "Logs do Sistema — Orcoma Orkomakers" }],
  }),
  component: LogsDoSistemaPage,
});

function formatarDataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function LogsDoSistemaPage() {
  const { data: usuario, isLoading: carregandoUsuario } = useUsuarioLogado();
  const permitido = podeVerLogsSistema(usuario);
  const [limite, setLimite] = useState(TAMANHO_PAGINA);
  const [busca, setBusca] = useState("");

  const consulta = useQuery({
    queryKey: ["logs-do-sistema", limite],
    queryFn: () => carregarLogsDoSistema(limite),
    enabled: permitido,
  });

  const eventosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const eventos = consulta.data ?? [];
    if (!termo) return eventos;
    return eventos.filter(
      (e) =>
        e.quem.toLowerCase().includes(termo) ||
        e.descricao.toLowerCase().includes(termo) ||
        e.origem.toLowerCase().includes(termo),
    );
  }, [consulta.data, busca]);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <header>
          <h1 className="font-display text-3xl font-semibold text-white">Logs do Sistema</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80">
            Tudo o que foi adicionado, alterado ou deletado nas tabelas do sistema, além dos logins
            e das ações de conta. Mais recente primeiro.
          </p>
        </header>

        {carregandoUsuario ? (
          <p className="mt-8 text-sm text-white/70">Carregando…</p>
        ) : !permitido ? (
          <p className="mt-8 rounded-2xl border border-panel-active bg-panel p-6 text-sm text-white/80">
            Esta tela é restrita ao Desenvolvedor do Sistema.
          </p>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap items-end gap-4">
              <div className="grid gap-2">
                <label htmlFor="busca-logs" className="text-sm font-semibold text-white">
                  Buscar
                </label>
                <input
                  id="busca-logs"
                  type="search"
                  value={busca}
                  onChange={(evento) => setBusca(evento.target.value)}
                  placeholder="Nome, ação ou origem"
                  className={cn(CAMPO, "min-w-[18rem]")}
                />
              </div>
              <p className="pb-2.5 text-sm text-white/70">
                {eventosFiltrados.length} {eventosFiltrados.length === 1 ? "registro" : "registros"}
              </p>
              <button
                type="button"
                onClick={() => consulta.refetch()}
                disabled={consulta.isFetching}
                className="mb-0.5 ml-auto inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className="size-4" aria-hidden />
                {consulta.isFetching ? "Atualizando…" : "Atualizar"}
              </button>
            </div>

            {consulta.isError ? (
              <p className="mt-6 text-sm text-red-300">
                Não consegui carregar os logs. Tente atualizar.
              </p>
            ) : consulta.isLoading ? (
              <p className="mt-6 text-sm text-white/70">Carregando…</p>
            ) : eventosFiltrados.length === 0 ? (
              <p className="mt-6 text-sm text-white/70">Nenhum registro encontrado.</p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-2xl border border-panel-active">
                <table className="w-full min-w-[48rem] text-left text-sm">
                  <thead className="bg-panel text-white/70">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Nome do Usuário
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Ação
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Horário
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Origem
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventosFiltrados.map((evento, indice) => (
                      <tr
                        key={`${evento.dataEvento}-${indice}`}
                        className="border-t border-panel-active text-white"
                      >
                        <td className="px-4 py-2.5">{evento.quem}</td>
                        <td className="px-4 py-2.5">{evento.descricao}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">
                          {formatarDataHora(evento.dataEvento)}
                        </td>
                        <td className="px-4 py-2.5 text-white/70">{evento.origem}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {(consulta.data?.length ?? 0) >= limite && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setLimite((atual) => atual + TAMANHO_PAGINA)}
                  className="rounded-lg border border-panel-active px-4 py-2 text-sm text-white/80 transition hover:border-brand hover:text-white"
                >
                  Carregar mais
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
