// Banco de Horas para o líder de setor: as funções get_banco_horas_do_setor e get_banco_horas_dias_do_setor só
// respondem a quem está em setor_gestores, e só para os colaboradores dos setores que a pessoa lidera.
// Roda as migrações reais em um PGlite isolado. Os dados são fictícios e existem só nesse banco de teste.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const contas = {
  liderTi: { email: "lider-ti@teste.local" },
  liderDuplo: { email: "lider-duplo@teste.local" },
  colaborador: { email: "colaborador@teste.local" },
  admin: { email: "admin@teste.local" },
} as const;

type Viewer = keyof typeof contas | "anonimo";

let db: PGlite;

function migracao(nome: string) {
  // O vitest roda a partir da raiz do projeto (npm run test).
  return readFileSync(resolve(process.cwd(), "supabase/migrations", nome), "utf8");
}

// Simula a sessão do Supabase: o papel authenticated e o e-mail no JWT (lido por auth.jwt()).
async function comoUsuario<T>(quem: Viewer, rodar: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    if (quem === "anonimo") {
      await tx.exec("SET LOCAL ROLE anon");
    } else {
      await tx.exec("SET LOCAL ROLE authenticated");
      await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ email: contas[quem].email }),
      ]);
    }
    return rodar(tx);
  });
}

const ID = {
  espelhoAna: "20000000-0000-0000-0000-000000000001", // TI
  espelhoBruno: "20000000-0000-0000-0000-000000000002", // Fiscal
  espelhoCarla: "20000000-0000-0000-0000-000000000003", // RH
  espelhoDiego: "20000000-0000-0000-0000-000000000004", // Financeiro
};

beforeAll(async () => {
  db = new PGlite();
  // Baseline mínima: papéis, auth.jwt(), e as tabelas que as migrações tocam. Setor e gestor de setor seguem a produção.
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
    $$;
    GRANT EXECUTE ON FUNCTION auth.jwt() TO anon, authenticated;

    CREATE TABLE public.setores (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      nome text NOT NULL UNIQUE,
      sigla text NOT NULL DEFAULT ''
    );
    CREATE TABLE public.colaboradores_importados (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      nome text NOT NULL,
      nome_completo text NOT NULL DEFAULT '',
      email text NOT NULL DEFAULT '',
      departamento text NOT NULL DEFAULT '',
      nivel_acesso text NOT NULL DEFAULT 'colaborador',
      acesso_master boolean NOT NULL DEFAULT false
    );
    GRANT SELECT ON public.colaboradores_importados TO authenticated;
    -- Mesmo DDL de 20261221000015_setor_gestores.sql (a migração inteira depende de tabelas de PDI que não entram aqui).
    CREATE TABLE public.setor_gestores (
      setor_nome text NOT NULL REFERENCES public.setores (nome) ON UPDATE CASCADE ON DELETE CASCADE,
      gestor_email text NOT NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (setor_nome, gestor_email)
    );
    GRANT SELECT ON public.setor_gestores TO authenticated;

    INSERT INTO public.setores (nome, sigla) VALUES ('TI', 'TI'), ('RH', 'RH'), ('Fiscal', 'FIS'), ('Financeiro', 'FIN');
    INSERT INTO public.colaboradores_importados (nome, nome_completo, email, departamento, nivel_acesso) VALUES
      ('LIDER TI', 'LIDER TI TESTE', 'lider-ti@teste.local', 'TI', 'colaborador'),
      ('LIDER DUPLO', 'LIDER DUPLO TESTE', 'lider-duplo@teste.local', 'RH', 'colaborador'),
      ('COLABORADOR', 'COLABORADOR TESTE', 'colaborador@teste.local', 'Financeiro', 'colaborador'),
      ('ADMIN', 'ADMIN TESTE', 'admin@teste.local', 'TI', 'administrador'),
      ('ANA TESTE', 'ANA TESTE', 'ana@teste.local', 'TI', 'colaborador'),
      ('BRUNO TESTE', 'BRUNO TESTE', 'bruno@teste.local', 'Fiscal', 'colaborador'),
      ('CARLA TESTE', 'CARLA TESTE', 'carla@teste.local', 'RH', 'colaborador'),
      ('DIEGO TESTE', 'DIEGO TESTE', 'diego@teste.local', 'Financeiro', 'colaborador');
    -- TI: líder simples. RH e Fiscal: líder duplo, com dois setores.
    INSERT INTO public.setor_gestores (setor_nome, gestor_email) VALUES
      ('TI', 'lider-ti@teste.local'),
      ('RH', 'lider-duplo@teste.local'),
      ('Fiscal', 'lider-duplo@teste.local');
  `);

  // As migrações de produção, na ordem: banco de horas, departamento, planilha e a ligação de nomes (normalizar_nome_banco).
  await db.exec(migracao("20261026000001_banco_de_horas.sql"));
  await db.exec(migracao("20261026000002_banco_horas_departamento.sql"));
  await db.exec(migracao("20261026000004_banco_horas_planilha.sql"));
  await db.exec(migracao("20261116000000_banco_horas_colaborador_le_proprio.sql"));
  await db.exec(migracao("20261228000001_banco_horas_lider_setor.sql"));

  await db.exec(`
    INSERT INTO public.banco_horas_espelhos
      (id, colaborador_nome, colaborador_cargo, colaborador_departamento, periodo_inicio, periodo_fim,
       horas_extras_min, horas_faltas_min, horas_trabalhadas_min, saldo_anterior_min)
    VALUES
      ('${ID.espelhoAna}', 'ANA TESTE', 'Analista', 'TI', '2026-11-21', '2026-12-20', 600, 60, 10000, 120),
      ('${ID.espelhoBruno}', 'BRUNO TESTE', 'Fiscal', 'Fiscal', '2026-11-21', '2026-12-20', 300, 0, 9000, 0),
      ('${ID.espelhoCarla}', 'CARLA TESTE', 'Analista RH', 'RH', '2026-11-21', '2026-12-20', 0, 240, 8000, 0),
      ('${ID.espelhoDiego}', 'DIEGO TESTE', 'Auxiliar', 'Financeiro', '2026-11-21', '2026-12-20', 480, 0, 9500, 0);
    INSERT INTO public.banco_horas_dias (espelho_id, data, dia_semana, trabalhado_min, horas_extras_min, horas_faltas_min)
    VALUES
      ('${ID.espelhoAna}', '2026-11-23', 'Segunda-feira', 480, 60, 0),
      ('${ID.espelhoAna}', '2026-11-24', 'Terça-feira', 420, 0, 60),
      ('${ID.espelhoDiego}', '2026-11-23', 'Segunda-feira', 480, 0, 0);
  `);
}, 30000);

afterAll(async () => {
  await db?.close();
});

async function idsDoSetor(quem: Viewer) {
  const { rows } = await comoUsuario(quem, (tx) =>
    tx.query<{ id: string; colaborador_departamento: string }>(
      "SELECT id, colaborador_departamento FROM public.get_banco_horas_do_setor() ORDER BY colaborador_nome",
    ),
  );
  return rows;
}

describe("get_banco_horas_do_setor: quem lidera vê só o próprio setor", () => {
  it("líder de um setor vê os espelhos do próprio setor e de mais ninguém", async () => {
    const rows = await idsDoSetor("liderTi");
    expect(rows.map((r) => r.id)).toEqual([ID.espelhoAna]);
  });

  it("líder de mais de um setor vê todos os setores que lidera, e nenhum outro", async () => {
    const rows = await idsDoSetor("liderDuplo");
    expect(rows.map((r) => r.id).sort()).toEqual([ID.espelhoBruno, ID.espelhoCarla].sort());
    // O departamento devolvido é o do cadastro, que define o setor de cada colaborador.
    const porId = Object.fromEntries(rows.map((r) => [r.id, r.colaborador_departamento]));
    expect(porId[ID.espelhoBruno]).toBe("Fiscal");
    expect(porId[ID.espelhoCarla]).toBe("RH");
  });

  it("colaborador comum não consulta: recebe erro, sem dados", async () => {
    await expect(idsDoSetor("colaborador")).rejects.toThrow(/gestores de setor/);
  });

  it("administrador que não lidera setor também não consulta por esta função", async () => {
    await expect(idsDoSetor("admin")).rejects.toThrow(/gestores de setor/);
  });

  it("sessão anônima não consulta", async () => {
    await expect(idsDoSetor("anonimo")).rejects.toThrow();
  });

  it("a tabela de espelhos não libera os espelhos do setor para o líder (só a função)", async () => {
    const { rows } = await comoUsuario("liderTi", (tx) =>
      tx.query<{ total: number }>("SELECT count(*)::int AS total FROM public.banco_horas_espelhos"),
    );
    expect(rows[0]?.total).toBe(0);
  });
});

describe("get_banco_horas_dias_do_setor: o dia a dia segue a mesma regra", () => {
  it("líder recebe os dias de um espelho do próprio setor", async () => {
    const { rows } = await comoUsuario("liderTi", (tx) =>
      tx.query<{ data: string }>(
        "SELECT data::text AS data FROM public.get_banco_horas_dias_do_setor($1) ORDER BY data",
        [ID.espelhoAna],
      ),
    );
    expect(rows.map((r) => r.data)).toEqual(["2026-11-23", "2026-11-24"]);
  });

  it("líder não recebe os dias de um espelho de outro setor", async () => {
    await expect(
      comoUsuario("liderTi", (tx) =>
        tx.query("SELECT * FROM public.get_banco_horas_dias_do_setor($1)", [ID.espelhoBruno]),
      ),
    ).rejects.toThrow(/nos seus setores/);
  });

  it("colaborador comum não recebe os dias de nenhum espelho", async () => {
    await expect(
      comoUsuario("colaborador", (tx) =>
        tx.query("SELECT * FROM public.get_banco_horas_dias_do_setor($1)", [ID.espelhoDiego]),
      ),
    ).rejects.toThrow(/gestores de setor/);
  });
});
