import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Cliente do Supabase para o servidor, com a chave pública (a mesma do login).
// Não usa chave de serviço: o que o candidato pode fazer está nas regras do banco (funções e políticas de inscrição).
export function getClientePublico(): SupabaseClient<any> {
  const url = process.env["SUPABASE_URL"];
  const chave = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !chave) {
    throw new Error("Configuração do servidor incompleta: SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY ausente.");
  }

  // Chaves no formato novo (sb_...) não são tokens JWT: o cabeçalho Authorization não pode levar a chave.
  const formatoNovo = chave.startsWith("sb_publishable_") || chave.startsWith("sb_secret_");
  const fetchComChave: typeof fetch = (entrada, init) => {
    const cabecalhos = new Headers(init?.headers);
    if (formatoNovo && cabecalhos.get("Authorization") === `Bearer ${chave}`) cabecalhos.delete("Authorization");
    cabecalhos.set("apikey", chave);
    return fetch(entrada, { ...init, headers: cabecalhos });
  };

  return createClient(url, chave, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchComChave },
  });
}
