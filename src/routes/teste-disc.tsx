import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import TesteDisc from "@/components/inscricao/teste-disc";
import { RelatorioDisc } from "@/components/disc/relatorio-disc";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { PERFIS_DISC, TONS_DISC, type PerfilDisc } from "@/components/processos-seletivos/perfis-disc";
import { useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { supabase } from "@/integrations/supabase/client";
import { decodeCode } from "@/lib/disc/disc-core";
import { perfisDoCodigo } from "@/lib/disc/perfis-do-resultado";

// A tipagem gerada do banco ainda não inclui as funções de DISC.
const db = supabase as unknown as SupabaseClient<any>;

export const Route = createFileRoute("/teste-disc")({
  head: () => ({ meta: [{ title: "Teste DISC — Orcoma Orkomakers" }] }),
  component: TesteDiscPage,
});

// Cores 3D de cada perfil: cor clara (brilho), cor principal e cor escura (sombra da borda).
const CORES_3D: Record<PerfilDisc, { clara: string; base: string; escura: string }> = {
  Comunicador: { clara: "#fde68a", base: "#fbbf24", escura: "#b45309" },
  Executor: { clara: "#fca5a5", base: "#ef4444", escura: "#991b1b" },
  Analista: { clara: "#93c5fd", base: "#2563eb", escura: "#1e3a8a" },
  Planejador: { clara: "#6ee7b7", base: "#10b981", escura: "#065f46" },
};

// Círculo 3D com a letra do perfil (E, P, A, C) na cor do perfil.
function BadgePerfil({ perfil, rotulo }: { perfil: PerfilDisc; rotulo: string }) {
  const letra = PERFIS_DISC.find((p) => p.valor === perfil)?.atalho ?? "";
  const cor = CORES_3D[perfil];
  return (
    <div className="flex flex-col items-center gap-2">
      <span
        aria-label={perfil}
        className="relative flex size-28 items-center justify-center overflow-hidden rounded-full"
        style={{
          background: `radial-gradient(circle at 32% 26%, ${cor.clara} 0%, ${cor.base} 45%, ${cor.escura} 100%)`,
          boxShadow:
            "inset 0 -8px 14px rgba(0,0,0,0.35), inset 0 6px 10px rgba(255,255,255,0.35), 0 12px 24px rgba(0,0,0,0.55), 0 0 0 5px rgba(255,255,255,0.12)",
        }}
      >
        {/* Brilho de vidro no topo */}
        <span
          aria-hidden
          className="pointer-events-none absolute left-[14%] top-[8%] h-[38%] w-[60%] rounded-full"
          style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.7), rgba(255,255,255,0))" }}
        />
        <span
          className="relative text-5xl font-black text-white"
          style={{ textShadow: "0 3px 0 rgba(0,0,0,0.25), 0 6px 12px rgba(0,0,0,0.45)" }}
        >
          {letra}
        </span>
      </span>
      <span className="text-xs font-semibold uppercase tracking-wide text-white/70">{rotulo}</span>
    </div>
  );
}

// Código do DISC de quem está logado (null se ainda não fez o teste).
async function buscarMeuResultado(): Promise<string | null> {
  const { data, error } = await db.rpc("meu_resultado_disc");
  if (error) throw error;
  return (data as string | null) ?? null;
}

function TesteDiscPage() {
  const queryClient = useQueryClient();
  const { data: usuario, isPending: carregandoUsuario } = useUsuarioLogado();
  const [fazendoTeste, setFazendoTeste] = useState(false);

  const {
    data: codigo,
    isPending: carregandoResultado,
    isError,
  } = useQuery({
    queryKey: ["meu-resultado-disc", usuario?.email],
    queryFn: buscarMeuResultado,
    enabled: Boolean(usuario?.email),
    // Sem repetições: se a consulta falhar, a tela mostra o erro na hora em vez de ficar em "Carregando...".
    retry: false,
  });

  const perfis = useMemo(() => (codigo ? perfisDoCodigo(codigo) : null), [codigo]);

  // Chamado pelo teste ao concluir. Se o banco recusar (já existe resultado), o erro aparece no teste.
  async function salvarResultado(novoCodigo: string) {
    const perfisNovos = perfisDoCodigo(novoCodigo);
    if (!perfisNovos) throw new Error("Não foi possível calcular o seu perfil. Tente novamente.");
    const { data, error } = await db.rpc("registrar_meu_resultado_disc", {
      p_codigo: novoCodigo,
      p_perfil_principal: perfisNovos.principal,
      p_perfil_secundario: perfisNovos.secundario,
    });
    if (error) throw new Error("Não foi possível salvar a sua avaliação. Tente novamente.");
    if (!data) throw new Error("Esta avaliação já foi realizada e não pode ser refeita.");
    await queryClient.invalidateQueries({ queryKey: ["meu-resultado-disc"] });
  }

  const carregando = carregandoUsuario || (Boolean(usuario) && carregandoResultado);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="rounded-2xl border border-panel-active bg-panel p-6 sm:p-8">
          <h1 className="font-display text-3xl font-semibold text-white">Teste DISC</h1>

          {usuario ? (
            <div className="mt-6 flex items-center gap-4 rounded-xl border border-panel-active p-4">
              {usuario.fotoUrl ? (
                <img src={usuario.fotoUrl} alt="" className="h-[300px] w-[300px] shrink-0 object-cover" />
              ) : (
                <div className="flex h-[300px] w-[300px] shrink-0 items-center justify-center bg-panel-active text-5xl font-semibold text-white">
                  {usuario.nomeCompleto.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-3xl font-semibold text-white">{usuario.nomeCompleto}</p>
                <p className="truncate text-xl text-white/70">
                  {[usuario.cargoVisivel || usuario.cargo, usuario.setor].filter(Boolean).join(" · ")}
                </p>
              </div>
              {perfis ? (
                <div className="ml-auto flex shrink-0 items-start gap-3 pr-2">
                  <BadgePerfil perfil={perfis.principal} rotulo="Mais forte" />
                  {perfis.secundario ? <BadgePerfil perfil={perfis.secundario} rotulo="Secundário" /> : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {carregando ? (
            <p className="py-12 text-center text-sm text-white/80">Carregando...</p>
          ) : isError ? (
            <p className="py-12 text-center text-sm text-white/80">Não foi possível carregar o seu resultado.</p>
          ) : codigo ? (
            <div className="mt-6 overflow-hidden rounded-2xl bg-white p-6 text-slate-900 sm:p-8">
              <h2 className="font-display text-2xl font-bold">Seu resultado</h2>
              <p className="mt-1 text-sm text-slate-600">
                Esta avaliação já foi realizada e só pode ser feita uma vez.
              </p>
              <div className="mt-6">
                <RelatorioDisc doc={decodeCode(codigo)} visaoCandidato />
              </div>
            </div>
          ) : fazendoTeste ? (
            <div className="mt-6 overflow-hidden rounded-2xl bg-white text-slate-900">
              <TesteDisc nomeCandidato={usuario?.nomeCompleto ?? ""} salvarResultado={salvarResultado} />
            </div>
          ) : (
            <div className="mt-6 grid justify-items-start gap-4">
              <p className="text-sm text-white/80">
                Você ainda não realizou o teste DISC. São três etapas curtas, em torno de 10 a 15 minutos. Depois de
                concluir, o resultado fica registrado e não é possível refazer o teste.
              </p>
              <button
                type="button"
                onClick={() => setFazendoTeste(true)}
                disabled={!usuario}
                className="rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                Realizar Teste DISC!
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
