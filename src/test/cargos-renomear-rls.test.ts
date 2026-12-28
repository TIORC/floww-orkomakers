// Renomear cargo (tela Descritivo de Cargos): a função renomear_cargo só aceita Desenvolvedor do Sistema e
// Administradores, recusa nome repetido no mesmo setor e leva o novo nome aos colaboradores do mesmo setor.
// Roda a migração real em um PGlite isolado. As funções de papel (user_roles, seguranca_tem_papel,
// seguranca_administracao) seguem o SQL de drizzle/migrations/0001; os dados são fictícios.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const contas = {
  desenvolvedor: { id: "00000000-0000-0000-0000-000000000001", email: "dev@teste.local" },
  administrador: { id: "00000000-0000-0000-0000-000000000002", email: "admin@teste.local" },
  gestor: { id: "00000000-0000-0000-0000-000000000003", email: "gestor@teste.local" },
  colaborador: { id: "00000000-0000-0000-0000-000000000004", email: "colaborador@teste.local" },
} as const;

type Viewer = keyof typeof contas | "anonimo";

const CARGO = {
  analistaTi: "10000000-0000-0000-0000-000000000001",
  analistaFiscal: "10000000-0000-0000-0000-000000000002",
  liderContabil: "10000000-0000-0000-0000-000000000003",
  assistenteTi: "10000000-0000-0000-0000-000000000004",
  estagiarioTi: "10000000-0000-0000-0000-000000000005",
  auxiliarFiscal: "10000000-0000-0000-0000-000000000006",
};

let db: PGlite;

function migracao(nome: string) {
  // O vitest roda a partir da raiz do projeto (npm run test).
  return readFileSync(resolve(process.cwd(), "supabase/migrations", nome), "utf8");
}

// Simula a sessão do Supabase: papel authenticated, com sub e e-mail no JWT (lidos por auth.uid() e auth.jwt()).
async function comoUsuario<T>(quem: Viewer, rodar: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    if (quem === "anonimo") {
      await tx.exec("SET LOCAL ROLE anon");
    } else {
      await tx.exec("SET LOCAL ROLE authenticated");
      await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: contas[quem].id, email: contas[quem].email }),
      ]);
    }
    return rodar(tx);
  });
}

async function renomear(quem: Viewer, cargoId: string, nome: string) {
  return comoUsuario(quem, (tx) =>
    tx.query("SELECT public.renomear_cargo($1, $2)", [cargoId, nome]),
  );
}

async function nomeDoCargo(cargoId: string) {
  const { rows } = await db.query<{ nome: string }>(
    "SELECT nome FROM public.cargos WHERE id = $1",
    [cargoId],
  );
  return rows[0]?.nome;
}

async function cargosDosColaboradores(departamento: string) {
  const { rows } = await db.query<{ nome: string; cargo: string; cargo_visivel: string }>(
    "SELECT nome, cargo, cargo_visivel FROM public.colaboradores_importados WHERE departamento = $1 ORDER BY nome",
    [departamento],
  );
  return rows;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text NOT NULL);
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
    $$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(auth.jwt() ->> 'sub', '')::uuid;
    $$;
    GRANT EXECUTE ON FUNCTION auth.jwt(), auth.uid() TO anon, authenticated;

    CREATE TABLE public.colaboradores_importados (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      nome text NOT NULL,
      email text NOT NULL DEFAULT '',
      departamento text NOT NULL DEFAULT '',
      cargo text NOT NULL DEFAULT '',
      cargo_visivel text NOT NULL DEFAULT '',
      nivel_acesso text NOT NULL DEFAULT 'colaborador',
      acesso_master boolean NOT NULL DEFAULT false,
      situacao text NOT NULL DEFAULT 'Ativo',
      desligamento text NOT NULL DEFAULT '',
      ultimo_dia_trabalhado text NOT NULL DEFAULT ''
    );
    GRANT SELECT ON public.colaboradores_importados TO authenticated;

    -- Copiado de drizzle/migrations/0001_restrict_selected_permissive_access.sql (papéis e funções de administração).
    CREATE TABLE public.user_roles (
      user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
      colaborador_id uuid NOT NULL REFERENCES public.colaboradores_importados(id) ON DELETE CASCADE,
      role text NOT NULL CHECK (role IN ('desenvolvedor', 'administrador', 'gestor', 'colaborador', 'convidado'))
    );
    GRANT SELECT ON public.user_roles TO authenticated;
    ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "users read their own protected role" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

    CREATE FUNCTION public.seguranca_tem_papel(papeis text[])
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$
      SELECT EXISTS (
        SELECT 1 FROM public.user_roles r
        JOIN public.colaboradores_importados c ON c.id = r.colaborador_id
        WHERE r.user_id = (SELECT auth.uid()) AND r.role = ANY(papeis)
          AND lower(btrim(c.situacao)) IN ('ativo', 'desativado')
          AND btrim(c.desligamento) = '' AND btrim(c.ultimo_dia_trabalhado) = ''
      );
    $$;
    REVOKE ALL ON FUNCTION public.seguranca_tem_papel(text[]) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.seguranca_tem_papel(text[]) TO authenticated, service_role;

    CREATE FUNCTION public.seguranca_administracao()
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
    AS $$ SELECT public.seguranca_tem_papel(ARRAY['desenvolvedor','administrador']); $$;
    REVOKE ALL ON FUNCTION public.seguranca_administracao() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.seguranca_administracao() TO authenticated, service_role;

    -- Tabela de cargos como em 20261020000003_cargos_salarios.sql (unicidade por nome e setor).
    CREATE TABLE public.cargos (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      nome text NOT NULL,
      cbo text NOT NULL DEFAULT '',
      setor text NOT NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX cargos_nome_setor_unique ON public.cargos (lower(nome), setor);
    GRANT SELECT, UPDATE ON public.cargos TO authenticated;

    INSERT INTO auth.users (id, email) VALUES
      ('${contas.desenvolvedor.id}', '${contas.desenvolvedor.email}'),
      ('${contas.administrador.id}', '${contas.administrador.email}'),
      ('${contas.gestor.id}', '${contas.gestor.email}'),
      ('${contas.colaborador.id}', '${contas.colaborador.email}');
  `);

  // Quem está logado: cada um com o papel do próprio cadastro (num departamento à parte, fora dos dados de teste).
  for (const [quem, papel] of [
    ["desenvolvedor", "desenvolvedor"],
    ["administrador", "administrador"],
    ["gestor", "gestor"],
    ["colaborador", "colaborador"],
  ] as const) {
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO public.colaboradores_importados (nome, email, departamento, nivel_acesso) VALUES ($1, $2, 'Sistema', $3) RETURNING id",
      [quem.toUpperCase(), contas[quem].email, papel],
    );
    await db.query(
      "INSERT INTO public.user_roles (user_id, colaborador_id, role) VALUES ($1, $2, $3)",
      [contas[quem].id, rows[0]?.id, papel],
    );
  }

  // Cargos e colaboradores. "Analista" existe em TI e em Fiscal: o mesmo nome, em setores diferentes.
  await db.exec(`
    INSERT INTO public.cargos (id, nome, setor) VALUES
      ('${CARGO.analistaTi}', 'Analista', 'TI'),
      ('${CARGO.analistaFiscal}', 'Analista', 'Fiscal'),
      ('${CARGO.liderContabil}', 'Líder Contábil', 'Contábil'),
      ('${CARGO.assistenteTi}', 'Assistente', 'TI'),
      ('${CARGO.estagiarioTi}', 'Estagiário', 'TI'),
      ('${CARGO.auxiliarFiscal}', 'Auxiliar', 'Fiscal');
    INSERT INTO public.colaboradores_importados (nome, email, departamento, cargo, cargo_visivel) VALUES
      ('ANA TI', 'ana@teste.local', 'TI', 'Analista', 'Analista'),
      ('BIA TI', 'bia@teste.local', 'TI', 'Analista', ''),
      ('CARLA FISCAL', 'carla@teste.local', 'Fiscal', 'Analista', 'Analista'),
      ('DIEGO CONTABIL', 'diego@teste.local', 'Contábil', 'Líder Contábil', 'Líder Contábil');
  `);

  // A migração real, depois dos dados de teste.
  await db.exec(migracao("20261228000002_renomear_cargo.sql"));
}, 30000);

afterAll(async () => {
  await db?.close();
});

describe("renomear_cargo: quem pode renomear", () => {
  it("administrador renomeia e o cargo muda", async () => {
    await renomear("administrador", CARGO.analistaTi, "Analista Sênior");
    expect(await nomeDoCargo(CARGO.analistaTi)).toBe("Analista Sênior");
  });

  it("desenvolvedor do sistema renomeia", async () => {
    await renomear("desenvolvedor", CARGO.liderContabil, "Líder de Contabilidade");
    expect(await nomeDoCargo(CARGO.liderContabil)).toBe("Líder de Contabilidade");
  });

  it("gestor não renomeia: recebe erro e o nome continua", async () => {
    await expect(renomear("gestor", CARGO.estagiarioTi, "Estágio")).rejects.toThrow(
      /Só o Desenvolvedor/,
    );
    expect(await nomeDoCargo(CARGO.estagiarioTi)).toBe("Estagiário");
  });

  it("colaborador comum não renomeia", async () => {
    await expect(renomear("colaborador", CARGO.estagiarioTi, "Estágio")).rejects.toThrow(
      /Só o Desenvolvedor/,
    );
    expect(await nomeDoCargo(CARGO.estagiarioTi)).toBe("Estagiário");
  });

  it("sessão anônima não renomeia", async () => {
    await expect(renomear("anonimo", CARGO.estagiarioTi, "Estágio")).rejects.toThrow();
    expect(await nomeDoCargo(CARGO.estagiarioTi)).toBe("Estagiário");
  });
});

describe("renomear_cargo: colaboradores e regras de nome", () => {
  it("leva o novo nome aos colaboradores do mesmo setor com o cargo antigo", async () => {
    const ti = await cargosDosColaboradores("TI");
    expect(ti.map((c) => c.cargo)).toEqual(["Analista Sênior", "Analista Sênior"]);
    expect(ti.map((c) => c.cargo_visivel)).toEqual(["Analista Sênior", ""]);
  });

  it("não mexe em quem tem o mesmo nome antigo em outro setor", async () => {
    const fiscal = await cargosDosColaboradores("Fiscal");
    expect(fiscal[0]?.cargo).toBe("Analista");
    expect(fiscal[0]?.cargo_visivel).toBe("Analista");
  });

  it("o líder contábil renomeado leva o nome aos colaboradores de Contábil", async () => {
    const contabil = await cargosDosColaboradores("Contábil");
    expect(contabil[0]?.cargo).toBe("Líder de Contabilidade");
    expect(contabil[0]?.cargo_visivel).toBe("Líder de Contabilidade");
  });

  it("recusa nome repetido no mesmo setor, sem diferença de maiúsculas", async () => {
    await expect(renomear("administrador", CARGO.assistenteTi, "estagiário")).rejects.toThrow(
      /Já existe/,
    );
    expect(await nomeDoCargo(CARGO.assistenteTi)).toBe("Assistente");
  });

  it("aceita o mesmo nome de um cargo de outro setor", async () => {
    await renomear("administrador", CARGO.assistenteTi, "Auxiliar");
    expect(await nomeDoCargo(CARGO.assistenteTi)).toBe("Auxiliar");
  });

  it("recusa nome curto ou vazio", async () => {
    await expect(renomear("administrador", CARGO.estagiarioTi, "  ")).rejects.toThrow(
      /Informe o nome/,
    );
    expect(await nomeDoCargo(CARGO.estagiarioTi)).toBe("Estagiário");
  });

  it("recusa cargo que não existe", async () => {
    await expect(
      renomear("administrador", "99999999-0000-0000-0000-000000000000", "Qualquer"),
    ).rejects.toThrow(/Cargo não encontrado/);
  });
});
