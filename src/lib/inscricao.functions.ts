import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getClientePublico } from "@/lib/supabase-publico.server";

const BUCKET_CURRICULOS = "curriculos-candidatos";
const BUCKET_FOTOS = "fotos-candidatos";
const LIMITE_CURRICULO_BYTES = 5 * 1024 * 1024;
const LIMITE_FOTO_BYTES = 7 * 1024 * 1024;
const EXTENSAO_CURRICULO: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};
const EXTENSAO_FOTO: Record<string, string> = { "image/jpeg": "jpg" };
// Versão do texto de consentimento mostrado ao candidato. Precisa ser igual à do banco (migração 0008).
const VERSAO_CONSENTIMENTO = "lgpd-2026-11";

// Formato dos dados públicos da vaga (o mesmo que a função inscricao_vaga_publica devolve).
export type VagaPublica = {
  id: string;
  titulo: string;
  setor: string;
  local: string;
  modalidade: string;
  contrato: string;
  jornada: string;
  responsabilidades: string;
  escolaridade: string;
  experiencia: string;
  hardSkills: string[];
  softSkills: string[];
  requisitosObrigatorios: string;
  requisitosDesejaveis: string;
};

// Dados da vaga que podem aparecer na página pública. A função do banco (inscricao_vaga_publica) devolve só esses campos
// e só para vaga ativa, com inscrições abertas e não confidencial.
export const buscarVagaParaInscricao = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ vagaId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const cliente = getClientePublico();
    const { data: vaga, error } = await cliente.rpc("inscricao_vaga_publica", { p_vaga: data.vagaId });
    if (error) {
      // O motivo real vai para o log do servidor (terminal); a tela recebe só a mensagem genérica.
      console.error("[inscricao] erro ao buscar a vaga no banco:", error);
      throw new Error("Não foi possível carregar a vaga. Tente novamente.");
    }
    return (vaga as VagaPublica | null) ?? null;
  });

// Data no formato AAAA-MM-DD, entre 1900 e hoje.
const dataNascimento = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de nascimento.")
  .refine((valor) => valor >= "1900-01-01" && valor <= new Date().toISOString().slice(0, 10), "Data de nascimento inválida.");

// Envio público: qualquer pessoa com o link pode se inscrever, sem login.
// Os arquivos entram direto no armazenamento (com regras de caminho e tipo) e a inscrição é registrada por uma função do banco.
export const enviarInscricao = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        vagaId: z.string().uuid(),
        nome: z.string().trim().min(2, "Informe seu nome completo.").max(120),
        dataNascimento,
        endereco: z.string().trim().min(3, "Informe seu endereço.").max(300, "O endereço aceita no máximo 300 caracteres."),
        bairro: z.string().trim().min(2, "Informe seu bairro.").max(100, "O bairro aceita no máximo 100 caracteres."),
        cidade: z.string().trim().min(2, "Informe sua cidade.").max(100, "A cidade aceita no máximo 100 caracteres."),
        cep: z.string().trim().refine((v) => /^\d{8}$/.test(v.replace(/\D/g, "")), "Informe um CEP válido com 8 dígitos."),
        softSkills: z.string().trim().min(1, "Informe suas soft skills.").max(2000, "As soft skills aceitam no máximo 2.000 caracteres."),
        hardSkills: z.string().trim().min(1, "Informe suas hard skills.").max(2000, "As hard skills aceitam no máximo 2.000 caracteres."),
        telefone: z.string().trim().refine((v) => /^\d{10,11}$/.test(v.replace(/\D/g, "")), "Informe um telefone válido com DDD."),
        email: z.string().trim().toLowerCase().max(254).email("Informe um e-mail válido."),
        motivacao: z
          .string()
          .trim()
          .min(1, "Informe o seu objetivo profissional.")
          .max(10000, "A resposta aceita no máximo 10.000 caracteres."),
        experienciaNaArea: z.boolean({ errorMap: () => ({ message: "Informe se você tem experiência na área." }) }),
        tempoExperiencia: z.string().trim().max(100, "O tempo de experiência é muito longo."),
        descricaoExperiencia: z.string().trim().max(10000, "A descrição da experiência aceita no máximo 10.000 caracteres."),
        autorizaArmazenamento: z.boolean().default(false),
        perfilDisc: z.enum(["Analista", "Planejador", "Comunicador", "Executor"]).nullable().default(null),
        // Código do teste DISC feito no formulário. Pode ser omitido se a pessoa já fez o teste antes (ver abaixo).
        discCodigo: z.string().min(10).max(20000).nullable().default(null),
        consentimento: z.literal(true, { errorMap: () => ({ message: "É preciso aceitar o tratamento dos dados." }) }),
        foto: z.object({
          tipo: z.enum(["image/jpeg"], { errorMap: () => ({ message: "A foto deve ser JPG." }) }),
          base64: z.string().min(1).max(Math.ceil((LIMITE_FOTO_BYTES * 4) / 3) + 4),
        }),
        curriculo: z
          .object({
            tipo: z.enum(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
            base64: z.string().min(1).max(Math.ceil((LIMITE_CURRICULO_BYTES * 4) / 3) + 4),
          }),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const bytesFoto = Buffer.from(data.foto.base64, "base64");
    if (bytesFoto.length === 0 || bytesFoto.length > LIMITE_FOTO_BYTES) {
      throw new Error("A foto deve ter no máximo 7 MB.");
    }

    const cliente = getClientePublico();
    const id = crypto.randomUUID();
    const enviados: { bucket: string; caminho: string }[] = [];

    // Quem já fez o teste não refaz: vale o resultado anterior da mesma pessoa. Senão, é preciso o código feito agora.
    const codigoDisc =
      (await buscarCodigoDiscAnterior(cliente, data)) ?? data.discCodigo;
    if (!codigoDisc) throw new Error("Conclua o teste DISC antes de enviar a candidatura.");

    try {
      const caminhoFoto = `${data.vagaId}/${id}.${EXTENSAO_FOTO[data.foto.tipo]}`;
      const { error: erroFoto } = await cliente.storage
        .from(BUCKET_FOTOS)
        .upload(caminhoFoto, bytesFoto, { contentType: data.foto.tipo, upsert: false });
      if (erroFoto) {
        console.error("[inscricao] erro ao enviar a foto:", erroFoto);
        throw new Error("Não foi possível enviar a foto. Tente novamente.");
      }
      enviados.push({ bucket: BUCKET_FOTOS, caminho: caminhoFoto });

      let caminhoCurriculo: string | null = null;
      if (data.curriculo) {
        const bytes = Buffer.from(data.curriculo.base64, "base64");
        if (bytes.length === 0 || bytes.length > LIMITE_CURRICULO_BYTES) {
          throw new Error("O currículo deve ter no máximo 5 MB.");
        }
        caminhoCurriculo = `${data.vagaId}/${id}.${EXTENSAO_CURRICULO[data.curriculo.tipo]}`;
        const { error: erroCurriculo } = await cliente.storage
          .from(BUCKET_CURRICULOS)
          .upload(caminhoCurriculo, bytes, { contentType: data.curriculo.tipo, upsert: false });
        if (erroCurriculo) {
          console.error("[inscricao] erro ao enviar o currículo:", erroCurriculo);
          throw new Error("Não foi possível enviar o currículo. Tente novamente.");
        }
        enviados.push({ bucket: BUCKET_CURRICULOS, caminho: caminhoCurriculo });
      }

      const { error } = await cliente.rpc("registrar_inscricao", {
        p_id: id,
        p_vaga: data.vagaId,
        p_nome: data.nome,
        p_data_nascimento: data.dataNascimento,
        p_foto_caminho: caminhoFoto,
        p_curriculo_caminho: caminhoCurriculo,
        p_consentimento: true,
        p_consentimento_versao: VERSAO_CONSENTIMENTO,
        p_motivacao: data.motivacao,
        p_experiencia_na_area: data.experienciaNaArea,
        p_tempo_experiencia: data.experienciaNaArea ? data.tempoExperiencia : null,
        p_descricao_experiencia: data.descricaoExperiencia || null,
        p_autoriza_armazenamento: data.autorizaArmazenamento,
        p_perfil_disc: data.perfilDisc,
        p_telefone: data.telefone,
        p_email: data.email,
        p_soft_skills: data.softSkills,
        p_endereco: data.endereco,
        p_bairro: data.bairro,
        p_cidade: data.cidade,
        p_cep: data.cep,
        p_hard_skills: data.hardSkills,
      });
      if (error) {
        console.error("[inscricao] erro ao registrar a inscrição:", error);
        // As mensagens das regras do banco são em português e podem ser mostradas ao candidato.
        throw new Error(error.message || "Não foi possível enviar a inscrição. Tente novamente.");
      }
    } catch (erro) {
      // Se qualquer etapa falhar, tenta remover os arquivos já enviados (o que não for removido fica sem vínculo).
      for (const arquivo of enviados) {
        await cliente.storage.from(arquivo.bucket).remove([arquivo.caminho]).catch(() => undefined);
      }
      throw erro;
    }

    // Fora do bloco acima: a inscrição já existe, então um erro aqui não pode apagar os arquivos dela.
    const { error: erroDisc } = await (cliente as unknown as SupabaseClient<any>).rpc("registrar_resultado_disc", {
      p_id: id,
      p_codigo: codigoDisc,
    });
    if (erroDisc) {
      console.error("[inscricao] erro ao salvar o resultado do DISC:", erroDisc);
      throw new Error("Sua inscrição foi recebida, mas a avaliação DISC não foi salva. Entre em contato com o RH.");
    }

    return { ok: true as const, candidaturaId: id };
  });

// Código do DISC de uma pessoa que já concluiu o teste em qualquer inscrição (e-mail, telefone ou nome com a mesma data de nascimento).
async function buscarCodigoDiscAnterior(
  cliente: ReturnType<typeof getClientePublico>,
  pessoa: { nome: string; dataNascimento: string; email: string; telefone: string },
): Promise<string | null> {
  const { data: codigo, error } = await (cliente as unknown as SupabaseClient<any>).rpc("buscar_codigo_disc_anterior", {
    p_excluir: null,
    p_nome: pessoa.nome,
    p_data_nascimento: pessoa.dataNascimento,
    p_email: pessoa.email,
    p_telefone: pessoa.telefone,
  });
  if (error) {
    console.error("[inscricao] erro ao verificar a avaliação DISC anterior:", error);
    throw new Error("Não foi possível verificar a sua avaliação DISC. Tente novamente.");
  }
  return typeof codigo === "string" && codigo.length > 0 ? codigo : null;
}

// Diz ao formulário se a pessoa já fez o teste (sem devolver o resultado).
export const verificarDiscAnterior = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        nome: z.string().trim().min(2).max(120),
        dataNascimento,
        email: z.string().trim().toLowerCase().max(254),
        telefone: z.string().max(20),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const codigo = await buscarCodigoDiscAnterior(getClientePublico(), data);
    return { jaRealizado: codigo !== null };
  });

// Link temporário para abrir a foto ou o currículo. Usa a sessão de quem pede: só a gestão consegue ler (regras do banco).
export const gerarLinkAnexo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ candidaturaId: z.string().uuid(), anexo: z.enum(["foto", "curriculo"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const leitor = context.supabase as unknown as SupabaseClient<any>;
    const { data: linha, error } = await leitor
      .from("candidaturas")
      .select("foto_caminho, curriculo_caminho")
      .eq("id", data.candidaturaId)
      .maybeSingle();
    const registro = linha as { foto_caminho: string | null; curriculo_caminho: string | null } | null;
    const caminho = data.anexo === "foto" ? registro?.foto_caminho : registro?.curriculo_caminho;
    if (error || !caminho) throw new Error("Arquivo não encontrado.");

    const bucket = data.anexo === "foto" ? BUCKET_FOTOS : BUCKET_CURRICULOS;
    const { data: assinado, error: erroAssinatura } = await leitor.storage.from(bucket).createSignedUrl(caminho, 300);
    if (erroAssinatura || !assinado) throw new Error("Não foi possível abrir o arquivo.");
    return { url: assinado.signedUrl as string };
  });

// Excluir a inscrição e os arquivos dela. Só o Desenvolvedor do Sistema: o banco confere pelo papel protegido.
// A linha sai primeiro; se a remoção dos arquivos falhar, o erro vai para o log e não desfaz a exclusão.
export const excluirInscricao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ candidaturaId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const cliente = context.supabase as unknown as SupabaseClient<any>;
    const { data: linha, error } = await cliente
      .from("candidaturas")
      .delete()
      .eq("id", data.candidaturaId)
      .select("foto_caminho, curriculo_caminho")
      .maybeSingle();
    if (error) {
      console.error("[inscricao] erro ao excluir a inscrição:", error);
      throw new Error("Não foi possível excluir a inscrição.");
    }
    if (!linha) throw new Error("Inscrição não encontrada ou sem permissão para excluir.");

    const registro = linha as { foto_caminho: string | null; curriculo_caminho: string | null };
    if (registro.foto_caminho) {
      const { error: erroFoto } = await cliente.storage.from(BUCKET_FOTOS).remove([registro.foto_caminho]);
      if (erroFoto) console.error("[inscricao] inscrição excluída, mas a foto não foi removida:", erroFoto);
    }
    if (registro.curriculo_caminho) {
      const { error: erroCurriculo } = await cliente.storage.from(BUCKET_CURRICULOS).remove([registro.curriculo_caminho]);
      if (erroCurriculo) console.error("[inscricao] inscrição excluída, mas o currículo não foi removido:", erroCurriculo);
    }
    return { ok: true as const };
  });
