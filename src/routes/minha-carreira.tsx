import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { DescritivosCargo } from "@/components/carreira/descritivos-cargo";
import { CartaoCarreira } from "@/components/carreira/cartao-carreira";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { buscarColaborador } from "@/lib/colaborador-detalhe";
import { dataBrasil } from "@/lib/ferias-ciclos";
import { listarMinhaCarreira, type EtapaCarreira } from "@/lib/minha-carreira";
import { useUsuarioLogado } from "@/hooks/use-usuario-logado";

// Simulação visual: abra /minha-carreira?simulacao=1 para ver uma carreira de exemplo. Não grava nada.
const DEPARTAMENTO_TI = "Departamento TI/Desenvolvimento";
const ETAPAS_SIMULADAS: EtapaCarreira[] = ([
  { id: "sim-1", cargo: "Auxiliar de TI", departamento: DEPARTAMENTO_TI, inicio: new Date(2025, 11, 22), origem: "inicial", gestor: false },
  { id: "sim-2", cargo: "Desenvolvedor de Software Jr", departamento: DEPARTAMENTO_TI, inicio: new Date(2026, 2, 10), origem: "alteracao", gestor: false },
  { id: "sim-3", cargo: "Desenvolvedor de Software Pleno", departamento: DEPARTAMENTO_TI, inicio: new Date(2026, 6, 1), origem: "alteracao", gestor: false },
  { id: "sim-4", cargo: "Desenvolvedor de Software Sênior", departamento: DEPARTAMENTO_TI, inicio: new Date(2026, 9, 15), origem: "alteracao", gestor: false },
  { id: "sim-5", cargo: "Consultor de Software", departamento: DEPARTAMENTO_TI, inicio: new Date(2026, 10, 1), origem: "alteracao", gestor: true },
] as Omit<EtapaCarreira, "foto">[]).map((etapa) => ({ ...etapa, foto: null }));

function simulacaoAtiva() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).has("simulacao");
}

export const Route = createFileRoute("/minha-carreira")({
  head: () => ({ meta: [{ title: "Minha carreira — Orcoma Orkomakers" }] }),
  component: MinhaCarreiraPage,
});

function MinhaCarreiraPage() {
  const { data: usuario } = useUsuarioLogado();
  const email = usuario?.email ?? "";

  const carreira = useQuery({
    queryKey: ["minha-carreira", email],
    queryFn: () => listarMinhaCarreira(email),
    enabled: email !== "",
  });

  const pessoa = useQuery({
    queryKey: ["minha-carreira-pessoa", email],
    queryFn: () => buscarColaborador({ email }),
    enabled: email !== "",
  });

  const nome = pessoa.data?.["nome_completo"] || pessoa.data?.["nome"] || usuario?.nomeCompleto || "";
  const foto = pessoa.data?.["foto_url"] || null;
  const etapas = simulacaoAtiva() ? ETAPAS_SIMULADAS : (carreira.data ?? []);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <div className="mb-8">
          <p className="text-sm text-white/80">Minha Área</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">Minha carreira</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80">
            Cada crachá é um cargo que você teve na Orcoma, em ordem de data.
          </p>
        </div>

        {carreira.isPending ? (
          <p className="text-sm text-white/80">Carregando...</p>
        ) : carreira.isError ? (
          <p className="text-sm text-red-400">Não foi possível carregar sua carreira.</p>
        ) : etapas.length === 0 ? (
          <p className="text-sm text-white/80">
            Ainda não há histórico de cargos registrado. Ele passa a ser registrado a partir de cada alteração no seu
            cadastro.
          </p>
        ) : (
          <div className="relative">
          <div className="overflow-x-auto pb-6">
            <div className="relative flex min-w-max items-start gap-10 pr-6">
              {/* Linha do tempo, na altura dos pontos. */}
              <div className="pointer-events-none absolute inset-x-0 top-[5px] h-0.5 bg-brand/50" aria-hidden />
              {etapas.map((etapa, indice) => (
                <div key={etapa.id} className="relative flex flex-col gap-4">
                  <div className="flex items-center gap-2">
                    <span className="size-3 rounded-full bg-brand ring-4 ring-background" aria-hidden />
                    <span className="text-xs font-semibold tabular-nums text-white/85">{dataBrasil(etapa.inicio)}</span>
                  </div>
                  <CartaoCarreira
                    nome={nome}
                    foto={indice === etapas.length - 1 ? foto : (etapa.foto ?? null)}
                    cargo={etapa.cargo}
                    departamento={etapa.departamento}
                    desde={dataBrasil(etapa.inicio)}
                    atual={indice === etapas.length - 1}
                    gestor={etapa.gestor}
                  />
                </div>
              ))}
            </div>
          </div>
          {/* Seta fixa na borda direita da área visível: aponta para a frente, mesmo com a rolagem no meio. */}
          <div
            className="pointer-events-none absolute right-0 top-[5px] z-10 size-0 -translate-y-1/2 border-y-[8px] border-l-[14px] border-y-transparent border-l-amber-400"
            aria-hidden
          />
          </div>
        )}

        <DescritivosCargo
          cargosDaPessoa={[etapas[etapas.length - 1]?.cargo ?? "", usuario?.cargo ?? "", usuario?.cargoVisivel ?? ""]}
        />
      </main>
    </div>
  );
}
