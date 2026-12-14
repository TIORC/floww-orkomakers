import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailValido, getAdmin } from "@/lib/emails.server";

const ETAPAS = ["Novos", "Triagem", "Entrevista", "Proposta", "Reprovado", "Contratado"] as const;

// O cliente gerado ainda não inclui as colunas novas (etapa, origem_candidatura_id etc.).
async function adminSemTipos(): Promise<SupabaseClient<any>> {
  return (await getAdmin()) as unknown as SupabaseClient<any>;
}

async function permissoesDe(email: string) {
  const admin = await adminSemTipos();
  const { data } = await admin
    .from("colaboradores_importados")
    .select("acesso_master, nivel_acesso")
    .eq("email", email)
    .maybeSingle();
  const perfil = data as { acesso_master?: boolean; nivel_acesso?: string } | null;
  const nivel = perfil?.nivel_acesso ?? "";
  return {
    // Quem gere o processo pode mover candidatos entre as etapas.
    gerenciaProcesso: Boolean(perfil?.acesso_master) || ["desenvolvedor", "administrador", "gestor"].includes(nivel),
    // Contratar cria conta de acesso, então é só para administração.
    podeContratar: Boolean(perfil?.acesso_master) || ["desenvolvedor", "administrador"].includes(nivel),
  };
}

// Procura o id da conta de acesso pelo e-mail (a API admin não tem busca por e-mail).
async function idDaContaPorEmail(admin: SupabaseClient<any>, email: string): Promise<string | null> {
  for (let pagina = 1; pagina <= 50; pagina++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: 1000 });
    if (error) throw error;
    const achado = data.users.find((u) => u.email?.toLowerCase() === email);
    if (achado) return achado.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}

// O cadastro de colaboradores guarda datas como dd/mm/aaaa.
function dataBr(iso: string | null) {
  const [ano, mes, dia] = (iso ?? "").split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : "";
}

type Candidato = {
  id: string;
  vaga_id: string;
  nome: string;
  email: string;
  data_nascimento: string | null;
  perfil_disc: string | null;
};

async function carregarCandidato(admin: SupabaseClient<any>, candidaturaId: string): Promise<Candidato> {
  const { data, error } = await admin
    .from("candidaturas")
    .select("id, vaga_id, nome, email, data_nascimento, perfil_disc")
    .eq("id", candidaturaId)
    .maybeSingle();
  if (error || !data) throw new Error("Candidatura não encontrada.");
  return data as Candidato;
}

// Cria o perfil do colaborador e a conta de acesso SEM senha e SEM enviar e-mail.
// Se a pessoa já tiver perfil ou conta, não sobrescreve nada.
async function contratar(admin: SupabaseClient<any>, candidato: Candidato) {
  const email = candidato.email.trim().toLowerCase();
  if (!emailValido(email)) throw new Error("O e-mail do candidato é inválido, não é possível criar o acesso.");

  const { data: vaga } = await admin.from("vagas").select("titulo, setor").eq("id", candidato.vaga_id).maybeSingle();
  const cargo = (vaga as { titulo?: string } | null)?.titulo ?? "";
  const setor = (vaga as { setor?: string } | null)?.setor ?? "";

  const { data: existente } = await admin.from("colaboradores_importados").select("id").eq("email", email).maybeSingle();
  let perfilCriado = false;
  let perfilId: string | null = (existente as { id: string } | null)?.id ?? null;

  if (!perfilId) {
    const { data: novo, error } = await admin
      .from("colaboradores_importados")
      .insert({
        id_planilha: `contratacao-${candidato.id}`,
        nome: candidato.nome,
        nome_completo: candidato.nome,
        email,
        cargo,
        cargo_visivel: cargo,
        departamento: setor,
        data_nascimento: dataBr(candidato.data_nascimento),
        situacao: "Ativo",
        origem_cadastro: "Processo seletivo",
        perfil_disc: candidato.perfil_disc || null,
        origem_candidatura_id: candidato.id,
      })
      .select("id")
      .single();
    if (error || !novo) throw new Error("Não foi possível criar o perfil do colaborador.");
    perfilId = (novo as { id: string }).id;
    perfilCriado = true;
  }

  // Sem password e sem e-mail: a conta fica pronta para o primeiro acesso, feito depois.
  const { error: erroConta } = await admin.auth.admin.createUser({ email, email_confirm: true });
  let contaCriada = false;
  if (erroConta) {
    if (!/already|registered|exists/i.test(erroConta.message)) {
      if (perfilCriado) await admin.from("colaboradores_importados").delete().eq("id", perfilId);
      throw new Error("Não foi possível criar a conta de acesso.");
    }
  } else {
    contaCriada = true;
    await admin.from("colaboradores_importados").update({ conta_criada_por_contratacao: true }).eq("id", perfilId);
  }

  return { perfilCriado, perfilJaExistia: !perfilCriado, contaCriada, email };
}

const entrevistaSchema = z.object({
  local: z.string().max(300),
  data: z.string().max(20),
  horario: z.string().max(10),
  levar: z.string().max(1000),
  mensagem: z.string().max(2000),
  lideres: z.array(z.string().max(255)).max(20).optional(),
});

const acompanhamentoSchema = z.object({
  observacoes: z.string().max(10000),
  entrevista: entrevistaSchema.optional(),
  motivo: z.string().max(200).optional(),
  justificativa: z.string().max(2000).optional(),
});

// Grava a etapa e o acompanhamento de um candidato. Ao entrar em "Contratado", cria o perfil e a conta.
export const salvarAcompanhamentoCandidatura = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        candidaturaId: z.string().uuid(),
        etapa: z.enum(ETAPAS),
        acompanhamento: acompanhamentoSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const email = ((context.claims as { email?: string }).email ?? "").trim().toLowerCase();
    const admin = await adminSemTipos();
    const permissoes = await permissoesDe(email);
    if (!permissoes.gerenciaProcesso) throw new Error("Sem permissão para alterar o processo seletivo.");
    if (data.etapa === "Contratado" && !permissoes.podeContratar) {
      throw new Error("Só administradores podem contratar.");
    }

    const candidato = await carregarCandidato(admin, data.candidaturaId);


    let contratacao: Awaited<ReturnType<typeof contratar>> | null = null;
    if (data.etapa === "Contratado") contratacao = await contratar(admin, candidato);

    const { error } = await admin
      .from("candidaturas")
      .update({ etapa: data.etapa, acompanhamento: data.acompanhamento })
      .eq("id", candidato.id);
    if (error) throw new Error("Não foi possível salvar a etapa do candidato.");

    return { contratacao };
  });

// Desfaz a contratação: remove o perfil criado pela contratação e, se foi criada por ela, a conta sem senha.
export const desfazerContratacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ candidaturaId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const email = ((context.claims as { email?: string }).email ?? "").trim().toLowerCase();
    const permissoes = await permissoesDe(email);
    if (!permissoes.podeContratar) throw new Error("Só administradores podem desfazer uma contratação.");


    const admin = await adminSemTipos();
    const { data: perfil } = await admin
      .from("colaboradores_importados")
      .select("id, email, conta_criada_por_contratacao")
      .eq("origem_candidatura_id", data.candidaturaId)
      .maybeSingle();
    const vinculo = perfil as { id: string; email: string; conta_criada_por_contratacao: boolean } | null;
    if (!vinculo) return { removido: false };

    if (vinculo.conta_criada_por_contratacao) {
      const contaId = await idDaContaPorEmail(admin, vinculo.email.toLowerCase());
      if (contaId) {
        const { error } = await admin.auth.admin.deleteUser(contaId);
        if (error) throw new Error("Não foi possível remover a conta de acesso.");
      }
    }

    const { error: erroPerfil } = await admin.from("colaboradores_importados").delete().eq("id", vinculo.id);
    if (erroPerfil) throw new Error("Não foi possível remover o perfil do colaborador.");

    await admin.from("candidaturas").update({ etapa: "Proposta" }).eq("id", data.candidaturaId);
    return { removido: true };
  });
