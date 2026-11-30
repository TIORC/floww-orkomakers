// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Inscrições em vagas: só a gestão lê as candidaturas. Candidatos (sem login) e colaboradores não leem.
const accounts = {
  admin: { id: "00000000-0000-0000-0000-00000000000a", email: "inscricao-admin@orcoma.com.br", role: "administrador" },
  manager: { id: "00000000-0000-0000-0000-00000000000b", email: "inscricao-manager@orcoma.com.br", role: "gestor" },
  member: { id: "00000000-0000-0000-0000-00000000000c", email: "inscricao-member@orcoma.com.br", role: "colaborador" },
} as const;

type Viewer = keyof typeof accounts;
const vagaId = "30000000-0000-0000-0000-000000000001";
const candidaturaId = "40000000-0000-0000-0000-000000000001";
let db: PGlite;

async function asRole<T>(papel: "anon" | Viewer, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    if (papel === "anon") {
      await tx.exec("SET LOCAL ROLE anon");
    } else {
      const account = accounts[papel];
      await tx.exec("SET LOCAL ROLE authenticated");
      await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: account.id, email: account.email })]);
    }
    return run(tx);
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(new URL("./fixtures/selected-security-schema.sql", import.meta.url), "utf8"));
  for (const viewer of ["admin", "manager", "member"] as const) {
    const account = accounts[viewer];
    await db.query("INSERT INTO auth.users (id,email) VALUES ($1,$2)", [account.id, account.email]);
    await db.query(
      "INSERT INTO public.colaboradores_importados (id,id_planilha,nome,nome_completo,email,nivel_acesso,situacao) VALUES ($1,$2,$2,$2,$3,$4,'Ativo')",
      [account.id, viewer, account.email, account.role],
    );
  }
  await db.exec(readFileSync(new URL("../../drizzle/migrations/0001_restrict_selected_permissive_access.sql", import.meta.url), "utf8"));
  // A migração referencia o bucket de storage, que o fixture não traz: um stub mínimo basta para o teste.
  await db.exec(`
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean);
  `);
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261130000004_candidaturas_inscricao.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../supabase/migrations/20261130000005_candidaturas_foto_nascimento.sql", import.meta.url), "utf8"));
  await db.exec(`
    INSERT INTO public.vagas (id, cargo_id, setor, titulo) VALUES ('${vagaId}', '${vagaId}', 'TI', 'Vaga de teste');
    INSERT INTO public.candidaturas (id, vaga_id, nome, data_nascimento, foto_caminho, consentimento_lgpd) VALUES ('${candidaturaId}', '${vagaId}', 'Candidato', '2000-01-01', '${vagaId}/foto.jpg', true);
  `);
}, 30000);

afterAll(async () => { await db?.close(); });

describe("candidaturas: só a gestão lê as inscrições", () => {
  it("gestor lê as candidaturas da vaga", async () => {
    const linhas = await asRole("manager", (tx) => tx.query("SELECT id FROM public.candidaturas"));
    expect(linhas.rows).toHaveLength(1);
  });

  it("administrador lê as candidaturas da vaga", async () => {
    const linhas = await asRole("admin", (tx) => tx.query("SELECT id FROM public.candidaturas"));
    expect(linhas.rows).toHaveLength(1);
  });

  it("colaborador não lê as candidaturas", async () => {
    const linhas = await asRole("member", (tx) => tx.query("SELECT id FROM public.candidaturas"));
    expect(linhas.rows).toHaveLength(0);
  });

  it("candidato sem login (anon) não tem acesso à tabela", async () => {
    await expect(asRole("anon", (tx) => tx.query("SELECT id FROM public.candidaturas"))).rejects.toThrow();
  });

  it("ninguém autenticado grava direto na tabela: a escrita passa só pelo servidor", async () => {
    await expect(
      asRole("manager", (tx) =>
        tx.query("INSERT INTO public.candidaturas (vaga_id, nome, email, consentimento_lgpd) VALUES ($1, 'Fraude', 'fraude@email.com', true)", [vagaId]),
      ),
    ).rejects.toThrow();
  });

  it("inscrição nova sem foto ou sem data de nascimento é recusada", async () => {
    await expect(
      db.query("INSERT INTO public.candidaturas (vaga_id, nome, data_nascimento, consentimento_lgpd) VALUES ($1, 'Sem foto', '2000-01-01', true)", [vagaId]),
    ).rejects.toThrow();
    await expect(
      db.query("INSERT INTO public.candidaturas (vaga_id, nome, foto_caminho, consentimento_lgpd) VALUES ($1, 'Sem data', 'x/foto.jpg', true)", [vagaId]),
    ).rejects.toThrow();
  });

  it("o bucket de fotos existe e é privado", async () => {
    const bucket = await db.query<{ public: boolean }>("SELECT public FROM storage.buckets WHERE id = 'fotos-candidatos'");
    expect(bucket.rows).toHaveLength(1);
    expect(bucket.rows[0]?.public).toBe(false);
  });

  it("o bucket de currículos é privado", async () => {
    const bucket = await db.query<{ public: boolean }>("SELECT public FROM storage.buckets WHERE id = 'curriculos-candidatos'");
    expect(bucket.rows[0]?.public).toBe(false);
  });
});
