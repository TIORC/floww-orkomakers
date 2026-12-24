import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

// As tabelas da Academy ainda não constam na tipagem gerada do banco.
const db = supabase as unknown as SupabaseClient<any>;

// De onde vem o vídeo da aula: YouTube ou Google Drive.
export type FonteAula = "youtube" | "drive";

export type AulaAcademy = {
  id: string;
  titulo: string;
  descricao: string;
  fonte: FonteAula;
  // Código do vídeo na fonte: ID do YouTube ou ID do arquivo no Drive.
  videoId: string;
  duracaoMin: number;
  ordem: number;
};

export type PerguntaAcademy = { id: string; enunciado: string; opcoes: string[]; ordem: number };

export type ResultadoQuiz = {
  acertos: number;
  total: number;
  aprovado: boolean;
  notaMinima: number;
};

// Modelo visual do certificado de um curso. Sem modelo, vale o certificado padrão.
export type ModeloCertificado = {
  estilo: "iso";
  subtitulo: string;
  temas: string;
  assinanteNome: string;
  assinanteCargo: string;
  assinaturaUrl: string;
};

export const MODELO_ISO_PADRAO: ModeloCertificado = {
  estilo: "iso",
  subtitulo: "Inscrição Aberta",
  temas:
    "O que ISO; Princípios da qualidade; Requisitos e suas particularidades; 4. Contexto da Organização; 5. Liderança; 6 Planejamento; 7 apoio; 8 Operação ; 9 Avaliação de Desempenho; 10 Melhorias; Declarações Institucionais Orcoma Contabilidade; Politica da qualidade Orcoma;",
  assinanteNome: "Olandson de Jesus",
  assinanteCargo: "Gestor de Qualidade Orcoma",
  assinaturaUrl: "",
};

function lerModelo(v: unknown): ModeloCertificado | null {
  if (!v || typeof v !== "object") return null;
  const m = v as Record<string, unknown>;
  if (m["estilo"] !== "iso") return null;
  const t = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : "");
  return {
    estilo: "iso",
    subtitulo: t("subtitulo"),
    temas: t("temas"),
    assinanteNome: t("assinanteNome"),
    assinanteCargo: t("assinanteCargo"),
    assinaturaUrl: t("assinaturaUrl"),
  };
}

export type CursoAcademy = {
  modeloCertificado: ModeloCertificado | null;
  id: string;
  titulo: string;
  descricao: string;
  categoria: string;
  instrutor: string;
  cargaHorariaMin: number;
  publicado: boolean;
  capaUrl: string;
  notaMinima: number;
  aulas: AulaAcademy[];
  perguntas: PerguntaAcademy[];
};

export type CertificadoAcademy = {
  id: string;
  cursoId: string;
  nome: string;
  cursoTitulo: string;
  cargaHorariaMin: number;
  codigo: string;
  emitidoEm: string;
};

// Aceita links do YouTube (watch, youtu.be, embed, shorts) ou o próprio código de 11 caracteres.
export function extrairYoutubeId(entrada: string): string | null {
  const texto = entrada.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(texto)) return texto;
  try {
    const url = new URL(texto);
    const host = url.hostname.replace(/^www\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? null;
    else if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      id = url.searchParams.get("v");
      if (!id) {
        const partes = url.pathname.split("/").filter(Boolean);
        if (["embed", "shorts", "live", "v"].includes(partes[0] ?? "")) id = partes[1] ?? null;
      }
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// Aceita o ID do arquivo de vídeo a partir de links do Google Drive (/file/d/ID, open?id=ID, uc?id=ID).
export function extrairDriveId(entrada: string): string | null {
  try {
    const url = new URL(entrada.trim());
    if (url.hostname.replace(/^www\./, "") !== "drive.google.com") return null;
    const partes = url.pathname.split("/").filter(Boolean);
    let id: string | null = null;
    if (partes[0] === "file" && partes[1] === "d") id = partes[2] ?? null;
    else if (partes[0] === "open" || partes[0] === "uc") id = url.searchParams.get("id");
    return id && /^[A-Za-z0-9_-]{10,128}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// Aceita um link do YouTube ou do Google Drive. Retorna null se não for nenhum dos dois.
export function extrairVideo(entrada: string): { fonte: FonteAula; videoId: string } | null {
  const youtubeId = extrairYoutubeId(entrada);
  if (youtubeId) return { fonte: "youtube", videoId: youtubeId };
  const driveId = extrairDriveId(entrada);
  return driveId ? { fonte: "drive", videoId: driveId } : null;
}

// Endereço usado no iframe do player.
export function urlEmbedAula(aula: Pick<AulaAcademy, "fonte" | "videoId">): string {
  return aula.fonte === "drive"
    ? `https://drive.google.com/file/d/${aula.videoId}/preview`
    : `https://www.youtube-nocookie.com/embed/${aula.videoId}?rel=0`;
}

// Link que o editor mostra para a aula existente.
export function linkEdicaoAula(aula: Pick<AulaAcademy, "fonte" | "videoId">): string {
  return aula.fonte === "drive"
    ? `https://drive.google.com/file/d/${aula.videoId}/view`
    : `https://www.youtube.com/watch?v=${aula.videoId}`;
}

// Capa do curso: a imagem enviada ou, sem ela, a miniatura do YouTube da primeira aula.
// Vídeos do Drive não têm miniatura pública, então sem capa enviada não há imagem.
export function capaDoCurso(c: Pick<CursoAcademy, "capaUrl" | "aulas">): string | null {
  const primeira = c.aulas[0];
  if (c.capaUrl) return c.capaUrl;
  return primeira?.fonte === "youtube" ? miniaturaYoutube(primeira.videoId) : null;
}

export function miniaturaYoutube(youtubeId: string) {
  return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
}

export function textoDuracao(minutos: number) {
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}

type Linha = Record<string, any>;

function lerCurso(c: Linha): CursoAcademy {
  return {
    id: c["id"],
    titulo: c["titulo"],
    descricao: c["descricao"] ?? "",
    categoria: c["categoria"] ?? "",
    instrutor: c["instrutor"] ?? "",
    cargaHorariaMin: Number(c["carga_horaria_min"] ?? 0),
    publicado: Boolean(c["publicado"]),
    notaMinima: Number(c["nota_minima"] ?? 70),
    capaUrl: c["capa_url"] ?? "",
    modeloCertificado: lerModelo(c["certificado_modelo"]),
    perguntas: ((c["academy_perguntas"] ?? []) as Linha[])
      .map((p) => ({
        id: p["id"],
        enunciado: p["enunciado"],
        opcoes: ((p["opcoes"] ?? []) as unknown[]).map(String),
        ordem: Number(p["ordem"] ?? 0),
      }))
      .sort((x, y) => x.ordem - y.ordem),
    aulas: ((c["academy_aulas"] ?? []) as Linha[])
      .map((a) => ({
        id: a["id"],
        titulo: a["titulo"],
        descricao: a["descricao"] ?? "",
        fonte: (a["fonte"] === "drive" ? "drive" : "youtube") as FonteAula,
        videoId: (a["fonte"] === "drive" ? a["drive_id"] : a["youtube_id"]) ?? "",
        duracaoMin: Number(a["duracao_min"] ?? 0),
        ordem: Number(a["ordem"] ?? 0),
      }))
      .sort((x, y) => x.ordem - y.ordem),
  };
}

// Cursos que a pessoa enxerga: os publicados (e todos, para quem gere a Academy).
export async function listarCursos(): Promise<CursoAcademy[]> {
  const { data, error } = await db
    .from("academy_cursos")
    .select(
      "id, titulo, descricao, categoria, instrutor, carga_horaria_min, publicado, nota_minima, capa_url, certificado_modelo, criado_em, academy_aulas(id, titulo, descricao, fonte, youtube_id, drive_id, duracao_min, ordem), academy_perguntas(id, enunciado, opcoes, ordem)",
    )
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Linha[]).map(lerCurso);
}

export type DadosCurso = Omit<CursoAcademy, "id" | "aulas" | "perguntas"> & {
  aulas: {
    id: string | null;
    titulo: string;
    descricao: string;
    fonte: FonteAula;
    videoId: string;
    duracaoMin: number;
  }[];
  perguntas: { enunciado: string; opcoes: string[]; correta: number }[];
};

// Respostas certas de cada pergunta (só quem gere a Academy consegue ler).
export async function listarGabaritos(perguntaIds: string[]): Promise<Record<string, number>> {
  if (perguntaIds.length === 0) return {};
  const { data, error } = await db
    .from("academy_gabaritos")
    .select("pergunta_id, correta")
    .in("pergunta_id", perguntaIds);
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as Linha[]).map((g) => [g["pergunta_id"] as string, Number(g["correta"])]),
  );
}

// Salva o curso. As aulas mantidas são atualizadas (com progresso e comentários intactos); as removidas somem.
export async function salvarCurso(id: string | null, curso: DadosCurso) {
  const campos = {
    titulo: curso.titulo,
    descricao: curso.descricao,
    categoria: curso.categoria,
    instrutor: curso.instrutor,
    carga_horaria_min: curso.cargaHorariaMin,
    publicado: curso.publicado,
    nota_minima: curso.notaMinima,
    capa_url: curso.capaUrl,
    certificado_modelo: curso.modeloCertificado,
  };
  let cursoId = id;
  if (cursoId) {
    const { error } = await db.from("academy_cursos").update(campos).eq("id", cursoId);
    if (error) throw error;
    // Aulas removidas da lista saem do ar (com comentários e progresso). As mantidas são só atualizadas.
    const mantidas = curso.aulas.map((a) => a.id).filter((x): x is string => x !== null);
    const { data: existentes, error: erroLer } = await db
      .from("academy_aulas")
      .select("id")
      .eq("curso_id", cursoId);
    if (erroLer) throw erroLer;
    const remover = ((existentes ?? []) as Linha[])
      .map((e) => e["id"] as string)
      .filter((x) => !mantidas.includes(x));
    if (remover.length > 0) {
      const { error: erroApagar } = await db.from("academy_aulas").delete().in("id", remover);
      if (erroApagar) throw erroApagar;
    }
    const { error: erroApagarPerguntas } = await db
      .from("academy_perguntas")
      .delete()
      .eq("curso_id", cursoId);
    if (erroApagarPerguntas) throw erroApagarPerguntas;
  } else {
    const { data, error } = await db.from("academy_cursos").insert(campos).select("id").single();
    if (error) throw error;
    cursoId = data.id as string;
  }
  for (const [i, a] of curso.aulas.entries()) {
    const campos = {
      curso_id: cursoId,
      titulo: a.titulo,
      descricao: a.descricao,
      fonte: a.fonte,
      youtube_id: a.fonte === "youtube" ? a.videoId : null,
      drive_id: a.fonte === "drive" ? a.videoId : null,
      duracao_min: a.duracaoMin,
      ordem: i,
    };
    const { error } = a.id
      ? await db.from("academy_aulas").update(campos).eq("id", a.id)
      : await db.from("academy_aulas").insert(campos);
    if (error) throw error;
  }
  await gravarPerguntas(cursoId as string, curso.perguntas);
}

async function gravarPerguntas(cursoId: string, perguntas: DadosCurso["perguntas"]) {
  for (const [i, p] of perguntas.entries()) {
    const { data, error } = await db
      .from("academy_perguntas")
      .insert({ curso_id: cursoId, enunciado: p.enunciado, opcoes: p.opcoes, ordem: i })
      .select("id")
      .single();
    if (error) throw error;
    const { error: erroGabarito } = await db
      .from("academy_gabaritos")
      .insert({ pergunta_id: data.id, correta: p.correta });
    if (erroGabarito) throw erroGabarito;
  }
}

export async function alternarPublicacao(id: string, publicado: boolean) {
  const { error } = await db.from("academy_cursos").update({ publicado }).eq("id", id);
  if (error) throw error;
}

export async function excluirCurso(id: string) {
  const { error } = await db.from("academy_cursos").delete().eq("id", id);
  if (error) throw error;
}

export async function listarTentativasAprovadas(email: string): Promise<Set<string>> {
  const { data, error } = await db
    .from("academy_tentativas")
    .select("curso_id")
    .ilike("colaborador_email", email)
    .eq("aprovado", true);
  if (error) throw error;
  return new Set(((data ?? []) as Linha[]).map((l) => l["curso_id"] as string));
}

export async function responderQuiz(
  cursoId: string,
  respostas: Record<string, number>,
): Promise<ResultadoQuiz> {
  const { data, error } = await db.rpc("responder_quiz_academy", {
    p_curso_id: cursoId,
    p_respostas: respostas,
  });
  if (error) throw error;
  const r = data as Linha;
  return {
    acertos: r["acertos"],
    total: r["total"],
    aprovado: Boolean(r["aprovado"]),
    notaMinima: r["nota_minima"],
  };
}

export async function listarAulasConcluidas(email: string): Promise<Set<string>> {
  const { data, error } = await db
    .from("academy_progresso")
    .select("aula_id")
    .ilike("colaborador_email", email);
  if (error) throw error;
  return new Set(((data ?? []) as Linha[]).map((l) => l["aula_id"] as string));
}

export async function marcarAula(email: string, aulaId: string, concluida: boolean) {
  const { error } = concluida
    ? await db.from("academy_progresso").upsert({ aula_id: aulaId, colaborador_email: email })
    : await db
        .from("academy_progresso")
        .delete()
        .eq("aula_id", aulaId)
        .ilike("colaborador_email", email);
  if (error) throw error;
}

function lerCertificado(c: Linha): CertificadoAcademy {
  return {
    id: c["id"],
    cursoId: c["curso_id"],
    nome: c["nome"],
    cursoTitulo: c["curso_titulo"],
    cargaHorariaMin: Number(c["carga_horaria_min"] ?? 0),
    codigo: c["codigo"],
    emitidoEm: c["emitido_em"],
  };
}

export async function listarMeusCertificados(email: string): Promise<CertificadoAcademy[]> {
  const { data, error } = await db
    .from("academy_certificados")
    .select("*")
    .ilike("colaborador_email", email);
  if (error) throw error;
  return ((data ?? []) as Linha[]).map(lerCertificado);
}

export async function emitirCertificado(cursoId: string): Promise<CertificadoAcademy> {
  const { data, error } = await db.rpc("emitir_certificado_academy", { p_curso_id: cursoId });
  if (error) throw error;
  return lerCertificado(data as Linha);
}

export type ComentarioAula = { id: string; autorEmail: string; mensagem: string; criadoEm: string };

export async function listarComentarios(aulaId: string): Promise<ComentarioAula[]> {
  const { data, error } = await db
    .from("academy_comentarios")
    .select("id, autor_email, mensagem, criado_em")
    .eq("aula_id", aulaId)
    .order("criado_em", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as Linha[]).map((c) => ({
    id: c["id"],
    autorEmail: c["autor_email"],
    mensagem: c["mensagem"],
    criadoEm: c["criado_em"],
  }));
}

export async function comentarAula(aulaId: string, email: string, mensagem: string) {
  const { error } = await db
    .from("academy_comentarios")
    .insert({ aula_id: aulaId, autor_email: email, mensagem });
  if (error) throw error;
}

export async function excluirComentario(id: string) {
  const { error } = await db.from("academy_comentarios").delete().eq("id", id);
  if (error) throw error;
}
