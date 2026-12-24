import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

// As tabelas do PDI ainda não constam na tipagem gerada do banco.
const db = supabase as unknown as SupabaseClient<any>;

export type ObjetivoPdi = {
  id: string;
  descricao: string;
  prazo: string | null;
  concluido: boolean;
};
export type PlanoPdi = {
  id: string;
  titulo: string;
  tipo: string | null;
  categoria: string | null;
  dataInicio: string | null;
  prazo: string | null;
  finalizado: boolean;
  objetivos: ObjetivoPdi[];
};

export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Situação do plano: finalizado, expirado (prazo vencido sem finalizar) ou ativo.
export function situacaoPlano(plano: PlanoPdi): "Ativos" | "Finalizados" | "Expirados" {
  if (plano.finalizado) return "Finalizados";
  if (plano.prazo && plano.prazo < hojeISO()) return "Expirados";
  return "Ativos";
}

export async function listarPlanosPdi(email: string): Promise<PlanoPdi[]> {
  const { data, error } = await db
    .from("planos_desenvolvimento")
    .select(
      "id, titulo, tipo, categoria, data_inicio, prazo, finalizado_em, pdi_objetivos(id, descricao, prazo, concluido, criado_em)",
    )
    .ilike("colaborador_email", email)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Record<string, any>[]).map((p) => ({
    id: p["id"],
    titulo: p["titulo"],
    tipo: p["tipo"] ?? null,
    categoria: p["categoria"] ?? null,
    dataInicio: p["data_inicio"] ?? null,
    prazo: p["prazo"] ?? null,
    finalizado: Boolean(p["finalizado_em"]),
    objetivos: ((p["pdi_objetivos"] ?? []) as Record<string, any>[])
      .sort((a, b) => String(a["criado_em"]).localeCompare(String(b["criado_em"])))
      .map((o) => ({
        id: o["id"],
        descricao: o["descricao"],
        prazo: o["prazo"] ?? null,
        concluido: Boolean(o["concluido"]),
      })),
  }));
}

export async function criarPlanoPdi(params: {
  email: string;
  titulo: string;
  prazo: string | null;
  objetivos: { descricao: string; prazo: string | null }[];
}) {
  const { data, error } = await db
    .from("planos_desenvolvimento")
    .insert({ colaborador_email: params.email, titulo: params.titulo, prazo: params.prazo })
    .select("id")
    .single();
  if (error) throw error;
  if (params.objetivos.length > 0) {
    const { error: erroObjetivos } = await db.from("pdi_objetivos").insert(
      params.objetivos.map((o) => ({
        plano_id: data.id,
        descricao: o.descricao,
        prazo: o.prazo,
      })),
    );
    if (erroObjetivos) throw erroObjetivos;
  }
}

// Marca ou desmarca um objetivo. Ao concluir o último, o plano é finalizado; ao reabrir, volta a ficar ativo.
export async function alternarObjetivoPdi(plano: PlanoPdi, objetivo: ObjetivoPdi) {
  const concluido = !objetivo.concluido;
  const { error } = await db
    .from("pdi_objetivos")
    .update({ concluido, concluido_em: concluido ? new Date().toISOString() : null })
    .eq("id", objetivo.id);
  if (error) throw error;
  const todos = plano.objetivos.every((o) => (o.id === objetivo.id ? concluido : o.concluido));
  const { error: erroPlano } = await db
    .from("planos_desenvolvimento")
    .update({
      finalizado_em: todos && plano.objetivos.length > 0 ? new Date().toISOString() : null,
    })
    .eq("id", plano.id);
  if (erroPlano) throw erroPlano;
}

export async function excluirPlanoPdi(id: string) {
  const { error } = await db.from("planos_desenvolvimento").delete().eq("id", id);
  if (error) throw error;
}

export function formatarDataISO(iso: string) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

export type SituacaoPdiEquipe = {
  colaboradorEmail: string;
  departamento: string;
  categoria: string;
  situacao: "concluido" | "pendencia" | "em_desenvolvimento";
  quantidade: number;
};

// Contagem dos PDIs da equipe do gestor logado, por situação (sem o conteúdo dos planos).
export async function listarSituacaoPdiEquipe(): Promise<SituacaoPdiEquipe[]> {
  const { data, error } = await db.rpc("pdi_situacao_equipe");
  if (error) throw error;
  return ((data ?? []) as Record<string, any>[]).map((r) => ({
    colaboradorEmail: r["colaborador_email"],
    departamento: r["departamento"] ?? "",
    categoria: r["categoria"],
    situacao: r["situacao"],
    quantidade: Number(r["quantidade"]),
  }));
}

export type ObjetivoNovoPdi = {
  descricao: string;
  prazo: string | null;
  bloco: string | null;
  blocoDescricao: string | null;
  tipo: string | null;
  detalhe: string | null;
};

export const TIPOS_TAREFA = ["Atingido/Não atingido"] as const;

export const TEMPOS_PDI = ["Dias", "Semanas", "Meses"] as const;
export type TempoUnidade = (typeof TEMPOS_PDI)[number];

export const CATEGORIAS_PDI = ["Individuais", "Trilhas", "Onboardings"] as const;
export type CategoriaPdi = (typeof CATEGORIAS_PDI)[number];

export const TIPOS_PDI = ["Gestão", "Liderança", "Comunicação", "Habilidades Técnicas"] as const;
export type TipoPdi = (typeof TIPOS_PDI)[number];

// O gestor cria o PDI de um liderado direto. O banco confere se a pessoa é da equipe dele.
export async function criarPdiParaLiderado(params: {
  email: string;
  tipo: TipoPdi;
  categoria: CategoriaPdi;
  titulo: string;
  prazo: string | null;
  dataInicio: string | null;
  tempoQuantidade: number | null;
  tempoUnidade: TempoUnidade | null;
  objetivos: ObjetivoNovoPdi[];
}) {
  const { error } = await db.rpc("criar_pdi_para_liderado", {
    p_colaborador_email: params.email,
    p_tipo: params.tipo,
    p_categoria: params.categoria,
    p_titulo: params.titulo,
    p_prazo: params.prazo,
    p_data_inicio: params.dataInicio,
    p_tempo_quantidade: params.tempoQuantidade,
    p_tempo_unidade: params.tempoUnidade,
    p_objetivos: params.objetivos,
  });
  if (error) throw error;
}

export type TarefaLiderado = {
  id: string;
  descricao: string;
  tipo: string | null;
  detalhe: string | null;
  concluido: boolean;
};
export type BlocoLiderado = { titulo: string; descricao: string; tarefas: TarefaLiderado[] };
export type PlanoLiderado = {
  id: string;
  titulo: string;
  tipo: string | null;
  categoria: string | null;
  prazo: string | null;
  dataInicio: string | null;
  tempoQuantidade: number | null;
  tempoUnidade: string | null;
  finalizado: boolean;
  blocos: BlocoLiderado[];
};

// PDIs de um liderado direto, com os blocos agrupados e as tarefas em ordem.
export async function listarPdiLiderado(email: string): Promise<PlanoLiderado[]> {
  const { data, error } = await db.rpc("pdi_planos_liderado", { p_colaborador_email: email });
  if (error) throw error;
  return ((data ?? []) as Record<string, any>[]).map((p) => {
    const blocos: BlocoLiderado[] = [];
    for (const o of (p["objetivos"] ?? []) as Record<string, any>[]) {
      const titulo = o["bloco"] ?? "";
      let bloco = blocos.find((b) => b.titulo === titulo);
      if (!bloco) {
        bloco = { titulo, descricao: o["bloco_descricao"] ?? "", tarefas: [] };
        blocos.push(bloco);
      }
      bloco.tarefas.push({
        id: o["id"],
        descricao: o["descricao"] ?? "",
        tipo: o["tipo_tarefa"] ?? null,
        detalhe: o["detalhe"] ?? null,
        concluido: Boolean(o["concluido"]),
      });
    }
    return {
      id: p["id"],
      titulo: p["titulo"],
      tipo: p["tipo"] ?? null,
      categoria: p["categoria"] ?? null,
      prazo: p["prazo"] ?? null,
      dataInicio: p["data_inicio"] ?? null,
      tempoQuantidade: p["tempo_quantidade"] ?? null,
      tempoUnidade: p["tempo_unidade"] ?? null,
      finalizado: Boolean(p["finalizado"]),
      blocos,
    };
  });
}

// Gestor exclui o PDI de um liderado e informa o motivo. O colaborador passa a ver o motivo em Exclusões.
export async function excluirPdiLiderado(planoId: string, motivo: string) {
  const { error } = await db.rpc("excluir_pdi_liderado", { p_plano_id: planoId, p_motivo: motivo });
  if (error) throw error;
}

export type ExclusaoPdi = {
  id: string;
  planoTitulo: string;
  planoCategoria: string | null;
  motivo: string;
  gestorEmail: string;
  excluidoEm: string;
};

// PDIs excluídos de um colaborador, com o motivo informado pelo gestor (mais recentes primeiro).
export async function listarExclusoesPdi(email: string): Promise<ExclusaoPdi[]> {
  const { data, error } = await db
    .from("pdi_exclusoes")
    .select("id, plano_titulo, plano_categoria, motivo, gestor_email, excluido_em")
    .ilike("colaborador_email", email)
    .order("excluido_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Record<string, string | null>[]).map((e) => ({
    id: e["id"] ?? "",
    planoTitulo: e["plano_titulo"] ?? "",
    planoCategoria: e["plano_categoria"] ?? null,
    motivo: e["motivo"] ?? "",
    gestorEmail: e["gestor_email"] ?? "",
    excluidoEm: e["excluido_em"] ?? "",
  }));
}
