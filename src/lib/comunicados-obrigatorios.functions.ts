import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getAdmin } from "./emails.server";

export type ComunicadoObrigatorio = {
  id: string;
  titulo: string;
  mensagem: string;
  mensagem_html: string | null;
  publicado_em: string;
};

function emailDeQuem(context: { claims: unknown }) {
  return ((context.claims as { email?: string }).email ?? "").trim().toLowerCase();
}

async function bancoAdmin() {
  // As tabelas de leitura ainda não estão na tipagem gerada; só o servidor as acessa.
  return (await getAdmin()) as unknown as SupabaseClient<any>;
}

// Comunicados destinados a quem está logado e que ainda não foram lidos e aceitos (mais antigos primeiro).
export const listarComunicadosObrigatorios = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = emailDeQuem(context);
    if (!email) return [] as ComunicadoObrigatorio[];
    const db = await bancoAdmin();

    const { data: destinos, error: erroDestinos } = await db
      .from("comunicado_destinatarios")
      .select("comunicado_id")
      .eq("email", email);
    if (erroDestinos) throw new Error(erroDestinos.message);
    const ids = (destinos ?? []).map((d: { comunicado_id: string }) => d.comunicado_id);
    if (ids.length === 0) return [] as ComunicadoObrigatorio[];

    const { data: aceitos, error: erroAceitos } = await db
      .from("comunicado_confirmacoes")
      .select("comunicado_id")
      .eq("email", email)
      .in("comunicado_id", ids);
    if (erroAceitos) throw new Error(erroAceitos.message);
    const jaAceitos = new Set((aceitos ?? []).map((a: { comunicado_id: string }) => a.comunicado_id));
    const pendentes = ids.filter((id: string) => !jaAceitos.has(id));
    if (pendentes.length === 0) return [] as ComunicadoObrigatorio[];

    const { data: comunicados, error } = await db
      .from("comunicados")
      .select("id, titulo, mensagem, mensagem_html, publicado_em")
      .in("id", pendentes)
      .order("publicado_em", { ascending: true });
    if (error) throw new Error(error.message);
    return (comunicados ?? []) as ComunicadoObrigatorio[];
  });

// Registra o "Li" e o "Estou de Acordo" de quem está logado para um comunicado que lhe foi destinado.
export const confirmarComunicadoObrigatorio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ comunicadoId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const email = emailDeQuem(context);
    const db = await bancoAdmin();

    const { data: destino, error: erroDestino } = await db
      .from("comunicado_destinatarios")
      .select("comunicado_id")
      .eq("comunicado_id", data.comunicadoId)
      .eq("email", email)
      .maybeSingle();
    if (erroDestino) throw new Error(erroDestino.message);
    if (!destino) throw new Error("Este comunicado não foi destinado a você.");

    const agora = new Date().toISOString();
    const { error } = await db.from("comunicado_confirmacoes").upsert(
      { comunicado_id: data.comunicadoId, email, li_em: agora, de_acordo_em: agora },
      { onConflict: "comunicado_id,email", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Situação de leitura de quem está logado, por comunicado: "lido" ou "pendente".
// Comunicados que não foram destinados a essa pessoa não aparecem no mapa.
export const listarSituacaoLeitura = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = emailDeQuem(context);
    const situacao: Record<string, "lido" | "pendente"> = {};
    if (!email) return situacao;
    const db = await bancoAdmin();

    const { data: destinos, error: erroDestinos } = await db
      .from("comunicado_destinatarios")
      .select("comunicado_id")
      .eq("email", email);
    if (erroDestinos) throw new Error(erroDestinos.message);
    const ids = (destinos ?? []).map((d: { comunicado_id: string }) => d.comunicado_id);
    if (ids.length === 0) return situacao;

    const { data: aceitos, error: erroAceitos } = await db
      .from("comunicado_confirmacoes")
      .select("comunicado_id")
      .eq("email", email)
      .in("comunicado_id", ids);
    if (erroAceitos) throw new Error(erroAceitos.message);
    const jaAceitos = new Set((aceitos ?? []).map((a: { comunicado_id: string }) => a.comunicado_id));
    for (const id of ids) situacao[id] = jaAceitos.has(id) ? "lido" : "pendente";
    return situacao;
  });
