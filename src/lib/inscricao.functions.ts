import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getAdminFloww } from "@/lib/admin-floww.server";

const BUCKET_CURRICULOS = "curriculos-candidatos";
const BUCKET_FOTOS = "fotos-candidatos";
const LIMITE_CURRICULO_BYTES = 5 * 1024 * 1024;
const LIMITE_FOTO_BYTES = 2 * 1024 * 1024;
const EXTENSAO_CURRICULO: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};
const EXTENSAO_FOTO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Linha da vaga como vem do banco (a tipagem gerada ainda não traz as colunas usadas aqui).
type LinhaVaga = {
  id: string;
  titulo: string;
  setor: string;
  status: string;
  inscricoes_abertas: boolean;
  detalhes: Record<string, unknown> | null;
};

// Vaga recebe inscrição só quando está ativa, com inscrições abertas e não é confidencial.
export function vagaAceitaInscricao(vaga: Pick<LinhaVaga, "status" | "detalhes" | "inscricoes_abertas">) {
  return vaga.status === "ativa" && vaga.inscricoes_abertas === true && vaga.detalhes?.["confidencial"] !== true;
}

function texto(valor: unknown) {
  return typeof valor === "string" ? valor : "";
}

function lista(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((item): item is string => typeof item === "string") : [];
}

async function buscarVagaPorId(id: string): Promise<LinhaVaga | null> {
  const admin = getAdminFloww() as unknown as SupabaseClient<any>;
  const { data, error } = await admin
    .from("vagas")
    .select("id, titulo, setor, status, inscricoes_abertas, detalhes")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a vaga. Tente novamente.");
  return (data as LinhaVaga | null) ?? null;
}

// Dados da vaga que podem aparecer na página pública. Salário, DISC, prioridade, centro de custo,
// observações, e-mail do gestor e anexos ficam de fora de propósito.
export const buscarVagaParaInscricao = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ vagaId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const vaga = await buscarVagaPorId(data.vagaId);
    if (!vaga || !vagaAceitaInscricao(vaga)) return null;
    const detalhes = vaga.detalhes ?? {};
    return {
      id: vaga.id,
      titulo: vaga.titulo,
      setor: vaga.setor,
      local: texto(detalhes["local"]),
      modalidade: texto(detalhes["modalidade"]),
      contrato: texto(detalhes["contrato"]),
      jornada: texto(detalhes["jornada"]),
      responsabilidades: texto(detalhes["atividades"]),
      escolaridade: texto(detalhes["escolaridade"]),
      experiencia: texto(detalhes["experiencia"]),
      hardSkills: lista(detalhes["hardSkills"]),
      softSkills: lista(detalhes["habilidades"]),
      requisitosObrigatorios: texto(detalhes["obrigatorios"]),
      requisitosDesejaveis: texto(detalhes["desejaveis"]),
    };
  });

// Data no formato AAAA-MM-DD, entre 1900 e hoje.
const dataNascimento = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de nascimento.")
  .refine((valor) => valor >= "1900-01-01" && valor <= new Date().toISOString().slice(0, 10), "Data de nascimento inválida.");

// Envio público: qualquer pessoa com o link pode se inscrever, sem login.
export const enviarInscricao = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        vagaId: z.string().uuid(),
        nome: z.string().trim().min(2, "Informe seu nome completo.").max(120),
        dataNascimento,
        consentimento: z.literal(true, { errorMap: () => ({ message: "É preciso aceitar o tratamento dos dados." }) }),
        foto: z.object({
          tipo: z.enum(["image/jpeg", "image/png", "image/webp"], { errorMap: () => ({ message: "A foto deve ser JPG, PNG ou WebP." }) }),
          base64: z.string().min(1).max(Math.ceil((LIMITE_FOTO_BYTES * 4) / 3) + 4),
        }),
        curriculo: z
          .object({
            tipo: z.enum(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
            base64: z.string().min(1).max(Math.ceil((LIMITE_CURRICULO_BYTES * 4) / 3) + 4),
          })
          .nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const vaga = await buscarVagaPorId(data.vagaId);
    if (!vaga || !vagaAceitaInscricao(vaga)) {
      throw new Error("Esta vaga não está recebendo inscrições.");
    }

    const bytesFoto = Buffer.from(data.foto.base64, "base64");
    if (bytesFoto.length === 0 || bytesFoto.length > LIMITE_FOTO_BYTES) {
      throw new Error("A foto deve ter no máximo 2 MB.");
    }

    const admin = getAdminFloww() as unknown as SupabaseClient<any>;
    const id = crypto.randomUUID();
    const enviados: { bucket: string; caminho: string }[] = [];

    try {
      const caminhoFoto = `${vaga.id}/${id}.${EXTENSAO_FOTO[data.foto.tipo]}`;
      const { error: erroFoto } = await admin.storage
        .from(BUCKET_FOTOS)
        .upload(caminhoFoto, bytesFoto, { contentType: data.foto.tipo, upsert: false });
      if (erroFoto) throw new Error("Não foi possível enviar a foto. Tente novamente.");
      enviados.push({ bucket: BUCKET_FOTOS, caminho: caminhoFoto });

      let caminhoCurriculo: string | null = null;
      if (data.curriculo) {
        const bytes = Buffer.from(data.curriculo.base64, "base64");
        if (bytes.length === 0 || bytes.length > LIMITE_CURRICULO_BYTES) {
          throw new Error("O currículo deve ter no máximo 5 MB.");
        }
        caminhoCurriculo = `${vaga.id}/${id}.${EXTENSAO_CURRICULO[data.curriculo.tipo]}`;
        const { error: erroCurriculo } = await admin.storage
          .from(BUCKET_CURRICULOS)
          .upload(caminhoCurriculo, bytes, { contentType: data.curriculo.tipo, upsert: false });
        if (erroCurriculo) throw new Error("Não foi possível enviar o currículo. Tente novamente.");
        enviados.push({ bucket: BUCKET_CURRICULOS, caminho: caminhoCurriculo });
      }

      const { error } = await admin.from("candidaturas").insert({
        id,
        vaga_id: vaga.id,
        nome: data.nome,
        data_nascimento: data.dataNascimento,
        foto_caminho: caminhoFoto,
        curriculo_caminho: caminhoCurriculo,
        consentimento_lgpd: true,
      });
      if (error) throw new Error("Não foi possível enviar a inscrição. Tente novamente.");
    } catch (erro) {
      // Se qualquer etapa falhar, não deixa arquivos órfãos no armazenamento.
      for (const arquivo of enviados) {
        await admin.storage.from(arquivo.bucket).remove([arquivo.caminho]);
      }
      throw erro;
    }

    return { ok: true as const };
  });

// Link temporário para abrir a foto ou o currículo. Só funciona para quem consegue ler a candidatura (RLS da gestão).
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
    const admin = getAdminFloww() as unknown as SupabaseClient<any>;
    const { data: assinado, error: erroAssinatura } = await admin.storage.from(bucket).createSignedUrl(caminho, 300);
    if (erroAssinatura || !assinado) throw new Error("Não foi possível abrir o arquivo.");
    return { url: assinado.signedUrl as string };
  });
