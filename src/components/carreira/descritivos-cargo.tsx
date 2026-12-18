import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { FileText, Printer } from "lucide-react";

import { DescricaoCargoPrevia, mesAnoAtual } from "@/components/cargos/descricao-cargo-previa";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listarCargos, podeVerDescritivo, reconhecido, temDescritivo, type Cargo } from "@/lib/cargos";

// Descritivos de cargo que a pessoa pode consultar: o do próprio nível e os de níveis abaixo.
// `cargosDaPessoa` traz os nomes de cargo conhecidos dela (cargo do crachá, cargo e cargo visível do cadastro).
// Vale o primeiro que está na hierarquia (Analista, Assistente, Auxiliar...); senão, o primeiro preenchido.
export function DescritivosCargo({ cargosDaPessoa }: { cargosDaPessoa: string[] }) {
  const candidatos = cargosDaPessoa.map((c) => c.trim()).filter(Boolean);
  const cargoDaPessoa = candidatos.find(reconhecido) ?? candidatos[0] ?? "";
  const [aberto, setAberto] = useState<Cargo | null>(null);
  const {
    data: cargos = [],
    isPending,
    isError,
  } = useQuery({ queryKey: ["cargos"], queryFn: listarCargos });

  const permitidos = useMemo(
    () => cargos.filter((c) => temDescritivo(c) && podeVerDescritivo(cargoDaPessoa, c.nome)),
    [cargos, cargoDaPessoa],
  );

  if (!cargoDaPessoa.trim() || isError) return null;

  return (
    <section className="mt-10" aria-labelledby="descritivos-titulo">
      <h2 id="descritivos-titulo" className="font-display text-xl font-semibold text-white">
        Descritivo de cargo
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-white/80">
        Veja o descritivo do seu nível e dos níveis abaixo do seu.
      </p>
      {isPending ? (
        <p className="mt-4 text-sm text-white/80">Carregando...</p>
      ) : permitidos.length === 0 ? (
        <p className="mt-4 text-sm text-white/80">
          Nenhum descritivo disponível para o seu nível no momento (cargo considerado: {cargoDaPessoa}).
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {permitidos.map((cargo) => (
            <li key={cargo.id}>
              <button
                type="button"
                onClick={() => setAberto(cargo)}
                className="flex w-full items-center gap-3 rounded-xl border border-panel-active bg-panel p-4 text-left transition hover:border-brand/60"
              >
                <FileText className="size-5 shrink-0 text-brand" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white">
                    {cargo.nome}
                  </span>
                  {cargo.setor ? (
                    <span className="block truncate text-xs text-white/70">{cargo.setor}</span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={aberto !== null} onOpenChange={(o) => !o && setAberto(null)}>
        <DialogContent className="max-h-[90vh] max-w-[860px] overflow-y-auto border-panel-active bg-panel">
          <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-8">
            <DialogTitle className="text-foreground">{aberto?.nome}</DialogTitle>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-brand px-3 py-1.5 text-sm font-semibold text-brand transition hover:bg-brand/10"
            >
              <Printer className="size-4" aria-hidden /> Imprimir / salvar PDF
            </button>
          </DialogHeader>
          {aberto
            ? (() => {
                const folha = (
                  <DescricaoCargoPrevia
                    cargo={aberto.nome}
                    detalhes={{
                      ...aberto.descritivoDetalhes,
                      area: aberto.descritivoDetalhes.area || aberto.setor,
                      departamento: aberto.descritivoDetalhes.departamento || aberto.setor,
                    }}
                    revisao={aberto.descritivoDetalhes.revisao || mesAnoAtual()}
                  />
                );
                return (
                  <>
                    {folha}
                    {createPortal(<div className="somente-impressao">{folha}</div>, document.body)}
                  </>
                );
              })()
            : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
