// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Teste DISC do próprio colaborador: cada pessoa lê e grava só o próprio resultado, identificada pelo e-mail da sessão.
const ana = { id: "00000000-0000-0000-0000-0000000000a1", email: "ana@orcoma.com.br" };
const bia = { id: "00000000-0000-0000-0000-0000000000b2", email: "bia@orcoma.com.br" };
const carla = { id: "00000000-0000-0000-0000-0000000000c3", email: "carla@orcoma.com.br" };
const codigoAna = "codigo-ana-resultado-1234567890";
const codigoCarlaInscricao = "codigo-carla-inscricao-0987654321";
const vagaId = "30000000-0000-0000-0000-000000000001";

let db: PGlite;

async function comoUsuario<T>(conta: { email: string; id: string }, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE authenticated");
    await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: conta.id, email: conta.email }),
    ]);
    return run(tx);
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(new URL("./fixtures/selected-security-schema.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../drizzle/migrations/0001_restrict_selected_permissive_access.sql", import.meta.url), "utf8"));
  await db.exec(`
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean);
  `);
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261130000004_candidaturas_inscricao.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261130000005_candidaturas_foto_nascimento.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261209000002_inscricao_disc_obrigatorio.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261209000004_disc_antes_do_envio.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261210000003_disc_identidade_nome_nascimento.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261203000002_colaboradores_perfil_disc.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261210000001_disc_resultado_colaborador.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261210000002_disc_perfis_resultado.sql", import.meta.url), "utf8"));
  await db.query(
    "INSERT INTO public.colaboradores_importados (id,id_planilha,nome,nome_completo,email,nivel_acesso,situacao) VALUES ($1,'ana','Ana','Ana','ana@orcoma.com.br','colaborador','Ativo')",
    [ana.id],
  );
  await db.exec(`
    INSERT INTO public.vagas (id, cargo_id, setor, titulo) VALUES ('${vagaId}', '${vagaId}', 'TI', 'Vaga de teste');
    INSERT INTO public.candidaturas (id, vaga_id, nome, email, data_nascimento, foto_caminho, consentimento_lgpd, disc_codigo, disc_concluido_em)
      VALUES ('40000000-0000-0000-0000-000000000001', '${vagaId}', 'Carla', 'carla@orcoma.com.br', '2000-01-01', '${vagaId}/foto.jpg', true, '${codigoCarlaInscricao}', now());
  `);
}, 60000);

afterAll(async () => {
  await db?.close();
});

describe("identificação da mesma pessoa no DISC", () => {
  it("e-mail compartilhado com outra pessoa não traz o resultado dela", async () => {
    const r = await db.query<{ c: string | null }>(
      "SELECT public.buscar_codigo_disc_anterior(null, 'Outra Pessoa', '1990-01-01', 'carla@orcoma.com.br', '') AS c",
    );
    expect(r.rows[0]?.c).toBeNull();
  });

  it("mesmo nome e data de nascimento trazem o resultado anterior, mesmo com outro e-mail", async () => {
    const r = await db.query<{ c: string | null }>(
      "SELECT public.buscar_codigo_disc_anterior(null, 'Carla', '2000-01-01', 'outro@orcoma.com.br', '') AS c",
    );
    expect(r.rows[0]?.c).toBe(codigoCarlaInscricao);
  });
});

describe("teste DISC do colaborador", () => {
  it("quem ainda não fez o teste recebe null", async () => {
    const r = await comoUsuario(ana, (tx) => tx.query<{ r: string | null }>("SELECT public.meu_resultado_disc() AS r"));
    expect(r.rows[0]?.r).toBeNull();
  });

  it("grava o resultado, os perfis e o perfil do colaborador na primeira vez", async () => {
    const r = await comoUsuario(ana, (tx) =>
      tx.query<{ ok: boolean }>("SELECT public.registrar_meu_resultado_disc($1, 'Executor', 'Analista') AS ok", [codigoAna]),
    );
    expect(r.rows[0]?.ok).toBe(true);
    const lido = await comoUsuario(ana, (tx) => tx.query<{ r: string }>("SELECT public.meu_resultado_disc() AS r"));
    expect(lido.rows[0]?.r).toBe(codigoAna);
    const perfis = await db.query<{ principal: string; secundario: string | null }>(
      "SELECT perfil_principal AS principal, perfil_secundario AS secundario FROM public.disc_resultados_colaboradores WHERE email = 'ana@orcoma.com.br'",
    );
    expect(perfis.rows[0]).toEqual({ principal: "Executor", secundario: "Analista" });
    const colaborador = await db.query<{ perfil: string }>(
      "SELECT perfil_disc AS perfil FROM public.colaboradores_importados WHERE id = $1",
      [ana.id],
    );
    expect(colaborador.rows[0]?.perfil).toBe("Executor");
  });

  it("rejeita perfil fora da lista", async () => {
    await expect(
      comoUsuario(bia, (tx) =>
        tx.query("SELECT public.registrar_meu_resultado_disc($1, 'Chefe', null)", ["codigo-bia-invalido-1234567890"]),
      ),
    ).rejects.toThrow();
  });

  it("bloqueia nova gravação: devolve false e mantém o resultado original", async () => {
    const r = await comoUsuario(ana, (tx) =>
      tx.query<{ ok: boolean }>("SELECT public.registrar_meu_resultado_disc($1, 'Planejador', null) AS ok", ["outro-codigo-que-nao-deve-entrar"]),
    );
    expect(r.rows[0]?.ok).toBe(false);
    const lido = await comoUsuario(ana, (tx) => tx.query<{ r: string }>("SELECT public.meu_resultado_disc() AS r"));
    expect(lido.rows[0]?.r).toBe(codigoAna);
  });

  it("não lê o resultado de outra pessoa", async () => {
    const r = await comoUsuario(bia, (tx) => tx.query<{ r: string | null }>("SELECT public.meu_resultado_disc() AS r"));
    expect(r.rows[0]?.r).toBeNull();
  });

  it("não lê a tabela diretamente", async () => {
    await expect(
      comoUsuario(ana, (tx) => tx.query("SELECT email FROM public.disc_resultados_colaboradores")),
    ).rejects.toThrow();
  });

  it("reaproveita o resultado da inscrição pelo mesmo e-mail e bloqueia nova gravação", async () => {
    const lido = await comoUsuario(carla, (tx) => tx.query<{ r: string }>("SELECT public.meu_resultado_disc() AS r"));
    expect(lido.rows[0]?.r).toBe(codigoCarlaInscricao);
    const r = await comoUsuario(carla, (tx) =>
      tx.query<{ ok: boolean }>("SELECT public.registrar_meu_resultado_disc($1, 'Analista', null) AS ok", ["codigo-novo-carla-1234567890"]),
    );
    expect(r.rows[0]?.ok).toBe(false);
  });
});
