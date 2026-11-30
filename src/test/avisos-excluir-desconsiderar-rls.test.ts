// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Regras de "Minhas Solicitações": excluir = Administradores e Desenvolvedor; desconsiderar = Gestores (líderes).
const accounts = {
  admin: {
    id: "00000000-0000-0000-0000-00000000000a",
    email: "avisos-admin@orcoma.com.br",
    role: "administrador",
  },
  manager: {
    id: "00000000-0000-0000-0000-00000000000b",
    email: "avisos-manager@orcoma.com.br",
    role: "gestor",
  },
  member: {
    id: "00000000-0000-0000-0000-00000000000c",
    email: "avisos-member@orcoma.com.br",
    role: "colaborador",
  },
} as const;

type Viewer = keyof typeof accounts;
const avisoDoAdmin = "20000000-0000-0000-0000-00000000000a";
const avisoDoGestor = "20000000-0000-0000-0000-00000000000b";
const avisoDoColaborador = "20000000-0000-0000-0000-00000000000c";
let db: PGlite;

async function asViewer<T>(viewer: Viewer, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    const account = accounts[viewer];
    await tx.exec("SET LOCAL ROLE authenticated");
    await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: account.id, email: account.email }),
    ]);
    return run(tx);
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    readFileSync(new URL("./fixtures/selected-security-schema.sql", import.meta.url), "utf8"),
  );
  for (const viewer of ["admin", "manager", "member"] as const) {
    const account = accounts[viewer];
    await db.query("INSERT INTO auth.users (id,email) VALUES ($1,$2)", [account.id, account.email]);
    await db.query(
      "INSERT INTO public.colaboradores_importados (id,id_planilha,nome,nome_completo,email,nivel_acesso,situacao) VALUES ($1,$2,$2,$2,$3,$4,'Ativo')",
      [account.id, viewer, account.email, account.role],
    );
  }
  // Protected roles come from the hardening migration. Then the real avisos migrations run in their order,
  // ending with the change under test, so the policies here are the ones that ship.
  await db.exec(
    readFileSync(
      new URL(
        "../../drizzle/migrations/0001_restrict_selected_permissive_access.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  for (const arquivo of [
    "20261027000005_avisos.sql",
    "20261109000002_avisos_gestao_decide.sql",
    "20261109000003_avisos_excluir_desenvolvedor.sql",
    "20261130000003_avisos_excluir_admin_desconsiderar.sql",
  ]) {
    await db.exec(
      readFileSync(new URL(`../../supabase/migrations/${arquivo}`, import.meta.url), "utf8"),
    );
  }
  await db.exec(`
    INSERT INTO public.avisos (id,tipo,solicitante_email,solicitante_nome,payload) VALUES
      ('${avisoDoAdmin}','hora_extra','${accounts.admin.email}','admin','{}'),
      ('${avisoDoGestor}','hora_extra','${accounts.manager.email}','manager','{}'),
      ('${avisoDoColaborador}','ausencia','${accounts.member.email}','member','{}');
  `);
}, 30000);

afterAll(async () => {
  await db?.close();
});

describe("excluir solicitação de aviso: só Administradores e Desenvolvedor do Sistema", () => {
  it("admin exclui o próprio aviso", async () => {
    const removidos = await asViewer("admin", (tx) =>
      tx.query("DELETE FROM public.avisos WHERE id=$1 RETURNING id", [avisoDoAdmin]),
    );
    expect(removidos.rows).toHaveLength(1);
  });

  it("gestor não consegue excluir o próprio aviso", async () => {
    const removidos = await asViewer("manager", (tx) =>
      tx.query("DELETE FROM public.avisos WHERE id=$1 RETURNING id", [avisoDoGestor]),
    );
    expect(removidos.rows).toHaveLength(0);
  });

  it("colaborador não consegue excluir o próprio aviso", async () => {
    const removidos = await asViewer("member", (tx) =>
      tx.query("DELETE FROM public.avisos WHERE id=$1 RETURNING id", [avisoDoColaborador]),
    );
    expect(removidos.rows).toHaveLength(0);
  });
});

describe("desconsiderar solicitação de aviso: só Gestores, só a própria", () => {
  it("gestor desconsidera o próprio aviso", async () => {
    await expect(
      asViewer("manager", (tx) =>
        tx.query(
          "INSERT INTO public.avisos_desconsiderados (aviso_id, colaborador_email) VALUES ($1, $2)",
          [avisoDoGestor, accounts.manager.email],
        ),
      ),
    ).resolves.toBeDefined();
  });

  it("gestor não desconsidera aviso de outra pessoa", async () => {
    await expect(
      asViewer("manager", (tx) =>
        tx.query(
          "INSERT INTO public.avisos_desconsiderados (aviso_id, colaborador_email) VALUES ($1, $2)",
          [avisoDoColaborador, accounts.manager.email],
        ),
      ),
    ).rejects.toThrow();
  });

  it("colaborador não desconsidera (só gestor pode)", async () => {
    await expect(
      asViewer("member", (tx) =>
        tx.query(
          "INSERT INTO public.avisos_desconsiderados (aviso_id, colaborador_email) VALUES ($1, $2)",
          [avisoDoColaborador, accounts.member.email],
        ),
      ),
    ).rejects.toThrow();
  });

  it("admin não desconsidera (exclui, em vez disso)", async () => {
    await expect(
      asViewer("admin", (tx) =>
        tx.query(
          "INSERT INTO public.avisos_desconsiderados (aviso_id, colaborador_email) VALUES ($1, $2)",
          [avisoDoGestor, accounts.admin.email],
        ),
      ),
    ).rejects.toThrow();
  });

  it("cada pessoa lê só as próprias marcações", async () => {
    const doGestor = await asViewer("manager", (tx) =>
      tx.query<{ aviso_id: string }>("SELECT aviso_id FROM public.avisos_desconsiderados"),
    );
    expect(doGestor.rows.map((linha) => linha.aviso_id)).toEqual([avisoDoGestor]);
    const doColaborador = await asViewer("member", (tx) =>
      tx.query("SELECT aviso_id FROM public.avisos_desconsiderados"),
    );
    expect(doColaborador.rows).toHaveLength(0);
  });
});
