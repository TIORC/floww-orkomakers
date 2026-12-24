import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import { CursoAcademyDialog } from "@/components/academy/cursos-academy";
import { listarCursos } from "@/lib/academy";
import type { TarefaOnboardingId } from "@/lib/onboarding-novo-inicio";

const URL_VIDEO_RECLAMACOES =
  "https://drive.google.com/file/d/1UbLdWW7Thm5JKQTI1aSQGohr6O8RsGqO/view?usp=drive_link";

const CURSO_RECLAMACOES = /reclama[cç][aã]o de cliente/i;

// "Assistir ao vídeo" abre o curso de reclamações no mesmo modal da Academy.
// Se o curso não estiver cadastrado e publicado, mantém o link direto do vídeo.
function AssistirVideoReclamacoes() {
  const [aberto, setAberto] = useState(false);
  const cursos = useQuery({ queryKey: ["academy-cursos"], queryFn: listarCursos });
  const curso = cursos.data?.find((c) => c.publicado && CURSO_RECLAMACOES.test(c.titulo)) ?? null;

  if (!curso && !cursos.isPending) {
    return (
      <a
        href={URL_VIDEO_RECLAMACOES}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all text-brand underline"
      >
        Assistir ao vídeo
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={!curso}
        onClick={() => setAberto(true)}
        className="text-brand underline disabled:opacity-60"
      >
        Assistir ao vídeo
      </button>
      <CursoAcademyDialog curso={aberto ? curso : null} onFechar={() => setAberto(false)} />
    </>
  );
}

const FORMULARIOS = [
  {
    nome: "Não conformidade/ Reclamação de Clientes",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSef7dboOVakdjFa0rSDTyyfPgW62BicvOE49_ePG9fhwZr5ng/viewform",
  },
  {
    nome: "Multas",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSfGzVBTc8lDo84ySUsE4D2BNr9yAIt9B0pQFTKMBUS9Balcag/viewform",
  },
  {
    nome: "Análise de Ferramentas",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSejZNS3odmxCi_FaF13P0-uxhwZsufuoVuXnh7lYoTPvwlFTQ/viewform",
  },
  {
    nome: "Projeto - Reconhecimento de Ideias",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSfegDdypOmWgP9BGfp0b7E15FQ9j7HVsOA1rOGAwXkms9Q4Jw/viewform",
  },
  {
    nome: "Projeto - Excelência Operacional (Melhorias NC)",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSfVJfy-CO-WglS4DFugl8ZjgirrXegTZOLBjDFwWPTFMfBQ6g/viewform",
  },
];

// Conteúdo de cada tarefa, mostrado no modal ao clicar nela. Tarefa sem conteúdo cadastrado fica sem texto.
export const CONTEUDO_TAREFAS: Partial<Record<TarefaOnboardingId, ReactNode>> = {
  reclamacoes: (
    <div className="space-y-4">
      <p>
        Vídeo orientativo sobre como reagir e como lidar com uma reclamação de cliente:{" "}
        <AssistirVideoReclamacoes />
      </p>
      <p className="text-xs italic">Obs.: Este assunto será incrementado em política.</p>
    </div>
  ),
  politicas: (
    <ol className="list-decimal space-y-3 pl-5">
      <li>Valores institucionais da ORCOMA estão no site SITE ORCOMA</li>
      <li>SALVAR A PASTA DE POLÍTICAS APROVADAS NO SEU NAVEGADOR: Clique aqui</li>
      <li>
        Formulários Orcoma – Recomendo salvar no navegador:
        <ul className="mt-2 list-disc space-y-2 pl-5">
          {FORMULARIOS.map((f) => (
            <li key={f.url}>
              {f.nome} –{" "}
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-brand underline"
              >
                {f.url}
              </a>
            </li>
          ))}
        </ul>
      </li>
    </ol>
  ),
  gestta: (
    <p>
      Todo colaborador precisa ter conhecimento da ferramenta e da sua política POLITICA ORCOMA 008
      - USO DO GESTTA ✅
    </p>
  ),
};
