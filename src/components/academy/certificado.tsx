import { createPortal } from "react-dom";
import { Printer } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { textoDuracao, type CertificadoAcademy } from "@/lib/academy";

function Folha({ certificado }: { certificado: CertificadoAcademy }) {
  const data = new Date(certificado.emitidoEm).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return (
    <div className="mx-auto flex aspect-[1.414/1] w-full max-w-[860px] flex-col items-center justify-center border-[10px] border-double border-[#1e3a8a] bg-white p-10 text-center text-black">
      <img
        src="/images/logo-orcoma-floww.png"
        alt="Orcoma Floww"
        className="h-16 w-auto object-contain"
      />
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-[#1e3a8a]">
        Orcoma Academy · Orcomakers
      </p>
      <h2 className="mt-2 font-serif text-4xl font-bold text-[#1e3a8a]">
        Certificado de Conclusão
      </h2>
      <p className="mt-6 text-sm">Certificamos que</p>
      <p className="mt-1 font-serif text-3xl font-bold">{certificado.nome}</p>
      <p className="mt-4 max-w-xl text-sm leading-relaxed">
        concluiu o curso <strong>{certificado.cursoTitulo}</strong>
        {certificado.cargaHorariaMin > 0 ? (
          <>, com carga horária de {textoDuracao(certificado.cargaHorariaMin)}</>
        ) : null}
        .
      </p>
      <p className="mt-6 text-sm">{data}</p>
      <p className="mt-auto pt-6 text-[10px] text-neutral-500">
        Código de validação: {certificado.codigo}
      </p>
    </div>
  );
}

// Certificado em tela e pronto para imprimir ou salvar em PDF (mesma impressão A4 dos descritivos de cargo).
export function CertificadoDialog({
  certificado,
  onFechar,
}: {
  certificado: CertificadoAcademy | null;
  onFechar: () => void;
}) {
  return (
    <Dialog open={certificado !== null} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90vh] max-w-[940px] overflow-y-auto border-panel-active bg-panel">
        <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0 pr-8">
          <DialogTitle className="text-foreground">Certificado</DialogTitle>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-brand px-3 py-1.5 text-sm font-semibold text-brand transition hover:bg-brand/10"
          >
            <Printer className="size-4" aria-hidden /> Imprimir / salvar PDF
          </button>
        </DialogHeader>
        {certificado ? (
          <>
            <Folha certificado={certificado} />
            {createPortal(
              <div className="somente-impressao">
                <Folha certificado={certificado} />
              </div>,
              document.body,
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
