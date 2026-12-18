import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

// As funções de Orcoins ainda não constam na tipagem gerada do banco.
type Rpc = (nome: string) => PromiseLike<{ data: unknown; error: Error | null }>;
const rpc = (nome: string) => (supabase as unknown as { rpc: Rpc }).rpc(nome);

// Pontos que o servidor concede em cada ação (a tabela de pontuação está em /gamificacao).
export const ORCOINS_ENVIAR_FEEDBACK = 300;

// Concede os Orcoins do acesso diário ao entrar. O banco só concede com o sistema ligado
// (orcoins_config.ativo) e uma vez por dia. Falhar aqui nunca impede a pessoa de entrar.
export async function registrarAcessoDiarioOrcoins() {
  try {
    await rpc("orcoins_registrar_acesso_diario");
  } catch {
    // Orcoins não podem atrapalhar o login.
  }
}

// Saldo da pessoa logada. Fica em 0 enquanto o sistema de Orcoins estiver desligado.
export function useSaldoOrcoins(email: string) {
  return useQuery({
    queryKey: ["orcoins-saldo", email],
    queryFn: async () => {
      const { data, error } = await rpc("orcoins_meu_saldo");
      if (error) throw error;
      return Number(data ?? 0);
    },
    enabled: Boolean(email),
  });
}
