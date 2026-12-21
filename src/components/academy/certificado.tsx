import { createPortal } from "react-dom";
import { Printer } from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { textoDuracao, type CertificadoAcademy, type ModeloCertificado } from "@/lib/academy";

function SeloISO() {
  return (
    <svg viewBox="0 0 100 100" className="size-full" role="img" aria-label="Selo ISO 9001:2015">
      <defs>
        <path id="arco-topo" d="M 14 50 A 36 36 0 0 1 86 50" />
        <path id="arco-base" d="M 10 50 A 40 40 0 0 0 90 50" />
      </defs>
      <defs>
        <radialGradient id="ouro-selo" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffe27a" />
          <stop offset="0.6" stopColor="#e5ab1c" />
          <stop offset="1" stopColor="#b97f0c" />
        </radialGradient>
      </defs>
      <polygon points="50.0,1.0 53.6,4.6 57.7,1.6 60.6,5.8 65.1,3.4 67.4,8.0 72.2,6.3 73.8,11.2 78.8,10.4 79.5,15.4 84.6,15.4 84.6,20.5 89.6,21.2 88.8,26.2 93.7,27.8 92.0,32.6 96.6,34.9 94.2,39.4 98.4,42.3 95.4,46.4 99.0,50.0 95.4,53.6 98.4,57.7 94.2,60.6 96.6,65.1 92.0,67.4 93.7,72.2 88.8,73.8 89.6,78.8 84.6,79.5 84.6,84.6 79.5,84.6 78.8,89.6 73.8,88.8 72.2,93.7 67.4,92.0 65.1,96.6 60.6,94.2 57.7,98.4 53.6,95.4 50.0,99.0 46.4,95.4 42.3,98.4 39.4,94.2 34.9,96.6 32.6,92.0 27.8,93.7 26.2,88.8 21.2,89.6 20.5,84.6 15.4,84.6 15.4,79.5 10.4,78.8 11.2,73.8 6.3,72.2 8.0,67.4 3.4,65.1 5.8,60.6 1.6,57.7 4.6,53.6 1.0,50.0 4.6,46.4 1.6,42.3 5.8,39.4 3.4,34.9 8.0,32.6 6.3,27.8 11.2,26.2 10.4,21.2 15.4,20.5 15.4,15.4 20.5,15.4 21.2,10.4 26.2,11.2 27.8,6.3 32.6,8.0 34.9,3.4 39.4,5.8 42.3,1.6 46.4,4.6" fill="url(#ouro-selo)" />
      <circle cx="50" cy="50" r="41" fill="none" stroke="#b97f0c" strokeWidth="0.6" />
      <circle cx="50" cy="50" r="27.5" fill="#111" stroke="#fff3b0" strokeWidth="1" />
      <text x="20" y="53" fontSize="6" fill="#111" textAnchor="middle">★</text>
      <text x="80" y="53" fontSize="6" fill="#111" textAnchor="middle">★</text>
      <text fontSize="6.6" fontWeight="800" fill="#111" letterSpacing="0.4">
        <textPath href="#arco-topo" startOffset="50%" textAnchor="middle">EMPRESA CERTIFICADA</textPath>
      </text>
      <text fontSize="6.6" fontWeight="800" fill="#111" letterSpacing="0.4">
        <textPath href="#arco-base" startOffset="50%" textAnchor="middle">GESTÃO DA QUALIDADE</textPath>
      </text>
      <text x="50" y="52" textAnchor="middle" fontSize="19" fontWeight="800" fill="#f6c93a">ISO</text>
      <text x="50" y="63" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff">9001:2015</text>
    </svg>
  );
}

// Certificado no estilo "ISO": faixa azul à esquerda, selo, logo e assinatura. Medidas em cqw para escalar com a folha.
function FolhaISO({
  certificado,
  modelo,
}: {
  certificado: CertificadoAcademy;
  modelo: ModeloCertificado;
}) {
  const data = new Date(certificado.emitidoEm).toLocaleDateString("pt-BR");
  const cqw = (n: number) => `${n}cqw`;
  return (
    <div
      className="relative mx-auto aspect-[1.41/1] w-full max-w-[973px] overflow-hidden bg-white text-center text-[#111]"
      style={{ containerType: "inline-size", fontFamily: "Poppins, system-ui, sans-serif" }}
    >
      <svg
        className="absolute inset-y-0 left-0 h-full"
        style={{ width: "26%" }}
        viewBox="0 0 260 690"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path d="M0 0 H170 C235 70 245 150 200 235 C150 330 120 400 135 480 C150 560 130 640 105 690 H0 Z" fill="#14235a" />
      </svg>
      <svg
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.07]"
        style={{ width: "52%" }}
        viewBox="0 0 100 100"
        aria-hidden
      >
        <circle cx="50" cy="50" r="48" fill="#d9a514" />
      </svg>
      <div
        className="absolute left-[2%] bottom-[1.5%]"
        style={{ width: "17%", aspectRatio: "177/165" }}
      >
        <img src="/images/selo-iso-9001.png" alt="Selo ISO 9001:2015" className="size-full object-contain" />
      </div>

      <div className="absolute inset-0 flex flex-col items-center" style={{ padding: `${cqw(4)} ${cqw(5)} 0 ${cqw(14)}` }}>
        <h2 style={{ fontSize: cqw(6.2), fontWeight: 800, letterSpacing: "0.04em", color: "#14235a" }}>
          CERTIFICADO
        </h2>
        <p style={{ marginTop: cqw(3.4), fontSize: cqw(1.7), fontWeight: 600 }}>Certificamos que</p>
        <p style={{ marginTop: cqw(1.2), fontSize: cqw(2.7), fontWeight: 700 }}>{certificado.nome}</p>
        <p style={{ marginTop: cqw(1.8), fontSize: cqw(1.5), fontWeight: 600 }}>
          Concluiu o curso
          {certificado.cargaHorariaMin > 0
            ? ` com a carga horária de ${textoDuracao(certificado.cargaHorariaMin)}`
            : ""}
        </p>
        <p
          style={{
            marginTop: cqw(1.6),
            fontSize: cqw(3.2),
            fontWeight: 800,
            lineHeight: 1.2,
            maxWidth: "92%",
          }}
        >
          {certificado.cursoTitulo}
        </p>
        {modelo.subtitulo ? (
          <p style={{ marginTop: cqw(1.6), fontSize: cqw(1.7), fontWeight: 500 }}>{modelo.subtitulo}</p>
        ) : null}
        {modelo.temas ? (
          <p
            style={{ marginTop: cqw(1.8), fontSize: cqw(1.15), lineHeight: 1.5, maxWidth: "94%" }}
          >
            <strong>Temas abordados:</strong> {modelo.temas}
          </p>
        ) : null}
        <p style={{ marginTop: cqw(1.8), fontSize: cqw(1), color: "#555" }}>Emitido em {data}</p>

        <div
          className="mt-auto flex w-full items-end justify-center"
          style={{ gap: cqw(3), paddingBottom: cqw(2) }}
        >
          <img
            src="/images/logo-grupo-orcoma-azul.png"
            alt="Grupo Orcoma"
            style={{ height: cqw(8) }}
            className="w-auto object-contain"
          />
          <span style={{ width: 1, height: cqw(7), background: "#999" }} aria-hidden />
          <div style={{ width: cqw(24) }}>
            {modelo.assinaturaUrl ? (
              <img
                src={modelo.assinaturaUrl}
                alt="Assinatura"
                style={{ height: cqw(6) }}
                className="mx-auto w-auto object-contain"
              />
            ) : (
              <div style={{ height: cqw(6) }} />
            )}
            <div style={{ borderTop: `${cqw(0.3)} solid #14235a`, paddingTop: cqw(0.5) }}>
              <p style={{ fontSize: cqw(1.2), fontWeight: 500 }}>{modelo.assinanteNome}</p>
              <p style={{ fontSize: cqw(1.2), fontWeight: 500 }}>{modelo.assinanteCargo}</p>
            </div>
          </div>
        </div>
        <p style={{ fontSize: cqw(0.8), color: "#888", paddingBottom: cqw(0.8) }}>
          Código de validação: {certificado.codigo}
        </p>
      </div>
    </div>
  );
}

// Exportado para a prévia na Gestão Academy.
export function FolhaCertificado({
  certificado,
  modelo,
}: {
  certificado: CertificadoAcademy;
  modelo: ModeloCertificado | null;
}) {
  return modelo ? <FolhaISO certificado={certificado} modelo={modelo} /> : <Folha certificado={certificado} />;
}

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
  modelo = null,
  onFechar,
}: {
  certificado: CertificadoAcademy | null;
  modelo?: ModeloCertificado | null;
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
            <FolhaCertificado certificado={certificado} modelo={modelo} />
            {createPortal(
              <div className="somente-impressao">
                <FolhaCertificado certificado={certificado} modelo={modelo} />
              </div>,
              document.body,
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
