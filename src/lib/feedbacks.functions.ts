import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { COMPETENCIAS_FEEDBACK } from "@/lib/feedbacks";
import { getAdmin } from "./emails.server";

// Média (0 a 5) de cada competência em todos os feedbacks da companhia no período.
// Roda no servidor porque cada pessoa só enxerga os próprios feedbacks; devolve só as médias.
export const mediaCompanhiaFeedbacks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ inicio: z.string().datetime(), fimExclusivo: z.string().datetime() }).parse(d),
  )
  .handler(async ({ data }) => {
    const campos = COMPETENCIAS_FEEDBACK.map((c) => c.campo).join(", ");
    const admin = await getAdmin();
    const { data: linhas, error } = await admin
      .from("feedbacks")
      .select(campos)
      .gte("criado_em", data.inicio)
      .lt("criado_em", data.fimExclusivo);
    if (error) throw new Error(error.message);
    const registros = (linhas ?? []) as unknown as Record<string, number | null>[];
    return COMPETENCIAS_FEEDBACK.map((c) => {
      const notas = registros.map((l) => l[c.campo]).filter((n): n is number => typeof n === "number");
      const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 0;
      return { rotulo: c.rotulo, media: Math.round(media * 10) / 10 };
    });
  });
