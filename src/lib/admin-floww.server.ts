import { createClient } from "@supabase/supabase-js";

// Cliente de administração do banco (service role), só para o servidor.
// Usa o secret FLOWW_SERVICE_KEY: o Lovable reserva o prefixo SUPABASE_ para as variáveis que ele gerencia.
export function getAdminFloww() {
  const url = process.env["SUPABASE_URL"];
  const chave = process.env["FLOWW_SERVICE_KEY"];
  if (!url || !chave) {
    throw new Error("Configuração do servidor incompleta: o secret FLOWW_SERVICE_KEY não está configurado.");
  }

  // Chaves no formato novo (sb_secret_...) não são tokens JWT: o cabeçalho Authorization não pode levar a chave.
  const fetchSemAutorizacao: typeof fetch = (entrada, init) => {
    const cabecalhos = new Headers(init?.headers);
    if (cabecalhos.get("Authorization") === `Bearer ${chave}`) cabecalhos.delete("Authorization");
    cabecalhos.set("apikey", chave);
    return fetch(entrada, { ...init, headers: cabecalhos });
  };

  return createClient(url, chave, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchSemAutorizacao },
  });
}
