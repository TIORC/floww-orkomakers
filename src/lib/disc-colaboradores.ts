import type { SupabaseClient } from "@supabase/supabase-js";

import type { PerfilDisc } from "@/components/processos-seletivos/perfis-disc";
import { supabase } from "@/integrations/supabase/client";

// A tipagem gerada do banco ainda não inclui colaboradores_importados.
const db = supabase as unknown as SupabaseClient<any>;

export type ColaboradorDisc = {
  id: string;
  nome: string;
  setor: string;
  cargo: string;
  perfil: PerfilDisc | null;
};

const TAMANHO_PAGINA = 1000;

// Colaboradores ativos com o perfil DISC de cada um.
export async function listarColaboradoresDisc(): Promise<ColaboradorDisc[]> {
  const linhas: ColaboradorDisc[] = [];
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await db
      .from("colaboradores_importados")
      .select("id, nome, nome_completo, departamento, cargo, cargo_visivel, situacao, perfil_disc")
      .order("id", { ascending: true })
      .range(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) throw error;
    for (const l of data ?? []) {
      if (String(l.situacao ?? "").toLowerCase().startsWith("desligad")) continue;
      linhas.push({
        id: l.id,
        nome: l.nome_completo || l.nome || "",
        setor: l.departamento || "Sem setor",
        cargo: l.cargo_visivel || l.cargo || "",
        perfil: (l.perfil_disc as PerfilDisc | null) ?? null,
      });
    }
    if ((data?.length ?? 0) < TAMANHO_PAGINA) break;
  }
  return linhas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function salvarPerfilDisc(id: string, perfil: PerfilDisc | null) {
  const { error } = await db.from("colaboradores_importados").update({ perfil_disc: perfil }).eq("id", id);
  if (error) throw error;
}
