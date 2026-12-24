import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import type { ProgressoTarefa } from "@/lib/onboarding-novo-inicio";

// A tabela onboarding_tarefas ainda não consta na tipagem gerada do banco.
const db = supabase as unknown as SupabaseClient;

export type TarefaOnboardingSalva = {
  progresso: ProgressoTarefa;
  aprendizados: string;
  concluidaEm: string | null;
};

// O que a pessoa já preencheu em cada tarefa, pelo id da tarefa.
export async function listarTarefasOnboarding(
  email: string,
): Promise<Record<string, TarefaOnboardingSalva>> {
  const { data, error } = await db
    .from("onboarding_tarefas")
    .select("tarefa, progresso, aprendizados, concluida_em")
    .ilike("colaborador_email", email);
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as Record<string, string | null>[]).map((l) => [
      l["tarefa"] as string,
      {
        progresso: (l["progresso"] ?? "nao_iniciado") as ProgressoTarefa,
        aprendizados: l["aprendizados"] ?? "",
        concluidaEm: l["concluida_em"] ?? null,
      },
    ]),
  );
}

// Grava progresso e aprendizados. A data de conclusão não muda se a tarefa já estava concluída.
export async function salvarTarefaOnboarding(
  email: string,
  tarefa: string,
  dados: { progresso: ProgressoTarefa; aprendizados: string; concluidaEmAnterior: string | null },
) {
  const concluidaEm =
    dados.progresso === "concluido"
      ? (dados.concluidaEmAnterior ?? new Date().toISOString())
      : null;
  const { error } = await db.from("onboarding_tarefas").upsert(
    {
      colaborador_email: email.toLowerCase(),
      tarefa,
      progresso: dados.progresso,
      aprendizados: dados.aprendizados,
      concluida_em: concluidaEm,
      atualizado_em: new Date().toISOString(),
    },
    { onConflict: "colaborador_email,tarefa" },
  );
  if (error) throw error;
}
