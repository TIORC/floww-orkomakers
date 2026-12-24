import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";

import { useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { supabase } from "@/integrations/supabase/client";
import {
  listarAulasConcluidas,
  listarCursos,
  listarMeusCertificados,
  type CursoAcademy,
} from "@/lib/academy";
import {
  CURSO_ONBOARDING,
  cursoOnboardingConcluido,
  ehNovoNaEmpresa,
  pendenciaOnboarding,
} from "@/lib/onboarding-novo-inicio";

// A tipagem gerada do banco ainda não inclui colaboradores_importados.
const db = supabase as unknown as SupabaseClient;

export type ProgressoOnboarding = { total: number; n: number; percentual: number };
export type PendenciaOnboarding = {
  curso: CursoAcademy;
  progresso: ProgressoOnboarding;
  concluido: boolean;
};

async function buscarDataAdmissao(email: string): Promise<string | null> {
  const { data, error } = await db
    .from("colaboradores_importados")
    .select("data_admissao")
    .ilike("email", email)
    .maybeSingle();
  if (error) throw error;
  return (data?.["data_admissao"] as string | null | undefined) ?? null;
}

// Devolve a pendência de onboarding da pessoa logada, ou null quando não há nada a mostrar.
export function useOnboardingNovoInicio(): {
  carregando: boolean;
  pendencia: PendenciaOnboarding | null;
} {
  const { data: usuario } = useUsuarioLogado();
  const email = usuario?.email ?? "";

  // Mesmas chaves de cache da vitrine de cursos: não repete consultas já feitas.
  const cursos = useQuery({
    queryKey: ["academy-cursos"],
    queryFn: listarCursos,
    enabled: Boolean(email),
  });
  const concluidas = useQuery({
    queryKey: ["academy-progresso", email],
    queryFn: () => listarAulasConcluidas(email),
    enabled: Boolean(email),
  });
  const certificados = useQuery({
    queryKey: ["academy-certificados", email],
    queryFn: () => listarMeusCertificados(email),
    enabled: Boolean(email),
  });
  const admissao = useQuery({
    queryKey: ["onboarding-data-admissao", email],
    queryFn: () => buscarDataAdmissao(email),
    enabled: Boolean(email),
  });

  const carregando =
    !email ||
    cursos.isPending ||
    concluidas.isPending ||
    certificados.isPending ||
    admissao.isPending;

  // Só cursos publicados: não cobra de ninguém um curso que a pessoa não consegue assistir.
  const curso: CursoAcademy | null =
    (cursos.data ?? []).find((c) => c.publicado && CURSO_ONBOARDING.test(c.titulo)) ?? null;

  if (carregando || !curso) return { carregando, pendencia: null };

  const feitas = concluidas.data ?? new Set<string>();
  const total = curso.aulas.length;
  const n = curso.aulas.filter((a) => feitas.has(a.id)).length;
  const progresso: ProgressoOnboarding = {
    total,
    n,
    percentual: total ? Math.round((n / total) * 100) : 0,
  };
  const temCertificado = (certificados.data ?? []).some((c) => c.cursoId === curso.id);
  const concluido = cursoOnboardingConcluido(
    curso.aulas.map((a) => a.id),
    feitas,
    temCertificado,
  );
  const novo = ehNovoNaEmpresa(admissao.data, new Date());

  if (!pendenciaOnboarding({ novo, concluido })) return { carregando: false, pendencia: null };
  return { carregando: false, pendencia: { curso, progresso, concluido } };
}
