import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { PERFIS_DISC, TONS_DISC, type PerfilDisc } from "@/components/processos-seletivos/perfis-disc";
import { podeVerMenuRH, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { listarColaboradoresDisc, salvarPerfilDisc, type ColaboradorDisc } from "@/lib/disc-colaboradores";

export const Route = createFileRoute("/disc")({
  head: () => ({ meta: [{ title: "Pesquisa DISC — Orcoma Orkomakers" }] }),
  component: DiscPage,
});

type Contagem = Record<PerfilDisc | "nao", number>;

function contar(lista: ColaboradorDisc[]): Contagem {
  const c: Contagem = { Comunicador: 0, Executor: 0, Analista: 0, Planejador: 0, nao: 0 };
  for (const p of lista) c[p.perfil ?? "nao"] += 1;
  return c;
}

// Barra empilhada com a proporção de cada perfil.
function BarraEmpilhada({ c }: { c: Contagem }) {
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  return (
    <div
      className="flex h-6 w-full overflow-hidden rounded-md bg-panel-active"
      role="img"
      aria-label={PERFIS_DISC.map((p) => `${p.valor}: ${c[p.valor]}`).join(", ")}
    >
      {PERFIS_DISC.map((p) =>
        c[p.valor] > 0 ? (
          <div
            key={p.valor}
            className={`${TONS_DISC[p.valor].barra} flex items-center justify-center text-[11px] font-semibold text-white`}
            style={{ width: `${(c[p.valor] / total) * 100}%` }}
            title={`${p.valor}: ${c[p.valor]}`}
          >
            {c[p.valor]}
          </div>
        ) : null,
      )}
      {c.nao > 0 && (
        <div
          className="flex items-center justify-center bg-white/15 text-[11px] text-white/80"
          style={{ width: `${(c.nao / total) * 100}%` }}
          title={`Sem perfil: ${c.nao}`}
        >
          {c.nao}
        </div>
      )}
    </div>
  );
}

function DiscPage() {
  const queryClient = useQueryClient();
  const { data: usuario } = useUsuarioLogado();
  const podeEditar = podeVerMenuRH(usuario);
  const [busca, setBusca] = useState("");
  const [setorFiltro, setSetorFiltro] = useState("");

  const {
    data: colaboradores = [],
    isPending,
    isError,
  } = useQuery({ queryKey: ["disc-colaboradores"], queryFn: listarColaboradoresDisc });

  const total = useMemo(() => contar(colaboradores), [colaboradores]);
  const porSetor = useMemo(() => {
    const mapa = new Map<string, ColaboradorDisc[]>();
    for (const c of colaboradores) mapa.set(c.setor, [...(mapa.get(c.setor) ?? []), c]);
    return [...mapa.entries()]
      .map(([setor, lista]) => ({ setor, c: contar(lista), n: lista.length }))
      .sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR"));
  }, [colaboradores]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return colaboradores.filter(
      (c) =>
        (!setorFiltro || c.setor === setorFiltro) &&
        (!termo || c.nome.toLowerCase().includes(termo) || c.cargo.toLowerCase().includes(termo)),
    );
  }, [colaboradores, busca, setorFiltro]);

  async function alterar(c: ColaboradorDisc, valor: string) {
    try {
      await salvarPerfilDisc(c.id, (valor || null) as PerfilDisc | null);
      await queryClient.invalidateQueries({ queryKey: ["disc-colaboradores"] });
      toast.success("Perfil atualizado.");
    } catch {
      toast.error("Não foi possível salvar o perfil.");
    }
  }

  const maior = Math.max(1, ...PERFIS_DISC.map((p) => total[p.valor]));

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="rounded-2xl border border-panel-active bg-panel p-6 sm:p-8">
          <h1 className="font-display text-3xl font-semibold text-white">Pesquisa DISC</h1>
          <p className="mt-2 text-sm text-white/80">
            Perfil comportamental dos colaboradores ativos: na organização, por setor e por colaborador.
          </p>

          {isPending ? (
            <p className="py-12 text-center text-sm text-white/80">Carregando...</p>
          ) : isError ? (
            <p className="py-12 text-center text-sm text-white/80">Não foi possível carregar os dados.</p>
          ) : (
            <>
              <h2 className="mt-8 font-display text-xl font-semibold text-white">Organização</h2>
              <div className="mt-4 grid gap-3 rounded-xl border border-panel-active p-4">
                {PERFIS_DISC.map((p) => (
                  <div key={p.valor} className="flex items-center gap-3 text-sm text-white">
                    <span className="w-28 shrink-0">{p.valor}</span>
                    <div className="h-6 flex-1 rounded bg-panel-active">
                      <div
                        className={`${TONS_DISC[p.valor].barra} h-full rounded`}
                        style={{ width: `${(total[p.valor] / maior) * 100}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-semibold tabular-nums">{total[p.valor]}</span>
                  </div>
                ))}
                <p className="text-xs text-white/70">
                  {total.nao} sem perfil definido · {colaboradores.length} colaboradores no total
                </p>
              </div>

              <h2 className="mt-8 font-display text-xl font-semibold text-white">Por setor</h2>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-white/80">
                {PERFIS_DISC.map((p) => (
                  <span key={p.valor} className="flex items-center gap-1.5">
                    <span className={`size-2.5 rounded-full ${TONS_DISC[p.valor].ponto}`} />
                    {p.valor}
                  </span>
                ))}
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-white/30" />
                  Sem perfil
                </span>
              </div>
              <div className="mt-4 grid gap-3 rounded-xl border border-panel-active p-4">
                {porSetor.map((s) => (
                  <div key={s.setor} className="grid gap-1 sm:grid-cols-[14rem_1fr] sm:items-center sm:gap-3">
                    <span className="text-sm text-white">
                      {s.setor} <span className="text-white/60">({s.n})</span>
                    </span>
                    <BarraEmpilhada c={s.c} />
                  </div>
                ))}
              </div>

              <h2 className="mt-8 font-display text-xl font-semibold text-white">Por colaborador</h2>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <label className="relative block w-full max-w-md">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60" aria-hidden />
                  <input
                    type="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar por nome ou cargo..."
                    aria-label="Buscar colaborador"
                    className="h-11 w-full rounded-lg border border-panel-active bg-background pl-10 pr-3 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand"
                  />
                </label>
                <select
                  value={setorFiltro}
                  onChange={(e) => setSetorFiltro(e.target.value)}
                  aria-label="Filtrar por setor"
                  className="h-11 rounded-lg border border-panel-active bg-background px-3 text-sm text-white"
                >
                  <option value="">Todos os setores</option>
                  {porSetor.map((s) => (
                    <option key={s.setor} value={s.setor}>
                      {s.setor}
                    </option>
                  ))}
                </select>
                <p className="text-sm text-white/70">{filtrados.length} colaboradores</p>
              </div>
              <div className="mt-4 overflow-x-auto rounded-xl border border-panel-active">
                <table className="w-full min-w-[560px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-panel-active text-left text-xs font-semibold text-white/80">
                      <th className="px-4 py-3">Colaborador</th>
                      <th className="px-4 py-3">Setor</th>
                      <th className="px-4 py-3">Cargo</th>
                      <th className="px-4 py-3">Perfil DISC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtrados.map((c) => (
                      <tr key={c.id} className="border-b border-panel-active/60 text-white">
                        <td className="px-4 py-3">{c.nome}</td>
                        <td className="px-4 py-3">{c.setor}</td>
                        <td className="px-4 py-3">{c.cargo}</td>
                        <td className="px-4 py-3">
                          {podeEditar ? (
                            <select
                              value={c.perfil ?? ""}
                              onChange={(e) => void alterar(c, e.target.value)}
                              aria-label={`Perfil DISC de ${c.nome}`}
                              className="h-9 rounded-md border border-panel-active bg-background px-2 text-sm text-white"
                            >
                              <option value="">Não definido</option>
                              {PERFIS_DISC.map((p) => (
                                <option key={p.valor} value={p.valor}>
                                  {p.valor}
                                </option>
                              ))}
                            </select>
                          ) : c.perfil ? (
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TONS_DISC[c.perfil].chip}`}>
                              {c.perfil}
                            </span>
                          ) : (
                            <span className="text-white/60">Não definido</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
