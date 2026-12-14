import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

// A tipagem gerada do banco ainda não inclui planos_carreira.
const db = supabase as unknown as SupabaseClient<any>;

// Cada lista vai de cima para baixo.
// especialista: galho da esquerda; generalista: galho da direita;
// base: coluna compartilhada abaixo da linha de poder de decisão.
export type PlanoCarreira = {
  especialista: string[];
  generalista: string[];
  base: string[];
};

export const PLANO_CARREIRA_PADRAO: PlanoCarreira = {
  especialista: ["Conselheiro", "Mestre / Doutor", "Especialista", "Consultor"],
  generalista: ["Presidente", "Diretor", "Gerente", "Coordenador / Supervisor"],
  base: ["Analista", "Auxiliar", "Estagiário", "Assistente", "Operador", "Trainee", "Aprendiz"],
};

function listaDeTextos(valor: unknown): string[] | null {
  if (!Array.isArray(valor)) return null;
  return valor.map((item) => String(item ?? ""));
}

// Aceita o que estiver salvo; se o formato for antigo ou inválido, usa o padrão.
function normalizar(bruto: unknown): PlanoCarreira | null {
  if (!bruto || typeof bruto !== "object") return null;
  const dados = bruto as Record<string, unknown>;
  const especialista = listaDeTextos(dados["especialista"]);
  const generalista = listaDeTextos(dados["generalista"]);
  const base = listaDeTextos(dados["base"]);
  if (!especialista || !generalista || !base) return null;
  return { especialista, generalista, base };
}

export async function buscarPlanoCarreira(): Promise<PlanoCarreira> {
  const { data, error } = await db.from("planos_carreira").select("linhas").eq("id", "y").maybeSingle();
  if (error) throw error;
  return normalizar((data as { linhas?: unknown } | null)?.linhas) ?? PLANO_CARREIRA_PADRAO;
}

export async function salvarPlanoCarreira(plano: PlanoCarreira) {
  const { error } = await db
    .from("planos_carreira")
    .upsert({ id: "y", linhas: plano, atualizado_em: new Date().toISOString() });
  if (error) throw error;
}
