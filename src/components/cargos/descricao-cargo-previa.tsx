import type { DescritivoDetalhes } from "@/lib/cargos";

type Props = {
  cargo: string;
  detalhes: DescritivoDetalhes;
  revisao: string;
};

const BORDA = "border border-black";
const CELULA = `${BORDA} px-1.5 py-1`;

function linhas(texto: string) {
  return texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export function mesAnoAtual() {
  const hoje = new Date();
  return `${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
}

// Documento "Descrição de Cargos" (modelo do subsistema Cargos e Salários). Visual de papel, sempre claro.
export function DescricaoCargoPrevia({ cargo, detalhes, revisao }: Props) {
  const responsabilidades = linhas(detalhes.responsabilidades);
  const extras = detalhes.extras.filter((e) => e.titulo.trim() || e.conteudo.trim() || e.conteudo2.trim());

  return (
    <div className="mx-auto w-full max-w-[780px] bg-white p-3 font-sans text-[11px] leading-snug text-black shadow-lg">
      <div className={`grid grid-cols-[1fr_2.2fr_1fr] ${BORDA}`}>
        <div className="row-span-2 flex items-center justify-center border-r border-black p-2">
          <img src="/images/logo-orcoma-contabilidade.png" alt="Orcoma Contabilidade Inteligente" className="max-h-14 w-auto object-contain" />
        </div>
        <div className="border-b border-r border-black px-2 py-1 text-center">
          <div className="text-[8px]">Subsistema:</div>
          <div className="text-sm font-bold">Cargos e Salários</div>
        </div>
        <div className="border-b border-black px-2 py-1 text-center">
          <div className="text-[8px]">Página:</div>
          <div>1/1</div>
        </div>
        <div className="border-r border-black px-2 py-1 text-center">
          <div className="text-[8px]">Título:</div>
          <div className="text-sm font-bold">Descrição de Cargos</div>
        </div>
        <div className="px-2 py-1 text-center">
          <div className="text-[8px]">Última Revisão:</div>
          <div>{revisao}</div>
        </div>
      </div>

      <table className={`mt-2 w-full border-collapse ${BORDA}`}>
        <tbody>
          <tr>
            <td className={`${CELULA} w-[22%] font-bold`}>Título do Cargo:</td>
            <td className={CELULA}>{cargo}</td>
            <td className={`${CELULA} w-[14%] font-bold`}>Carreira:</td>
            <td className={`${CELULA} w-[22%]`}>{detalhes.carreira}</td>
          </tr>
          <tr>
            <td className={CELULA}>
              <strong>Área</strong>:
            </td>
            <td className={CELULA}>{detalhes.area}</td>
            <td className={`${CELULA} font-bold`}>Departamento:</td>
            <td className={CELULA}>{detalhes.departamento}</td>
          </tr>
          <tr>
            <td colSpan={4} className={CELULA}>
              <strong>Subordinação do cargo</strong>: {detalhes.subordinacao}
            </td>
          </tr>
          <tr>
            <td className={`${CELULA} font-bold`}>Supervisão sobre:</td>
            <td colSpan={3} className={CELULA}>
              {detalhes.supervisao}
            </td>
          </tr>
          <tr>
            <td className={`${CELULA} align-top font-bold`}>Missão:</td>
            <td colSpan={3} className={`${CELULA} whitespace-pre-line`}>
              {detalhes.missao}
            </td>
          </tr>
          <tr>
            <td colSpan={4} className={`${CELULA} align-top`}>
              <div className="font-bold underline">Responsabilidades:</div>
              <div className="mt-1 grid gap-1.5">
                {responsabilidades.map((item, i) => (
                  <div key={i}>- {item.replace(/^[-•]\s*/, "")}</div>
                ))}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <Competencias
        titulo="Competências Técnicas:"
        esquerda={{ titulo: "Vivência", itens: linhas(detalhes.vivencia) }}
        direita={{ titulo: "Desenvolvimento Interno", itens: linhas(detalhes.desenvolvimentoInterno) }}
      />
      <Competencias
        titulo="Competências Comportamentais:"
        esquerda={{ titulo: "Observáveis em Seleção", itens: linhas(detalhes.observaveisSelecao) }}
        direita={{ titulo: "Observáveis Internamente", itens: linhas(detalhes.observaveisInternamente) }}
      />

      {extras.map((extra, i) => (
        <div key={i} className={`-mt-px grid ${extra.duasColunas ? "grid-cols-[1fr_1.6fr_1.6fr]" : "grid-cols-[1fr_3.2fr]"} ${BORDA}`}>
          <div className="flex items-center justify-center border-r border-black p-2 text-center font-bold">
            {extra.titulo.trim() ? `${extra.titulo.trim()}:` : ""}
          </div>
          <ConteudoExtra rotulo={extra.rotulo1} texto={extra.conteudo} className={extra.duasColunas ? "border-r border-black" : ""} />
          {extra.duasColunas && <ConteudoExtra rotulo={extra.rotulo2} texto={extra.conteudo2} />}
        </div>
      ))}
    </div>
  );
}

type Coluna = { titulo: string; itens: string[] };

function Competencias({ titulo, esquerda, direita }: { titulo: string; esquerda: Coluna; direita: Coluna }) {
  return (
    <div className={`-mt-px grid grid-cols-[1fr_1.6fr_1.6fr] ${BORDA}`}>
      <div className="flex items-center justify-center border-r border-black p-2 text-center font-bold">{titulo}</div>
      <ColunaLista coluna={esquerda} className="border-r border-black" />
      <ColunaLista coluna={direita} />
    </div>
  );
}

function ColunaLista({ coluna, className = "" }: { coluna: Coluna; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-1 p-2 text-center ${className}`}>
      <div className="font-bold">{coluna.titulo}</div>
      {coluna.itens.map((item, i) => (
        <div key={i}>{item}</div>
      ))}
    </div>
  );
}

// Uma linha vira parágrafo; várias linhas viram lista com marcadores.
function ConteudoExtra({ rotulo, texto, className = "" }: { rotulo: string; texto: string; className?: string }) {
  const itens = linhas(texto);
  return (
    <div className={`p-2 ${className}`}>
      {rotulo.trim() && <div className="font-bold">{rotulo.trim().replace(/:?$/, ":")}</div>}
      {itens.length === 1 ? (
        <div>{itens[0]}</div>
      ) : (
        <ul className="list-disc pl-4">
          {itens.map((item, i) => (
            <li key={i}>{item.replace(/^[-•]\s*/, "")}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
