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
      "id, titulo, prazo, finalizado_em, pdi_objetivos(id, descricao, prazo, concluido, criado_em)",
    )
    .ilike("colaborador_email", email)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Record<string, any>[]).map((p) => ({
    id: p["id"],
    titulo: p["titulo"],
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
    const { error: erroObjetivos } = await db
      .from("pdi_objetivos")
      .insert(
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
