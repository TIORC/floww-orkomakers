// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Inscrição sem chave de servidor: candidato (anon) usa só as funções e os caminhos liberados pelo banco.
const accounts = {
  manager: { id: "00000000-0000-0000-0000-00000000000b", email: "publica-manager@orcoma.com.br", role: "gestor" },
  member: { id: "00000000-0000-0000-0000-00000000000c", email: "publica-member@orcoma.com.br", role: "colaborador" },
} as const;

const vagaAberta = "50000000-0000-0000-0000-000000000001";
const vagaFechada = "50000000-0000-0000-0000-000000000002";
const vagaConfidencial = "50000000-0000-0000-0000-000000000003";
const candidatoFoto = "60000000-0000-0000-0000-000000000001";
const fotoExistente = `${vagaAberta}/${candidatoFoto}.jpg`;
const novaFoto = `${vagaAberta}/60000000-0000-0000-0000-000000000002.jpg`;

let db: PGlite;

async function asAnon<T>(run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.exec("SET LOCAL ROLE anon");
    return run(tx);
  });
}

async function asMember<T>(viewer: keyof typeof accounts, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    const account = accounts[viewer];
    await tx.exec("SET LOCAL ROLE authenticated");
    await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: account.id, email: account.email })]);
    return run(tx);
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(new URL("./fixtures/selected-security-schema.sql", import.meta.url), "utf8"));
  for (const viewer of ["manager", "member"] as const) {
    const account = accounts[viewer];
    await db.query("INSERT INTO auth.users (id,email) VALUES ($1,$2)", [account.id, account.email]);
    await db.query(
      "INSERT INTO public.colaboradores_importados (id,id_planilha,nome,nome_completo,email,nivel_acesso,situacao) VALUES ($1,$2,$2,$2,$3,$4,'Ativo')",
      [account.id, viewer, account.email, account.role],
    );
  }
  await db.exec(readFileSync(new URL("../../drizzle/migrations/0001_restrict_selected_permissive_access.sql", import.meta.url), "utf8"));

  // Armazenamento: stub mínimo com as colunas que as migrações usam.
  await db.exec(`
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id), name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated;
    GRANT SELECT, INSERT ON storage.objects TO anon, authenticated;
    GRANT SELECT ON storage.buckets TO anon, authenticated;
  `);

  // Migrações de inscrição, na ordem em que foram criadas.
  for (const arquivo of [
    "20261130000004_candidaturas_inscricao.sql",
    "20261130000005_candidaturas_foto_nascimento.sql",
    "20261130000006_vagas_inscricoes_abertas.sql",
    "20261130000007_inscricao_sem_chave_servico.sql",
    "20261130000008_inscricao_limites_e_aceite.sql",
    "20261130000009_foto_jpg_7mb.sql",
    "20261130000010_inscricao_motivacao.sql",
    "20261130000011_inscricao_experiencia.sql",
    "20261130000012_inscricao_autoriza_armazenamento.sql",
    "20261130000013_inscricao_perfil_disc.sql",
    "20261130000014_inscricao_contato.sql",
    "20261130000015_inscricao_skills.sql",
    "20261130000016_inscricao_endereco.sql",
  ]) {
    await db.exec(readFileSync(new URL(`../../supabase/migrations/${arquivo}`, import.meta.url), "utf8"));
  }

  await db.exec(`
    INSERT INTO public.vagas (id, cargo_id, setor, titulo, status, inscricoes_abertas, detalhes) VALUES
      ('${vagaAberta}', '${vagaAberta}', 'TI', 'Vaga aberta', 'ativa', true,
        '{"local":"Maracas","atividades":"Desenvolver telas","hardSkills":["Excel"],"habilidades":["Comunicação"],"gestor":"gestor@orcoma.com.br","disc":{"Comunicador":25,"Executor":25,"Analista":25,"Planejador":25}}'),
      ('${vagaFechada}', '${vagaFechada}', 'TI', 'Vaga fechada', 'ativa', false, '{}'),
      ('${vagaConfidencial}', '${vagaConfidencial}', 'TI', 'Vaga confidencial', 'ativa', true, '{"confidencial":true}');
    INSERT INTO storage.objects (bucket_id, name) VALUES ('fotos-candidatos', '${fotoExistente}');
    INSERT INTO public.candidaturas (id, vaga_id, nome, data_nascimento, foto_caminho, consentimento_lgpd)
      VALUES ('${candidatoFoto}', '${vagaAberta}', 'Candidato', '2000-01-01', '${fotoExistente}', true);
  `);
}, 30000);

afterAll(async () => { await db?.close(); });

describe("página pública da vaga", () => {
  it("devolve os dados do formulário para vaga aberta", async () => {
    const vaga = await asAnon((tx) => tx.query<{ vaga: Record<string, unknown> }>("SELECT public.inscricao_vaga_publica($1) AS vaga", [vagaAberta]));
    expect(vaga.rows[0]?.vaga).toMatchObject({ titulo: "Vaga aberta", local: "Maracas", hardSkills: ["Excel"] });
  });

  it("não expõe DISC, gestor nem outros campos internos", async () => {
    const vaga = await asAnon((tx) => tx.query<{ vaga: Record<string, unknown> }>("SELECT public.inscricao_vaga_publica($1) AS vaga", [vagaAberta]));
    expect(vaga.rows[0]?.vaga).not.toHaveProperty("disc");
    expect(vaga.rows[0]?.vaga).not.toHaveProperty("gestor");
  });

  it("não devolve vaga fechada, com inscrições fechadas ou confidencial", async () => {
    for (const id of [vagaFechada, vagaConfidencial]) {
      const vaga = await asAnon((tx) => tx.query<{ vaga: unknown }>("SELECT public.inscricao_vaga_publica($1) AS vaga", [id]));
      expect(vaga.rows[0]?.vaga).toBeNull();
    }
  });
});

describe("upload anônimo: só caminhos de inscrição de vaga aceita", () => {
  it("aceita foto JPG na pasta de uma vaga aberta", async () => {
    await expect(
      asAnon((tx) => tx.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('fotos-candidatos', $1)", [`${vagaAberta}/60000000-0000-0000-0000-0000000000aa.jpg`])),
    ).resolves.toBeDefined();
  });

  it("recusa foto que não seja JPG (PNG ou WebP)", async () => {
    for (const extensao of ["png", "webp"]) {
      await expect(
        asAnon((tx) => tx.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('fotos-candidatos', $1)", [`${vagaAberta}/60000000-0000-0000-0000-0000000000ae.${extensao}`])),
      ).rejects.toThrow();
    }
  });

  it("recusa foto de vaga fechada", async () => {
    await expect(
      asAnon((tx) => tx.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('fotos-candidatos', $1)", [`${vagaFechada}/60000000-0000-0000-0000-0000000000ab.jpg`])),
    ).rejects.toThrow();
  });

  it("recusa extensão de arquivo que não é imagem na foto", async () => {
    await expect(
      asAnon((tx) => tx.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('fotos-candidatos', $1)", [`${vagaAberta}/60000000-0000-0000-0000-0000000000ac.exe`])),
    ).rejects.toThrow();
  });

  it("recusa caminho fora do formato (sem pasta de vaga)", async () => {
    await expect(
      asAnon((tx) => tx.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('fotos-candidatos', 'foto.jpg')")),
    ).rejects.toThrow();
  });

  it("recusa upload em bucket que não é de inscrição", async () => {
    await expect(
      asAnon((tx) => tx.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('outro-bucket', $1)", [`${vagaAberta}/60000000-0000-0000-0000-0000000000ad.jpg`])),
    ).rejects.toThrow();
  });

  it("o anônimo não lê os arquivos enviados", async () => {
    const linhas = await asAnon((tx) => tx.query("SELECT id FROM storage.objects"));
    expect(linhas.rows).toHaveLength(0);
  });
});

describe("registrar inscrição", () => {
  it("registra com foto existente da vaga aberta", async () => {
    const id = await asAnon((tx) =>
      tx.query<{ registrar_inscricao: string }>(
        "SELECT public.registrar_inscricao($1, $2, 'Nova Candidata', '1995-05-10', $3, NULL, true, p_motivacao => 'Quero crescer na área', p_experiencia_na_area => false) AS registrar_inscricao",
        ["60000000-0000-0000-0000-000000000099", vagaAberta, fotoExistente],
      ),
    );
    expect(id.rows[0]?.registrar_inscricao).toBe("60000000-0000-0000-0000-000000000099");
  });

  it("guarda a autorização opcional para futuras entrevistas, padrão não", async () => {
    await asAnon((tx) =>
      tx.query("SELECT public.registrar_inscricao($1, $2, 'Autoriza', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_autoriza_armazenamento => true)", [
        "60000000-0000-0000-0000-0000000000a1",
        vagaAberta,
        fotoExistente,
      ]),
    );
    const linha = await db.query<{ autoriza_armazenamento: boolean }>(
      "SELECT autoriza_armazenamento FROM public.candidaturas WHERE id = $1",
      ["60000000-0000-0000-0000-0000000000a1"],
    );
    expect(linha.rows[0]?.autoriza_armazenamento).toBe(true);
    const padrao = await db.query<{ autoriza_armazenamento: boolean }>(
      "SELECT autoriza_armazenamento FROM public.candidaturas WHERE id = $1",
      ["60000000-0000-0000-0000-000000000099"],
    );
    expect(padrao.rows[0]?.autoriza_armazenamento).toBe(false);
  });

  it("guarda telefone (só dígitos) e e-mail, e recusa valores inválidos", async () => {
    await asAnon((tx) =>
      tx.query("SELECT public.registrar_inscricao($1, $2, 'Com Contato', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_telefone => '(11) 91234-5678', p_email => ' Pessoa@Email.com ')", [
        "60000000-0000-0000-0000-0000000000e1",
        vagaAberta,
        fotoExistente,
      ]),
    );
    const linha = await db.query<{ telefone: string; email: string }>("SELECT telefone, email FROM public.candidaturas WHERE id = $1", ["60000000-0000-0000-0000-0000000000e1"]);
    expect(linha.rows[0]).toEqual({ telefone: "11912345678", email: "pessoa@email.com" });
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Tel Ruim', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_telefone => '123', p_email => 'a@b.com')", [
          "60000000-0000-0000-0000-0000000000e2",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/telefone/);
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Email Ruim', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_telefone => '11912345678', p_email => 'semarroba')", [
          "60000000-0000-0000-0000-0000000000e3",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/e-mail/);
  });

  it("guarda soft e hard skills", async () => {
    await asAnon((tx) =>
      tx.query("SELECT public.registrar_inscricao($1, $2, 'Com Skills', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_soft_skills => ' Comunicação ', p_hard_skills => 'Excel', p_endereco => ' Rua A, 10 ', p_bairro => 'Centro', p_cidade => 'Maracás', p_cep => '45.360-000')", [
        "60000000-0000-0000-0000-0000000000f1",
        vagaAberta,
        fotoExistente,
      ]),
    );
    const linha = await db.query<{ soft_skills: string; hard_skills: string; endereco: string; bairro: string; cidade: string; cep: string }>("SELECT soft_skills, hard_skills, endereco, bairro, cidade, cep FROM public.candidaturas WHERE id = $1", ["60000000-0000-0000-0000-0000000000f1"]);
    expect(linha.rows[0]).toEqual({ soft_skills: "Comunicação", hard_skills: "Excel", endereco: "Rua A, 10", bairro: "Centro", cidade: "Maracás", cep: "45360000" });
  });

  it("guarda o perfil DISC quando informado e recusa valor fora da lista", async () => {
    await asAnon((tx) =>
      tx.query("SELECT public.registrar_inscricao($1, $2, 'Com DISC', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_perfil_disc => 'Analista')", [
        "60000000-0000-0000-0000-0000000000d1",
        vagaAberta,
        fotoExistente,
      ]),
    );
    const linha = await db.query<{ perfil_disc: string | null }>("SELECT perfil_disc FROM public.candidaturas WHERE id = $1", ["60000000-0000-0000-0000-0000000000d1"]);
    expect(linha.rows[0]?.perfil_disc).toBe("Analista");
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'DISC Errado', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => false, p_perfil_disc => 'Inventado')", [
          "60000000-0000-0000-0000-0000000000d2",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/DISC/);
  });

  it("recusa 'sim' de experiência sem informar o tempo", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Sem Tempo', '1995-05-10', $3, NULL, true, p_motivacao => 'Motivo', p_experiencia_na_area => true, p_tempo_experiencia => '  ')", [
          "60000000-0000-0000-0000-000000000091",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/tempo/);
  });

  it("recusa inscrição sem a resposta de motivação", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Sem Motivo', '1995-05-10', $3, NULL, true, p_motivacao => '   ')", [
          "60000000-0000-0000-0000-000000000093",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/candidatando/);
  });

  it("recusa motivação com mais de 10.000 caracteres", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Muito Longo', '1995-05-10', $3, NULL, true, p_motivacao => repeat('a', 10001))", [
          "60000000-0000-0000-0000-000000000092",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/10.000/);
  });

  it("recusa sem foto enviada", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Sem Foto', '1995-05-10', $3, NULL, true)", [
          "60000000-0000-0000-0000-000000000098",
          vagaAberta,
          `${vagaAberta}/inexistente.jpg`,
        ]),
      ),
    ).rejects.toThrow(/foto/i);
  });

  it("recusa vaga fechada", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Fechada', '1995-05-10', $3, NULL, true)", [
          "60000000-0000-0000-0000-000000000097",
          vagaFechada,
          `${vagaFechada}/x.jpg`,
        ]),
      ),
    ).rejects.toThrow(/recebendo inscrições/);
  });

  it("recusa sem consentimento da LGPD", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Sem Consentimento', '1995-05-10', $3, NULL, false)", [
          "60000000-0000-0000-0000-000000000096",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/aceitar/);
  });

  it("recusa data de nascimento no futuro", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Futuro', '2999-01-01', $3, NULL, true)", [
          "60000000-0000-0000-0000-000000000095",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/nascimento/);
  });
});

describe("limites de envio e aceite da LGPD", () => {
  it("o contador respeita o máximo dentro da janela", async () => {
    const usos = [];
    for (let i = 0; i < 3; i += 1) {
      const r = await db.query<{ ok: boolean }>("SELECT public.consumir_limite_inscricao('teste:limite', 2, interval '1 day') AS ok");
      usos.push(r.rows[0]?.ok);
    }
    expect(usos).toEqual([true, true, false]);
  });

  it("o candidato anônimo não consegue mexer no contador", async () => {
    await expect(asAnon((tx) => tx.query("SELECT public.consumir_limite_inscricao('x', 1, interval '1 day')"))).rejects.toThrow();
  });

  it("recusa aceite com versão antiga do texto", async () => {
    await expect(
      asAnon((tx) =>
        tx.query("SELECT public.registrar_inscricao($1, $2, 'Versão Antiga', '1995-05-10', $3, NULL, true, 'lgpd-2025-01')", [
          "60000000-0000-0000-0000-000000000094",
          vagaAberta,
          fotoExistente,
        ]),
      ),
    ).rejects.toThrow(/Recarregue/);
  });

  it("grava data e versão do aceite na inscrição", async () => {
    const linha = await db.query<{ consentimento_versao: string; consentimento_em: string | null }>(
      "SELECT consentimento_versao, consentimento_em FROM public.candidaturas WHERE id = $1",
      ["60000000-0000-0000-0000-000000000099"],
    );
    expect(linha.rows[0]?.consentimento_versao).toBe("lgpd-2026-11");
    expect(linha.rows[0]?.consentimento_em).not.toBeNull();
  });
});

describe("leitura dos arquivos: só a gestão", () => {
  it("gestor enxerga os arquivos de inscrição", async () => {
    const linhas = await asMember("manager", (tx) => tx.query("SELECT id FROM storage.objects WHERE bucket_id = 'fotos-candidatos'"));
    expect(linhas.rows.length).toBeGreaterThan(0);
  });

  it("colaborador não enxerga os arquivos de inscrição", async () => {
    const linhas = await asMember("member", (tx) => tx.query("SELECT id FROM storage.objects WHERE bucket_id = 'fotos-candidatos'"));
    expect(linhas.rows).toHaveLength(0);
  });

  it("o bucket de fotos tem limite de tamanho e tipos de imagem", async () => {
    const bucket = await db.query<{ file_size_limit: string; allowed_mime_types: string[] }>(
      "SELECT file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'fotos-candidatos'",
    );
    expect(Number(bucket.rows[0]?.file_size_limit)).toBe(7340032);
    expect(bucket.rows[0]?.allowed_mime_types).toEqual(["image/jpeg"]);
  });
});
