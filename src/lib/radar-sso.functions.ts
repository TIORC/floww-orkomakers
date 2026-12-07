import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { consumirTokenRadar, resolverLoginRadar, type ResultadoSso } from "./radar-sso.server";

// Chamada pela página /sso, sem sessão: a prova de quem é a pessoa é o token do Radar, validado lá.
export const entrarPeloRadar = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().min(1).max(8000) }).parse(d))
  .handler(async ({ data }): Promise<ResultadoSso> => {
    try {
      const { getAdmin } = await import("./emails.server");
      const admin = await getAdmin();
      return await resolverLoginRadar(data.token, {
        consumirToken: (token) => consumirTokenRadar(token),
        existeConta: async (email) => {
          // Percorre as contas em páginas; a API de administração não busca por e-mail exato.
          for (let pagina = 1; pagina <= 50; pagina++) {
            const { data: lista, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: 1000 });
            if (error) throw new Error(error.message);
            if (lista.users.some((u) => (u.email ?? "").trim().toLowerCase() === email)) return true;
            if (lista.users.length < 1000) return false;
          }
          return false;
        },
        gerarCodigo: async (email) => {
          const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
          if (error) throw new Error(error.message);
          return link.properties?.hashed_token ?? null;
        },
      });
    } catch (erro) {
      console.error("[radar-sso]", erro instanceof Error ? erro.message : "falha");
      return { ok: false, motivo: "erro" };
    }
  });
