import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { CartaoCarreira } from "@/components/carreira/cartao-carreira";
import { buscarColaborador } from "@/lib/colaborador-detalhe";
import { dataBrasil } from "@/lib/ferias-ciclos";
import { listarMinhaCarreira } from "@/lib/minha-carreira";
import { useUsuarioLogado } from "@/hooks/use-usuario-logado";

// Mesmo tamanho dos crachás da página Minha Carreira (19 × 30 rem). Medidas com unidade: sem ela o React usaria pixels.
const ESCALA = 1;
const LARGURA = "19rem";
const ALTURA = "30rem";
const LARGURA_ORIGINAL = "19rem";
const ALTURA_ORIGINAL = "30rem";

// Resumo da carreira da própria pessoa na página inicial. Mostra os crachás em faixa e leva à página completa.
export function ResumoCarreira() {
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

  const etapas = carreira.data ?? [];
  const nome = pessoa.data?.["nome_completo"] || pessoa.data?.["nome"] || usuario?.nomeCompleto || "";
  const fotoAtual = pessoa.data?.["foto_url"] || null;

  return (
    <section className="mt-8 w-full px-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">Resumo da minha carreira</h1>
          <p className="mt-1 text-sm text-amber-600">Os cargos que você teve na Orcoma, do mais antigo ao atual.</p>
        </div>
        <Link
          to="/minha-carreira"
          className="rounded-lg border border-brand px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand/10"
        >
          Ver mais
        </Link>
      </div>

      {carreira.isPending ? (
        <p className="mt-6 text-sm text-white/80">Carregando...</p>
      ) : carreira.isError ? (
        <p className="mt-6 text-sm text-red-400">Não foi possível carregar sua carreira.</p>
      ) : etapas.length === 0 ? (
        <p className="mt-6 text-sm text-white/80">Ainda não há histórico de cargos registrado.</p>
      ) : (
        <div className="mt-6 overflow-x-auto pb-2">
          <div className="flex min-w-max items-start gap-5 pr-2">
            {etapas.map((etapa, indice) => {
              const atual = indice === etapas.length - 1;
              return (
                <div key={etapa.id} className="flex flex-col gap-2">
                  <span className="text-xs font-semibold tabular-nums text-white/85">{dataBrasil(etapa.inicio)}</span>
                  <div className="overflow-hidden" style={{ width: LARGURA, height: ALTURA }}>
                    <div
                      className="origin-top-left"
                      style={{ width: LARGURA_ORIGINAL, height: ALTURA_ORIGINAL, transform: `scale(${ESCALA})` }}
                    >
                      <CartaoCarreira
                        nome={nome}
                        foto={atual ? fotoAtual : etapa.foto}
                        cargo={etapa.cargo}
                        departamento={etapa.departamento}
                        desde={dataBrasil(etapa.inicio)}
                        atual={atual}
                        gestor={etapa.gestor}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
