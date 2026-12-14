import type { SupabaseClient } from "@supabase/supabase-js";

import type { PerfilDisc } from "@/components/processos-seletivos/perfis-disc";
import { supabase } from "@/integrations/supabase/client";
import { perfisDoCodigo } from "@/lib/disc/perfis-do-resultado";
import { estaDesativado, estaDesligado } from "@/lib/desligamento";

// A tipagem gerada do banco ainda não inclui colaboradores_importados nem as funções de DISC.
const db = supabase as unknown as SupabaseClient<any>;

export type ColaboradorDisc = {
  id: string;
  nome: string;
  setor: string;
  cargo: string;
  email: string;
  foto: string;
  perfil: PerfilDisc | null;
  perfilSecundario: PerfilDisc | null;
};

const TAMANHO_PAGINA = 1000;

// Perfil secundário de cada pessoa, calculado a partir do código do teste (só para quem tem acesso de RH).
async function secundariosPorEmail(): Promise<Map<string, PerfilDisc>> {
  const { data, error } = await db.rpc("codigos_disc_equipe");
  if (error) throw error;
  const mapa = new Map<string, PerfilDisc>();
  for (const linha of (data ?? []) as { email: string; codigo: string }[]) {
    const secundario = perfisDoCodigo(linha.codigo)?.secundario;
    if (secundario) mapa.set(linha.email, secundario);
  }
  return mapa;
}

// Colaboradores ativos com o perfil DISC de cada um.
export async function listarColaboradoresDisc(): Promise<ColaboradorDisc[]> {
  const secundarios = await secundariosPorEmail();
  const linhas: ColaboradorDisc[] = [];
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await db
      .from("colaboradores_importados")
      .select("id, nome, nome_completo, email, departamento, cargo, cargo_visivel, situacao, desligamento, ultimo_dia_trabalhado, perfil_disc, foto_url")
      .order("id", { ascending: true })
      .range(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) throw error;
    for (const l of data ?? []) {
      // Mesma regra das listas de ativos: desligados e desativados ficam de fora.
      if (estaDesligado(l) || estaDesativado(l)) continue;
      linhas.push({
        id: l.id,
        nome: l.nome_completo || l.nome || "",
        setor: l.departamento || "Sem setor",
        cargo: l.cargo_visivel || l.cargo || "",
        email: l.email ?? "",
        foto: l.foto_url ?? "",
        perfil: (l.perfil_disc as PerfilDisc | null) ?? null,
        perfilSecundario: secundarios.get(String(l.email ?? "").toLowerCase()) ?? null,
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
