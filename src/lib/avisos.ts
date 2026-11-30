import type { SupabaseClient } from "@supabase/supabase-js";

import { ROTULO_TIPO, type SolicitacaoAviso, type StatusSolicitacao, type TipoSolicitacao } from "@/components/painel/minhas-solicitacoes";
import { supabase } from "@/integrations/supabase/client";
import { registrarNotificacao } from "@/lib/notificacoes";

// A tipagem gerada do banco ainda não inclui a tabela avisos.
const db = supabase as unknown as SupabaseClient<any>;

// Aceita AAAA-MM-DD (campo date) e devolve DD/MM/AAAA.
function dataBr(iso: string | undefined) {
  if (!iso) return "";
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : iso;
}

const ROTULO_AUSENCIA: Record<string, string> = {
  "dia-inteiro": "Dia inteiro",
  manha: "Manhã",
  tarde: "Tarde",
  personalizado: "Horário personalizado",
};

// Envia um aviso novo. O RLS no banco garante que quem envia é o próprio solicitante.
export async function criarAviso(dados: {
  tipo: TipoSolicitacao;
  solicitanteEmail: string;
  solicitanteNome: string;
  setor: string;
  gestorEmail: string | null;
  payload: Record<string, string>;
}) {
  const { error } = await db.from("avisos").insert({
    tipo: dados.tipo,
    solicitante_email: dados.solicitanteEmail,
    solicitante_nome: dados.solicitanteNome,
    setor: dados.setor,
    gestor_email: dados.gestorEmail,
    payload: dados.payload,
  });
  if (error) throw error;
}

// Converte uma linha do banco no formato que as telas mostram.
function mapearAviso(linha: Record<string, unknown>): SolicitacaoAviso {
  const payload = (linha["payload"] ?? {}) as Record<string, string>;
  const tipo = linha["tipo"] as TipoSolicitacao;
  const gestorEmail = (linha["gestor_email"] as string | null) ?? "";
  const status = linha["status"] as StatusSolicitacao;

  const periodo = payload["data"]
    ? dataBr(payload["data"])
    : [payload["dataInicial"], payload["dataFinal"]]
        .map(dataBr)
        .filter(Boolean)
        .join(" a ") || "";

  const quantidade =
    tipo === "ausencia"
      ? (ROTULO_AUSENCIA[payload["tipoAusencia"] ?? ""] ?? "")
      : (payload["horasPrevistas"] || payload["horas"] || "");

  return {
    id: linha["id"] as string,
    nome: (linha["solicitante_nome"] as string) || (linha["solicitante_email"] as string),
    email: linha["solicitante_email"] as string,
    setor: (linha["setor"] as string) || "",
    tipo,
    status,
    motivoRecusa: (linha["motivo_recusa"] as string) || undefined,
    decididoPor: (linha["decidido_por_nome"] as string) || undefined,
    criadoEm: linha["criado_em"] ? dataBr(String(linha["criado_em"])) : "",
    periodo,
    quantidade,
    descricao: payload["descricao"] || payload["observacoes"] || "",
    motivo: payload["motivo"] || "",
    emailLider: gestorEmail || "RH e administradores",
  };
}

// Avisos enviados pela própria pessoa, do mais recente para o mais antigo.
// Tira os que o próprio líder desconsiderou (o aviso continua existindo para o fluxo de aprovação).
export async function listarMeusAvisos(email: string): Promise<SolicitacaoAviso[]> {
  const [avisos, desconsiderados] = await Promise.all([
    db.from("avisos").select("*").eq("solicitante_email", email).order("criado_em", { ascending: false }),
    db.from("avisos_desconsiderados").select("aviso_id").eq("colaborador_email", email.toLowerCase()),
  ]);
  if (avisos.error) throw avisos.error;
  if (desconsiderados.error) throw desconsiderados.error;
  const ocultos = new Set((desconsiderados.data ?? []).map((linha: { aviso_id: string }) => linha.aviso_id));
  return (avisos.data ?? []).filter((linha: { id: string }) => !ocultos.has(linha.id)).map(mapearAviso);
}

// Avisos pendentes que chegam a quem está logado (o RLS limita a sua equipe, ou o RH quando não há gestor).
export async function listarAvisosParaAprovar(): Promise<SolicitacaoAviso[]> {
  const { data, error } = await db
    .from("avisos")
    .select("*")
    .eq("status", "pendente")
    .order("criado_em", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapearAviso);
}

// Exclui uma solicitação própria. Só administradores e o Desenvolvedor do Sistema (o RLS garante isso no banco).
export async function excluirAviso(id: string) {
  const { error } = await db.from("avisos").delete().eq("id", id);
  if (error) throw error;
}

// Desconsidera uma solicitação própria: some da lista do líder, sem apagar o aviso. Só gestores (o RLS garante).
export async function desconsiderarAviso(id: string, email: string) {
  const { error } = await db
    .from("avisos_desconsiderados")
    .insert({ aviso_id: id, colaborador_email: email.toLowerCase() });
  // 23505 = já desconsiderado antes; o resultado final é o mesmo.
  if (error && error.code !== "23505") throw error;
}

// Aprova ou recusa um aviso pendente. Recusar exige o motivo.
export async function decidirAviso(
  id: string,
  decisao: "aprovado" | "recusado",
  motivoRecusa: string,
  decididoPor: { email: string; nome: string },
) {
  const { data, error } = await db
    .from("avisos")
    .update({
      status: decisao,
      motivo_recusa: decisao === "recusado" ? motivoRecusa.trim() : "",
      decidido_por_email: decididoPor.email,
      decidido_por_nome: decididoPor.nome,
      decidido_em: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "pendente")
    .select("solicitante_email, tipo");
  if (error) throw error;

  // Avisa o solicitante no sino. Se a notificação falhar, a decisão já foi gravada e não é desfeita.
  const aviso = (data ?? [])[0] as { solicitante_email: string; tipo: TipoSolicitacao } | undefined;
  if (!aviso) return;
  try {
    await registrarNotificacao({
      destinatarioEmail: aviso.solicitante_email,
      tipo: decisao === "aprovado" ? "aviso_permitido" : "aviso_negado",
      texto:
        decisao === "aprovado"
          ? `permitiu sua solicitação de ${ROTULO_TIPO[aviso.tipo]}`
          : `negou sua solicitação de ${ROTULO_TIPO[aviso.tipo]}`,
      atorNome: decididoPor.nome,
    });
  } catch {
    // Sem notificação, o colaborador ainda vê o resultado em "Minhas Solicitações".
  }
}
