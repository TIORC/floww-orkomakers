import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { dataDeTexto } from "@/lib/ferias-ciclos";

// A tipagem gerada do banco ainda não inclui colaborador_historico_cargos.
const db = supabase as unknown as SupabaseClient<any>;

export type EtapaCarreira = {
  id: string;
  cargo: string; // cargo visível, quando preenchido; senão o cargo interno
  departamento: string;
  inicio: Date;
  origem: "inicial" | "alteracao";
  gestor: boolean; // era gestor neste período: o cartão fica branco com detalhes amarelos
  foto: string | null; // foto da pessoa no início deste período
};

// Histórico de cargos da pessoa, do mais antigo para o atual. A RLS garante que só ela (ou o RH) lê.
export async function listarMinhaCarreira(email: string): Promise<EtapaCarreira[]> {
  const { data, error } = await db
    .from("colaborador_historico_cargos")
    .select("id, cargo, cargo_visivel, departamento, nivel_acesso, foto_url, inicio, origem, registrado_em")
    .ilike("colaborador_email", email)
    .order("inicio", { ascending: true })
    .order("registrado_em", { ascending: true });
  if (error) throw error;

  return ((data ?? []) as Record<string, string>[])
    .map((linha) => {
      const inicio = dataDeTexto(linha["inicio"] ?? "");
      if (!inicio) return null;
      return {
        id: linha["id"] ?? "",
        cargo: linha["cargo"] || linha["cargo_visivel"] || "",
        departamento: linha["departamento"] ?? "",
        inicio,
        origem: linha["origem"] === "inicial" ? "inicial" : "alteracao",
        gestor: (linha["nivel_acesso"] ?? "") === "gestor",
        foto: linha["foto_url"] || null,
      } satisfies EtapaCarreira;
    })
    .filter((etapa): etapa is EtapaCarreira => etapa !== null);
}
