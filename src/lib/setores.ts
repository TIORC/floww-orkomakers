import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

// A tipagem gerada do banco ainda não inclui a tabela setores.
const db = supabase as unknown as SupabaseClient<any>;

export type Setor = {
  id: string;
  nome: string;
  sigla: string;
};

export async function listarSetoresCompletos(): Promise<Setor[]> {
  const { data, error } = await db
    .from("setores")
    .select("id, nome, sigla")
    .order("nome", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((item: Record<string, string>) => ({
    id: String(item["id"]),
    nome: String(item["nome"] ?? ""),
    sigla: String(item["sigla"] ?? ""),
  }));
}

// Colaboradores e cargos guardam o nome do setor como texto. Ao renomear um setor,
// esse nome é trocado também nessas tabelas, para ninguém ficar com o setor antigo.
export async function salvarSetor(id: string | null, dados: { nome: string; sigla: string }, nomeAnterior?: string) {
  const nome = dados.nome.trim();
  const registro = { nome, sigla: dados.sigla.trim().toUpperCase() };

  if (!id) {
    const { error } = await db.from("setores").insert(registro);
    if (error) throw error;
    return;
  }

  const { error } = await db.from("setores").update(registro).eq("id", id);
  if (error) throw error;

  if (nomeAnterior && nomeAnterior !== nome) {
    const { error: erroColaboradores } = await db
      .from("colaboradores_importados")
      .update({ departamento: nome })
      .eq("departamento", nomeAnterior);
    if (erroColaboradores) throw erroColaboradores;

    const { error: erroCargos } = await db.from("cargos").update({ setor: nome }).eq("setor", nomeAnterior);
    if (erroCargos) throw erroCargos;
  }
}

export async function excluirSetor(id: string) {
  const { error } = await db.from("setores").delete().eq("id", id);
  if (error) throw error;
}

// Gestores de setor: quem está vinculado ao setor como gestor vê e gere a equipe daquele setor (além dos liderados diretos).
export type GestorDeSetor = {
  setorNome: string;
  gestorEmail: string;
};

export async function listarGestoresDeSetores(): Promise<GestorDeSetor[]> {
  const { data, error } = await db.from("setor_gestores").select("setor_nome, gestor_email").order("setor_nome", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as Record<string, string>[]).map((item) => ({
    setorNome: item["setor_nome"] ?? "",
    gestorEmail: item["gestor_email"] ?? "",
  }));
}

// Nomes dos setores que esta pessoa gerencia. Colaboradores guardam o setor pelo nome exato.
export async function listarSetoresGerenciados(email: string): Promise<string[]> {
  if (!email) return [];
  const { data, error } = await db
    .from("setor_gestores")
    .select("setor_nome")
    .eq("gestor_email", email.trim().toLowerCase());
  if (error) throw error;
  return ((data ?? []) as Record<string, string>[]).map((item) => item["setor_nome"] ?? "").filter(Boolean);
}

export async function adicionarGestorDeSetor(setorNome: string, gestorEmail: string) {
  const { error } = await db
    .from("setor_gestores")
    .insert({ setor_nome: setorNome, gestor_email: gestorEmail.trim().toLowerCase() });
  if (error) throw error;
}

export async function removerGestorDeSetor(setorNome: string, gestorEmail: string) {
  const { error } = await db
    .from("setor_gestores")
    .delete()
    .eq("setor_nome", setorNome)
    .eq("gestor_email", gestorEmail);
  if (error) throw error;
}
