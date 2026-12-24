import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getAdmin } from "@/lib/emails.server";

const BUCKET_CURRICULOS = "curriculos-candidatos";
const BUCKET_FOTOS = "fotos-candidatos";

// Exclui um processo seletivo (a vaga): as inscrições saem junto (cascade), e os arquivos de foto e currículo são removidos.
// Só RH (administradores), conta master e Desenvolvedor do Sistema.
export const excluirProcessoSeletivo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ vagaId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const admin = (await getAdmin()) as unknown as SupabaseClient<any>;
    const email = ((context.claims as { email?: string }).email ?? "").trim().toLowerCase();

    const { data: quem, error: erroQuem } = await admin
      .from("colaboradores_importados")
      .select("acesso_master, nivel_acesso")
      .eq("email", email)
      .maybeSingle();
    if (erroQuem) throw new Error(erroQuem.message);
    const perfil = quem as { acesso_master?: boolean; nivel_acesso?: string } | null;
    const podeExcluir =
      Boolean(perfil?.acesso_master) ||
      ["administrador", "desenvolvedor"].includes(perfil?.nivel_acesso ?? "");
    if (!podeExcluir) {
      throw new Error(
        "Só o RH (administradores) e o Desenvolvedor do Sistema podem excluir processos seletivos.",
      );
    }

    const { data: inscricoes, error: erroInscricoes } = await admin
      .from("candidaturas")
      .select("foto_caminho, curriculo_caminho")
      .eq("vaga_id", data.vagaId);
    if (erroInscricoes) throw new Error(erroInscricoes.message);

    const { error } = await admin.from("vagas").delete().eq("id", data.vagaId);
    if (error) throw new Error(error.message);

    const linhas = (inscricoes ?? []) as {
      foto_caminho: string | null;
      curriculo_caminho: string | null;
    }[];
    const fotos = linhas.map((l) => l.foto_caminho).filter((c): c is string => Boolean(c));
    const curriculos = linhas
      .map((l) => l.curriculo_caminho)
      .filter((c): c is string => Boolean(c));
    if (fotos.length > 0) {
      const { error: erroFotos } = await admin.storage.from(BUCKET_FOTOS).remove(fotos);
      if (erroFotos)
        console.error(
          "[processos-seletivos] processo excluído, mas as fotos não foram removidas:",
          erroFotos,
        );
    }
    if (curriculos.length > 0) {
      const { error: erroCurriculos } = await admin.storage
        .from(BUCKET_CURRICULOS)
        .remove(curriculos);
      if (erroCurriculos)
        console.error(
          "[processos-seletivos] processo excluído, mas os currículos não foram removidos:",
          erroCurriculos,
        );
    }
    return { ok: true as const };
  });
