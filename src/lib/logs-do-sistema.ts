import { supabase } from "@/integrations/supabase/client";

// Logs do Sistema: a lista vem da função listar_logs_sistema, que só o Desenvolvedor do Sistema consegue chamar.
type Consulta = {
  rpc: (
    funcao: string,
    argumentos: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: unknown }>;
};
const db = supabase as unknown as Consulta;

export type EventoLog = {
  // Data e hora da ação, em ISO (vem do banco com fuso).
  dataEvento: string;
  // Nome do colaborador (ou o e-mail, se não achar o cadastro).
  quem: string;
  // Frase curta: "Importou 75 planilhas de banco de horas", "Entrou no sistema".
  descricao: string;
  // "Banco de dados" (adição, alteração, exclusão) ou "Conta" (login, senha, cadastro).
  origem: string;
};

export async function carregarLogsDoSistema(limite: number): Promise<EventoLog[]> {
  const { data, error } = await db.rpc("listar_logs_sistema", { p_limite: limite });
  if (error) throw error;
  return (
    (data ?? []) as {
      data_evento: string;
      quem: string;
      descricao: string;
      origem: string;
    }[]
  ).map((l) => ({
    dataEvento: l.data_evento,
    quem: l.quem,
    descricao: l.descricao,
    origem: l.origem,
  }));
}

// Registra no banco que a pessoa entrou ou saiu. Se falhar, o login/logout segue normalmente.
export async function registrarAtividadeConta(acao: "Entrou no sistema" | "Saiu do sistema") {
  try {
    await db.rpc("registrar_atividade_conta", { p_acao: acao });
  } catch {
    // O registro de atividade não pode impedir a pessoa de entrar ou sair.
  }
}
