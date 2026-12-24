import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ORCOINS_ENVIAR_FEEDBACK } from "@/lib/orcoins";
import { emailPermitido } from "@/lib/dominios-email";
import { aplicarSomenteAtivos } from "@/lib/desligamento";
import {
  emailValido,
  enviarERegistrar,
  enviarSemInterromper,
  escapar,
  getAdmin,
  layout,
} from "./emails.server";

const ROTULO_EMOCAO: Record<string, string> = { triste: "Triste", muito_triste: "Muito triste" };

// Cria o feedback e avisa o destinatário por e-mail.
export const criarFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        destinatarioEmail: z.string().trim().max(255),
        mensagem: z.string().trim().min(1).max(5000),
        notas: z.object({
          proatividadeAutonomia: z.number().int().min(0).max(5),
          confiabilidadeTransparencia: z.number().int().min(0).max(5),
          encantamentoCliente: z.number().int().min(0).max(5),
          responsabilidadeProdutividade: z.number().int().min(0).max(5),
        }),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const autorEmail = (context.claims as { email?: string }).email ?? "";
    const { data: fb, error } = await context.supabase
      .from("feedbacks")
      .insert({
        autor_id: context.userId,
        autor_email: autorEmail,
        destinatario_email: data.destinatarioEmail,
        mensagem: data.mensagem,
        nota_proatividade_autonomia: data.notas.proatividadeAutonomia,
        nota_confiabilidade_transparencia: data.notas.confiabilidadeTransparencia,
        nota_encantamento_cliente: data.notas.encantamentoCliente,
        nota_responsabilidade_produtividade: data.notas.responsabilidadeProdutividade,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    // Avisa no sino com a foto de quem enviou. Se falhar, o feedback continua salvo.
    try {
      const admin = (await getAdmin()) as unknown as SupabaseClient<any>;
      const { data: autor } = await admin
        .from("colaboradores_importados")
        .select("nome, nome_completo, foto_url")
        .ilike("email", autorEmail)
        .maybeSingle();
      await admin.from("notificacoes").insert({
        destinatario_email: data.destinatarioEmail,
        tipo: "feedback_recebido",
        texto: "Enviaram Feedback pra você!!!",
        ator_nome: autor?.nome_completo || autor?.nome || autorEmail,
        ator_foto_url: autor?.foto_url || null,
      });
    } catch (e) {
      console.error(
        `[feedback] notificação ${fb.id}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    // Orcoins por enviar feedback. O banco ignora enquanto o sistema de Orcoins estiver desligado.
    try {
      const admin = (await getAdmin()) as unknown as SupabaseClient<any>;
      await admin.rpc("orcoins_conceder", {
        p_email: autorEmail,
        p_acao: "Enviar Feedback",
        p_pontos: ORCOINS_ENVIAR_FEEDBACK,
        p_chave: `feedback:${fb.id}`,
      });
    } catch (e) {
      console.error(`[orcoins] feedback ${fb.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
    // O feedback já está salvo: se o e-mail falhar, a pessoa não deve ver erro nem reenviar (duplicaria o feedback).
    const status = await enviarSemInterromper({
      evento: "feedback_criado",
      referencia: fb.id,
      destinatario: data.destinatarioEmail,
      assunto: "Você recebeu um novo feedback",
      html: layout(
        "Você recebeu um novo feedback",
        `<p>${escapar(autorEmail)} enviou:</p><blockquote style="border-left:3px solid #facc15;padding-left:12px">${escapar(data.mensagem).replace(/\n/g, "<br>")}</blockquote>`,
      ),
    });
    return { id: fb.id, email: status };
  });

// Publica o comunicado e envia a cada pessoa do público definido.
export const publicarComunicado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        titulo: z.string().trim().min(1).max(200),
        mensagem: z.string().trim().min(1).max(10000),
        // HTML do editor (negrito, listas...). A tela limpa esse HTML antes de exibir.
        mensagemHtml: z.string().max(60000).default(""),
        // "time": comunicado do gestor para os próprios liderados (diretos).
        publicoTipo: z.enum(["todos", "departamento", "unidade", "time"]),
        publicoValores: z.array(z.string().trim().max(200)).max(100),
        destaque: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const admin = await getAdmin();
    const emailQuem = ((context.claims as { email?: string }).email ?? "").trim().toLowerCase();

    // Destinatários são definidos aqui no servidor, nunca pela lista enviada pela tela. Só quem está ativo recebe.
    const { data: quem } = await admin
      .from("colaboradores_importados")
      .select("acesso_master, nivel_acesso")
      .eq("email", emailQuem)
      .maybeSingle();
    const perfil = quem as { acesso_master?: boolean; nivel_acesso?: string } | null;
    let emails: string[];
    if (data.publicoTipo === "time") {
      // Comunicar o próprio time: só gestores, para os liderados diretos.
      if (perfil?.nivel_acesso !== "gestor")
        throw new Error("Só gestores podem comunicar o próprio time.");

      const { data: liderados } = (await aplicarSomenteAtivos(
        admin.from("colaboradores_importados").select("email").eq("gestor_direto_email", emailQuem),
      )) as { data: { email: string | null }[] | null };
      emails = [
        ...new Set(
          (liderados ?? []).map((p: { email: string | null }) =>
            (p.email ?? "").trim().toLowerCase(),
          ),
        ),
      ].filter((e) => e && e !== emailQuem);
      if (emails.length === 0)
        throw new Error("Você não tem liderados cadastrados para receber o comunicado.");
    } else {
      // Comunicado para a empresa, departamento ou unidade: só administradores e desenvolvedor (mesma regra do menu RH).
      const podePublicarGeral =
        Boolean(perfil?.acesso_master) ||
        ["administrador", "desenvolvedor"].includes(perfil?.nivel_acesso ?? "");
      if (!podePublicarGeral)
        throw new Error(
          "Só administradores podem publicar comunicados para a empresa, um departamento ou uma unidade.",
        );

      let consulta = aplicarSomenteAtivos(admin.from("colaboradores_importados").select("email"));
      if (data.publicoTipo !== "todos")
        consulta = consulta.in(data.publicoTipo, data.publicoValores);
      const { data: pessoas } = (await consulta) as { data: { email: string | null }[] | null };
      emails = [
        ...new Set(
          (pessoas ?? []).map((p: { email: string | null }) =>
            (p.email ?? "").trim().toLowerCase(),
          ),
        ),
      ].filter(Boolean);
    }

    const { data: com, error } = await context.supabase
      .from("comunicados")
      .insert({
        autor_id: context.userId,
        autor_email: emailQuem || null,
        titulo: data.titulo,
        mensagem: data.mensagem,
        mensagem_html: data.mensagemHtml || null,
        publico_tipo: data.publicoTipo,
        publico_valores: data.publicoTipo === "time" ? [emailQuem] : data.publicoValores,
        destaque: data.publicoTipo === "time" ? false : data.destaque,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Quem deve ler e aceitar o comunicado (pop-up obrigatório na primeira página).
    const destinatarios = emails.map((email) => ({ comunicado_id: com.id, email }));
    for (let i = 0; i < destinatarios.length; i += 500) {
      const { error: erroDestinatarios } = await (admin as unknown as SupabaseClient<any>)
        .from("comunicado_destinatarios")
        .insert(destinatarios.slice(i, i + 500));
      if (erroDestinatarios) throw new Error(erroDestinatarios.message);
    }

    // Aviso no sino de notificações de cada destinatário, com o texto de acordo com o público.
    const textoNotificacao =
      data.publicoTipo === "todos"
        ? "Um comunicado para a organização foi publicado!"
        : data.publicoTipo === "unidade"
          ? "Um comunicado para a sua região foi publicado!"
          : data.publicoTipo === "departamento"
            ? "Um comunicado para o seu departamento foi publicado!"
            : "Um comunicado do seu gestor foi publicado!";
    const notificacoes = emails.map((email) => ({
      destinatario_email: email,
      tipo: "comunicado",
      texto: textoNotificacao,
    }));
    for (let i = 0; i < notificacoes.length; i += 500) {
      const { error: erroNotificacoes } = await (admin as unknown as SupabaseClient<any>)
        .from("notificacoes")
        .insert(notificacoes.slice(i, i + 500));
      if (erroNotificacoes) throw new Error(erroNotificacoes.message);
    }

    const html = layout(data.titulo, `<p>${escapar(data.mensagem).replace(/\n/g, "<br>")}</p>`);
    const resultado = { enviados: 0, pulados: 0, erros: 0 };
    for (const email of emails) {
      const s = await enviarERegistrar({
        evento: "comunicado_publicado",
        referencia: com.id,
        destinatario: email,
        assunto: `Comunicado: ${data.titulo}`,
        html,
      });
      if (s === "enviado") resultado.enviados++;
      else if (s === "pulado") resultado.pulados++;
      else resultado.erros++;
    }
    return { id: com.id, ...resultado };
  });

export type StatusConvite =
  "enviado" | "pulado" | "erro" | "duplicado" | "ja_tem_conta" | "invalido";

// E-mail com o botão que leva a pessoa a criar a senha (usado no convite e nas instruções de primeiro acesso).
function emailCriarSenha(nome: string, link: string) {
  return layout(
    `Boas-vindas, ${nome}!`,
    `<p>Que bom ter você com a gente. Seu cadastro no Orcoma Orkomakers está pronto.</p>
     <p>Use o botão abaixo para criar sua senha e entrar no sistema:</p>
     <p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#facc15;color:#0f172a;padding:14px 28px;border-radius:10px;font-weight:bold;text-decoration:none;font-size:15px">Criar minha senha</a></p>
     `,
  );
}

// Só administradores (ou o Desenvolvedor do Sistema) enviam acessos.
async function podeGerenciarAcessos(emailQuem: string) {
  const admin = await getAdmin();
  const { data: quem } = await admin
    .from("colaboradores_importados")
    .select("acesso_master, nivel_acesso")
    .eq("email", emailQuem)
    .maybeSingle();
  const perfil = quem as { acesso_master?: boolean; nivel_acesso?: string } | null;
  return (
    Boolean(perfil?.acesso_master) ||
    perfil?.nivel_acesso === "desenvolvedor" ||
    perfil?.nivel_acesso === "administrador"
  );
}

// Cria a conta do colaborador recém-cadastrado e envia o convite por e-mail (Resend) com o link para criar a senha.
// Só administradores podem convidar. O link leva à tela de login do próprio app.
export const criarAcessoColaborador = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({ email: z.string().trim().max(255), origem: z.string().trim().url().max(500) })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ status: StatusConvite }> => {
    const email = data.email.toLowerCase();
    if (!emailValido(email) || !emailPermitido(email)) return { status: "invalido" };

    if (!(await podeGerenciarAcessos((context.claims as { email?: string }).email ?? ""))) {
      throw new Error("Só administradores podem criar acessos.");
    }

    const admin = await getAdmin();
    const { data: pessoa } = await admin
      .from("colaboradores_importados")
      .select("nome")
      .eq("email", email)
      .maybeSingle();
    const nome = (pessoa as { nome?: string } | null)?.nome ?? "";

    // Em produção, a URL vem de APP_URL; sem ela, usa a origem de quem fez o cadastro.
    const base = process.env["APP_URL"] || data.origem;
    const { data: convite, error } = await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { redirectTo: `${base}/definir-senha` },
    });
    if (error || !convite?.properties?.action_link) {
      const jaTemConta = /already|registered|exists/i.test(error?.message ?? "");
      return { status: jaTemConta ? "ja_tem_conta" : "erro" };
    }

    const status = await enviarERegistrar({
      evento: "convite_acesso",
      referencia: email,
      destinatario: email,
      assunto: "Seu acesso ao Orcoma Orkomakers",
      html: emailCriarSenha(nome, convite.properties.action_link),
    });
    return { status };
  });

// Reenvia as instruções de primeiro acesso para quem já está cadastrado. Quem ainda não tem conta recebe o convite.
export const enviarPrimeiroAcesso = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({ email: z.string().trim().max(255), origem: z.string().trim().url().max(500) })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ status: StatusConvite }> => {
    const email = data.email.toLowerCase();
    if (!emailValido(email) || !emailPermitido(email)) return { status: "invalido" };
    if (!(await podeGerenciarAcessos((context.claims as { email?: string }).email ?? ""))) {
      throw new Error("Só administradores podem enviar instruções de acesso.");
    }

    const admin = await getAdmin();
    const { data: pessoa } = await admin
      .from("colaboradores_importados")
      .select("nome")
      .eq("email", email)
      .maybeSingle();
    const nome = (pessoa as { nome?: string } | null)?.nome ?? "";
    const base = process.env["APP_URL"] || data.origem;
    const redirectTo = `${base}/definir-senha`;

    // Conta existente: link de redefinição de senha. Sem conta: convite.
    let { data: link, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo },
    });
    if (error && /not found/i.test(error.message)) {
      ({ data: link, error } = await admin.auth.admin.generateLink({
        type: "invite",
        email,
        options: { redirectTo },
      }));
    }
    if (error || !link?.properties?.action_link) return { status: "erro" };

    const status = await enviarERegistrar({
      evento: "primeiro_acesso",
      referencia: `${email}:${Date.now()}`,
      destinatario: email,
      assunto: "Instruções de primeiro acesso ao Orcoma Orkomakers",
      html: emailCriarSenha(nome, link.properties.action_link),
    });
    return { status };
  });

// Após o check-in: se o humor de hoje for triste/muito triste, avisa o gestor (1 por pessoa por dia).
export const notificarHumorBaixo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims as { email?: string }).email;
    if (!email) return { email: "pulado" };
    const admin = await getAdmin();
    const { data: checkins } = await admin
      .from("checkin_sentimento")
      .select("emocao, data")
      .eq("colaborador_email", email)
      .order("data", { ascending: false })
      .limit(1);
    const checkin = checkins?.[0] as { emocao: string; data: string } | undefined;
    if (!checkin || !ROTULO_EMOCAO[checkin.emocao]) return { email: "nao_aplicavel" };

    const referencia = `${email.toLowerCase()}:${checkin.data}`;
    const { data: jaEnviado } = await admin
      .from("email_envios")
      .select("id")
      .eq("evento", "humor_baixo")
      .eq("referencia", referencia)
      .eq("status", "enviado")
      .limit(1);
    if (jaEnviado && jaEnviado.length > 0) return { email: "duplicado" };

    const { data: pessoa } = await admin
      .from("colaboradores_importados")
      .select("nome, gestor_direto_email")
      .eq("email", email)
      .maybeSingle();
    const p = pessoa as { nome?: string; gestor_direto_email?: string } | null;
    const nome = p?.nome || email;
    const emocao = ROTULO_EMOCAO[checkin.emocao];
    const status = await enviarERegistrar({
      evento: "humor_baixo",
      referencia,
      destinatario: p?.gestor_direto_email,
      assunto: `${nome} registrou humor "${emocao}" hoje`,
      html: layout(
        "Atenção ao humor da sua equipe",
        `<p><strong>${escapar(nome)}</strong> registrou o humor <strong>${emocao}</strong> em ${checkin.data.split("-").reverse().join("/")}.</p><p>Que tal conversar com essa pessoa?</p>`,
      ),
    });
    return { email: status };
  });

export const ETAPAS_COM_EMAIL = ["Triagem", "Entrevista", "Proposta", "Reprovado"] as const;

// Avisa o candidato de uma mudança de etapa, com o texto escrito/confirmado pelo RH.
// O destinatário vem do banco (nunca do navegador) e só administradores (ou o Desenvolvedor do Sistema) enviam.
export const enviarEmailCandidato = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        candidaturaId: z.string().uuid(),
        etapa: z.enum(ETAPAS_COM_EMAIL),
        assunto: z.string().trim().min(1).max(200),
        mensagem: z.string().trim().min(1).max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ status: string }> => {
    if (!(await podeGerenciarAcessos((context.claims as { email?: string }).email ?? ""))) {
      throw new Error("Só o RH (administradores) pode enviar e-mails aos candidatos.");
    }

    // A tipagem gerada do banco ainda não inclui candidaturas.
    const admin = (await getAdmin()) as unknown as SupabaseClient<any>;
    const { data: candidato } = await admin
      .from("candidaturas")
      .select("email")
      .eq("id", data.candidaturaId)
      .maybeSingle();
    if (!candidato) throw new Error("Candidatura não encontrada.");

    const status = await enviarERegistrar({
      evento: "candidato_etapa",
      // Cada envio é uma tentativa própria: o RH pode reenviar (ex.: entrevista remarcada).
      referencia: `${data.candidaturaId}:${data.etapa}:${Date.now()}`,
      destinatario: (candidato as { email: string | null }).email,
      assunto: data.assunto,
      html: layout(
        "Atualização da sua candidatura",
        `<p>${escapar(data.mensagem).replace(/\n/g, "<br>")}</p>`,
      ),
    });
    return { status };
  });

// Avisa por e-mail os líderes marcados numa entrevista. Só envia para pessoas cadastradas no sistema.
export const notificarLideresEntrevista = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        referencia: z.string().trim().min(1).max(100),
        candidato: z.string().trim().min(1).max(200),
        cargo: z.string().trim().max(200),
        local: z.string().trim().min(1).max(300),
        data: z.string().trim().max(20),
        horario: z.string().trim().max(10),
        levar: z.string().trim().max(1000),
        lideres: z.array(z.string().trim().max(255)).min(1).max(20),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const admin = await getAdmin();
    const emails = [...new Set(data.lideres.map((email) => email.toLowerCase()))];
    const { data: cadastrados, error } = await admin
      .from("colaboradores_importados")
      .select("nome, email")
      .in("email", emails);
    if (error) throw new Error("Não foi possível localizar os líderes.");

    const lista = (cadastrados ?? []) as { nome: string; email: string }[];
    let enviados = 0;
    for (const lider of lista) {
      const status = await enviarERegistrar({
        evento: "entrevista_lider",
        referencia: `${data.referencia}:${lider.email.toLowerCase()}`,
        destinatario: lider.email,
        assunto: `Entrevista marcada: ${data.candidato}`,
        html: layout(
          "Entrevista marcada",
          `<p>Olá, ${escapar(lider.nome)}.</p>` +
            `<p>Você foi indicado(a) como líder envolvido(a) na entrevista de <strong>${escapar(data.candidato)}</strong>` +
            `${data.cargo ? ` para <strong>${escapar(data.cargo)}</strong>` : ""}.</p>` +
            `<p><strong>Data:</strong> ${escapar(data.data)} às ${escapar(data.horario)}<br>` +
            `<strong>Local:</strong> ${escapar(data.local)}</p>` +
            `${data.levar ? `<p><strong>O candidato precisa levar:</strong> ${escapar(data.levar)}</p>` : ""}` +
            `<p>Para mais detalhes, fale com o RH.</p>`,
        ),
      });
      if (status === "enviado") enviados += 1;
    }
    return { enviados, total: lista.length };
  });
