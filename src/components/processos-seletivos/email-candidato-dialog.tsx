import { useState } from "react";

export type EtapaComEmail = "Triagem" | "Entrevista" | "Proposta" | "Reprovado";

export type DadosEntrevistaEmail = { local: string; data: string; horario: string; levar: string; mensagem: string };

const CAMPO =
  "w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand";

export function etapaTemEmail(etapa: string): etapa is EtapaComEmail {
  return etapa === "Triagem" || etapa === "Entrevista" || etapa === "Proposta" || etapa === "Reprovado";
}

function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

// Texto inicial de cada etapa. O RH edita livremente antes de enviar.
// Para Reprovado, o motivo e a justificativa internos nunca entram no texto.
export function modeloEmail(etapa: EtapaComEmail, nome: string, cargo: string, entrevista?: DadosEntrevistaEmail) {
  const ola = `Olá, ${primeiroNome(nome)}!`;
  switch (etapa) {
    case "Triagem":
      return {
        assunto: `Sua candidatura está em análise – ${cargo}`,
        mensagem: `${ola}\n\nPassamos para avisar que sua candidatura para a vaga de ${cargo} avançou para a etapa de triagem. Nossa equipe está analisando seu perfil e entraremos em contato assim que houver novidades.\n\nObrigado pelo interesse em fazer parte da Orcoma!`,
      };
    case "Entrevista": {
      const dataBr = entrevista?.data ? entrevista.data.split("-").reverse().join("/") : "";
      const detalhes = entrevista
        ? [
            `Data: ${dataBr} às ${entrevista.horario}`,
            `Local: ${entrevista.local}`,
            entrevista.levar ? `O que levar: ${entrevista.levar}` : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "";
      return {
        assunto: `Convite para entrevista – ${cargo}`,
        mensagem: `${ola}\n\nTemos uma ótima notícia: você avançou para a etapa de entrevista da vaga de ${cargo}.\n\n${detalhes}${entrevista?.mensagem ? `\n\n${entrevista.mensagem}` : ""}`,
      };
    }
    case "Proposta":
      return {
        assunto: `Novidades sobre sua candidatura – ${cargo}`,
        mensagem: `${ola}\n\nTemos uma ótima notícia: você avançou para a etapa de proposta da vaga de ${cargo}. Em breve nossa equipe entrará em contato para conversar sobre os próximos passos.\n\nObrigado por todo o seu empenho até aqui!`,
      };
    case "Reprovado":
      return {
        assunto: `Retorno sobre sua candidatura – ${cargo}`,
        mensagem: `${ola}\n\nAgradecemos muito o seu interesse e o tempo dedicado ao nosso processo seletivo para a vaga de ${cargo}.\n\nApós a avaliação, neste momento optamos por seguir com outros candidatos. Desejamos sucesso em sua trajetória e esperamos cruzar novamente nossos caminhos.`,
      };
  }
}

type Props = {
  etapa: EtapaComEmail;
  candidatoNome: string;
  candidatoEmail: string;
  cargo: string;
  entrevista?: DadosEntrevistaEmail | undefined;
  enviando: boolean;
  onEnviar: (assunto: string, mensagem: string) => void;
  onNaoEnviar: () => void;
};

// Pergunta ao RH se quer avisar o candidato da nova etapa, com assunto e mensagem editáveis.
export function EmailCandidatoDialog({ etapa, candidatoNome, candidatoEmail, cargo, entrevista, enviando, onEnviar, onNaoEnviar }: Props) {
  const [modelo] = useState(() => modeloEmail(etapa, candidatoNome, cargo, entrevista));
  const [assunto, setAssunto] = useState(modelo.assunto);
  const [mensagem, setMensagem] = useState(modelo.mensagem);
  const semEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidatoEmail.trim());
  const podeEnviar = !semEmail && assunto.trim() !== "" && mensagem.trim() !== "" && !enviando;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="email-candidato-titulo"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
      >
        <h2 id="email-candidato-titulo" className="font-display text-xl font-semibold text-white">
          Avisar o candidato por e-mail?
        </h2>
        <p className="mt-1 text-sm text-white/80">
          <strong>{candidatoNome}</strong> foi movido(a) para <strong>{etapa}</strong>. Revise o texto abaixo; nada é enviado sem a sua confirmação.
        </p>

        <p className="mt-3 text-sm text-white/70">
          Para:{" "}
          {semEmail ? (
            <span className="font-semibold text-destructive">candidato sem e-mail válido cadastrado</span>
          ) : (
            <strong className="text-white">{candidatoEmail}</strong>
          )}
        </p>

        <label className="mt-4 grid gap-1.5 text-sm font-semibold text-white">
          Assunto
          <input value={assunto} onChange={(e) => setAssunto(e.target.value)} maxLength={200} className={`${CAMPO} h-10`} />
        </label>
        <label className="mt-4 grid gap-1.5 text-sm font-semibold text-white">
          Mensagem
          <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={5000} rows={12} className={`${CAMPO} py-2 font-normal`} />
        </label>
        {etapa === "Reprovado" && (
          <p className="mt-2 text-xs text-white/60">O motivo e a justificativa registrados internamente não são incluídos no e-mail.</p>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onNaoEnviar}
            disabled={enviando}
            className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active disabled:opacity-50"
          >
            Não enviar
          </button>
          <button
            type="button"
            onClick={() => onEnviar(assunto.trim(), mensagem.trim())}
            disabled={!podeEnviar}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Enviando..." : "Enviar e-mail"}
          </button>
        </div>
      </div>
    </div>
  );
}
