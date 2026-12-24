// Regra do ONBOARDING - Novo Início, mostrado na sessão de Pendências do painel.
// Aparece enquanto a pessoa for nova (menos de 3 meses de empresa) ou ainda não tiver concluído o curso
// obrigatório de integração (Política da Qualidade).

// Título do curso obrigatório de integração. Mesmo critério usado na vitrine de cursos.
export const CURSO_ONBOARDING = /pol[ií]tica da qualidade/i;

export const MESES_PERIODO_NOVO = 3;

// Data de admissão como vem gravada no cadastro: dd/mm/aaaa, aaaa-mm-dd ou número de série do Excel.
export function lerDataAdmissao(texto: string | null | undefined): Date | null {
  if (!texto) return null;
  const valor = texto.trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s.*)?$/.exec(valor);
  if (br) {
    const ano = Number(br[3]) < 100 ? 2000 + Number(br[3]) : Number(br[3]);
    return new Date(ano, Number(br[2]) - 1, Number(br[1]));
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(valor);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  if (/^\d{4,6}(\.\d+)?$/.test(valor)) {
    const serial = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(valor)) * 86400000);
    return new Date(serial.getUTCFullYear(), serial.getUTCMonth(), serial.getUTCDate());
  }
  return null;
}

// Novo = admitido há menos de 3 meses. Sem data legível, não conta como novo.
export function ehNovoNaEmpresa(dataAdmissao: string | null | undefined, hoje: Date): boolean {
  const admissao = lerDataAdmissao(dataAdmissao);
  if (!admissao) return false;
  const limite = new Date(hoje.getFullYear(), hoje.getMonth() - MESES_PERIODO_NOVO, hoje.getDate());
  return admissao > limite;
}

// Curso concluído: todas as aulas assistidas, ou certificado já emitido (mesmo critério do selo "Concluído").
export function cursoOnboardingConcluido(
  aulaIds: string[],
  aulasConcluidas: Set<string>,
  temCertificado: boolean,
): boolean {
  if (temCertificado) return true;
  return aulaIds.length > 0 && aulaIds.every((id) => aulasConcluidas.has(id));
}

// A pendência aparece para quem é novo ou ainda não concluiu o curso.
export function pendenciaOnboarding({
  novo,
  concluido,
}: {
  novo: boolean;
  concluido: boolean;
}): boolean {
  return novo || !concluido;
}

// Checklist fixa de integração. O id é o que fica gravado em onboarding_tarefas.tarefa.
export const TAREFAS_ONBOARDING = [
  { id: "politicas", titulo: "Conhecer a Orcoma e suas políticas" },
  { id: "reclamacoes", titulo: "Como lidar com reclamações de clientes" },
  { id: "iso", titulo: "Curso: Entendendo a ISO 9001:2015" },
  { id: "gestta", titulo: "Gestta - Uso da ferramenta e sua política" },
] as const;

export type TarefaOnboardingId = (typeof TAREFAS_ONBOARDING)[number]["id"];

// Situações da tarefa, como aparecem no seletor "Progresso" do modal.
export const PROGRESSOS_TAREFA = [
  { valor: "nao_iniciado", rotulo: "Não iniciado" },
  { valor: "em_andamento", rotulo: "Em andamento" },
  { valor: "concluido", rotulo: "Concluído" },
] as const;

export type ProgressoTarefa = (typeof PROGRESSOS_TAREFA)[number]["valor"];
