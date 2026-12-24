import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Award, CheckCircle2, Circle, GraduationCap, PlayCircle, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { CertificadoDialog } from "@/components/academy/certificado";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { podeGerirAcademy, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { supabase } from "@/integrations/supabase/client";
import {
  comentarAula,
  emitirCertificado,
  excluirComentario,
  listarAulasConcluidas,
  listarComentarios,
  listarCursos,
  listarMeusCertificados,
  listarTentativasAprovadas,
  marcarAula,
  capaDoCurso,
  responderQuiz,
  textoDuracao,
  urlEmbedAula,
  type CertificadoAcademy,
  type CursoAcademy,
  type ModeloCertificado,
  type ResultadoQuiz,
} from "@/lib/academy";
import { cn } from "@/lib/utils";

// A tipagem gerada do banco ainda não inclui colaboradores_importados.
const db = supabase as unknown as SupabaseClient<any>;

// Cursos obrigatórios aparecem primeiro e em vermelho.
function obrigatorio(c: CursoAcademy) {
  return /pol[ií]tica da qualidade/i.test(c.titulo);
}

// Vitrine de cursos da Academy: um curso em destaque, os demais em cartões, e um modal grande para assistir
// (vídeos à esquerda, comentários da aula à direita).
export function CursosAcademy() {
  const { data: usuario } = useUsuarioLogado();
  const email = usuario?.email ?? "";
  const [cursoAbertoId, setCursoAbertoId] = useState<string | null>(null);

  const cursos = useQuery({ queryKey: ["academy-cursos"], queryFn: listarCursos });
  const concluidas = useQuery({
    queryKey: ["academy-progresso", email],
    queryFn: () => listarAulasConcluidas(email),
    enabled: Boolean(email),
  });
  const certificados = useQuery({
    queryKey: ["academy-certificados", email],
    queryFn: () => listarMeusCertificados(email),
    enabled: Boolean(email),
  });
  const visiveis = (cursos.data ?? []).filter((c) => c.publicado);
  const curso = visiveis.find((c) => c.id === cursoAbertoId) ?? null;
  const feitas = concluidas.data ?? new Set<string>();

  function progresso(c: CursoAcademy) {
    const total = c.aulas.length;
    const n = c.aulas.filter((a) => feitas.has(a.id)).length;
    return { total, n, percentual: total ? Math.round((n / total) * 100) : 0 };
  }

  function abrir(c: CursoAcademy) {
    setCursoAbertoId(c.id);
  }

  const ordenados = [...visiveis].sort((a, b) => Number(obrigatorio(b)) - Number(obrigatorio(a)));

  return (
    <section aria-labelledby="cursos-academy-titulo" className="mt-10 w-full">
      <h2
        id="cursos-academy-titulo"
        className="flex items-center gap-2 font-display text-2xl font-semibold text-white"
      >
        <GraduationCap className="size-6 text-brand" aria-hidden /> Cursos
      </h2>
      <p className="mt-1 text-sm text-white/80">
        Aprenda no seu ritmo e receba o certificado ao concluir.
      </p>

      {cursos.isPending ? (
        <p className="mt-6 text-sm text-white/80">Carregando...</p>
      ) : cursos.isError ? (
        <p className="mt-6 text-sm text-white/80">Nada no momento.</p>
      ) : ordenados.length === 0 ? (
        <p className="mt-6 text-sm text-white/80">Nenhum curso disponível no momento.</p>
      ) : (
        <>
          {ordenados.length > 0 ? (
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {ordenados.map((c) => {
                const concluido =
                  progresso(c).percentual === 100 ||
                  (certificados.data?.some((x) => x.cursoId === c.id) ?? false);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => abrir(c)}
                      className={cn(
                        "group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-panel text-left shadow-lg transition hover:-translate-y-0.5",
                        obrigatorio(c) && !concluido
                          ? "border-red-600 hover:border-red-500"
                          : "border-panel-active hover:border-brand/60",
                      )}
                    >
                      {concluido ? (
                        <span
                          aria-label="Concluído"
                          className="absolute right-0 top-0 z-10 flex size-28 items-start justify-end overflow-hidden"
                        >
                          <span className="absolute right-[-2.1rem] top-[1.6rem] w-40 rotate-45 bg-green-600 py-1 text-center text-xs font-bold uppercase tracking-wide text-white shadow-md">
                            Concluído
                          </span>
                        </span>
                      ) : null}
                      <div className="relative aspect-video bg-panel-active">
                        {capaDoCurso(c) ? (
                          <img
                            src={capaDoCurso(c) ?? ""}
                            alt=""
                            loading="lazy"
                            className="absolute inset-0 size-full object-cover"
                          />
                        ) : null}
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition group-hover:opacity-100">
                          <PlayCircle className="size-12 text-white" aria-hidden />
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col gap-2 p-4">
                        {obrigatorio(c) && !concluido ? (
                          <span className="inline-flex w-fit items-center rounded-full bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                            Obrigatório
                          </span>
                        ) : null}
                        {c.categoria ? (
                          <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-panel-text">
                            {c.categoria}
                          </span>
                        ) : null}
                        <h3 className="line-clamp-2 font-semibold text-white">{c.titulo}</h3>
                        <p className="text-xs text-white/70">
                          {c.aulas.length} {c.aulas.length === 1 ? "aula" : "aulas"}
                          {c.cargaHorariaMin ? ` · ${textoDuracao(c.cargaHorariaMin)}` : ""}
                        </p>
                        <div className="mt-auto pt-2">
                          <ProgressoBarra
                            percentual={progresso(c).percentual}
                            concluido={certificados.data?.some((x) => x.cursoId === c.id) ?? false}
                          />
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}

      <CursoAcademyDialog curso={curso} onFechar={() => setCursoAbertoId(null)} />
    </section>
  );
}

// Modal do curso (aulas, comentários, quiz e certificado). Abre a partir da vitrine e do card de onboarding.
// Fica montado no lugar onde é usado; `curso` nulo mantém o modal fechado.
export function CursoAcademyDialog({
  curso,
  onFechar,
}: {
  curso: CursoAcademy | null;
  onFechar: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: usuario } = useUsuarioLogado();
  const email = usuario?.email ?? "";
  const [aulaAtivaId, setAulaAtivaId] = useState<string | null>(null);
  const [certificado, setCertificado] = useState<{
    cert: CertificadoAcademy;
    modelo: ModeloCertificado | null;
  } | null>(null);

  const concluidas = useQuery({
    queryKey: ["academy-progresso", email],
    queryFn: () => listarAulasConcluidas(email),
    enabled: Boolean(email),
  });
  const certificados = useQuery({
    queryKey: ["academy-certificados", email],
    queryFn: () => listarMeusCertificados(email),
    enabled: Boolean(email),
  });
  const aprovados = useQuery({
    queryKey: ["academy-aprovados", email],
    queryFn: () => listarTentativasAprovadas(email),
    enabled: Boolean(email),
  });

  const feitas = concluidas.data ?? new Set<string>();
  const total = curso?.aulas.length ?? 0;
  const n = curso ? curso.aulas.filter((a) => feitas.has(a.id)).length : 0;
  const progressoCurso = { total, n, percentual: total ? Math.round((n / total) * 100) : 0 };
  // Sem aula escolhida, abre na primeira que falta (ou na primeira, se já estiver tudo feito).
  const aulaInicial = curso
    ? (curso.aulas.find((a) => !feitas.has(a.id)) ?? curso.aulas[0])
    : undefined;

  const marcar = useMutation({
    mutationFn: ({ aulaId, concluida }: { aulaId: string; concluida: boolean }) =>
      marcarAula(email, aulaId, concluida),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["academy-progresso"] }),
    onError: () => toast.error("Não foi possível salvar seu progresso."),
  });
  const quiz = useMutation({
    mutationFn: ({ cursoId, respostas }: { cursoId: string; respostas: Record<string, number> }) =>
      responderQuiz(cursoId, respostas),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["academy-aprovados"] }),
    onError: () => toast.error("Não foi possível enviar suas respostas."),
  });
  const emitir = useMutation({
    mutationFn: (cursoId: string) => emitirCertificado(cursoId),
    onSuccess: async (cert) => {
      await queryClient.invalidateQueries({ queryKey: ["academy-certificados"] });
      setCertificado({ cert, modelo: curso?.modeloCertificado ?? null });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Não foi possível emitir o certificado."),
  });

  return (
    <>
      <Dialog
        open={curso !== null}
        onOpenChange={(aberto) => {
          if (aberto) return;
          setAulaAtivaId(null);
          onFechar();
        }}
      >
        <DialogContent className="h-[100dvh] max-h-[100dvh] w-full max-w-none gap-0 overflow-hidden rounded-none border-0 bg-panel p-0 sm:h-[94dvh] sm:max-h-[94dvh] sm:w-[97vw] sm:max-w-[1600px] sm:rounded-lg 2xl:max-w-[1800px]">
          {curso ? (
            <>
              <DialogHeader className="shrink-0 border-b border-panel-active px-4 py-3 pr-12 sm:px-6 sm:py-4">
                <DialogTitle className="text-base leading-snug text-foreground sm:text-lg 2xl:text-xl">
                  {curso.titulo}
                </DialogTitle>
                {curso.instrutor ? (
                  <p className="text-xs text-white/70">Instrutor: {curso.instrutor}</p>
                ) : null}
              </DialogHeader>
              <CursoPlayer
                curso={curso}
                aulaAtivaId={aulaAtivaId ?? aulaInicial?.id ?? null}
                onAula={setAulaAtivaId}
                feitas={feitas}
                progresso={progressoCurso}
                certificado={certificados.data?.find((c) => c.cursoId === curso.id) ?? null}
                onMarcar={(aulaId, concluida) => marcar.mutate({ aulaId, concluida })}
                onEmitir={() => emitir.mutate(curso.id)}
                onVerCertificado={(cert) =>
                  setCertificado({ cert, modelo: curso.modeloCertificado })
                }
                emitindo={emitir.isPending}
                quizAprovado={aprovados.data?.has(curso.id) ?? false}
                onResponderQuiz={(respostas) => quiz.mutateAsync({ cursoId: curso.id, respostas })}
                enviandoQuiz={quiz.isPending}
                meuEmail={email}
                souModerador={podeGerirAcademy(usuario)}
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      <CertificadoDialog
        certificado={certificado?.cert ?? null}
        modelo={certificado?.modelo ?? null}
        onFechar={() => setCertificado(null)}
      />
    </>
  );
}

function ProgressoBarra({ percentual, concluido }: { percentual: number; concluido: boolean }) {
  return (
    <div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-brand"
          style={{ width: `${concluido ? 100 : percentual}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-white/70">
        {concluido ? "Concluído · certificado emitido" : `${percentual}% concluído`}
      </p>
    </div>
  );
}

function CursoPlayer({
  curso,
  aulaAtivaId,
  onAula,
  feitas,
  progresso,
  certificado,
  onMarcar,
  onEmitir,
  onVerCertificado,
  emitindo,
  quizAprovado,
  onResponderQuiz,
  enviandoQuiz,
  meuEmail,
  souModerador,
}: {
  curso: CursoAcademy;
  aulaAtivaId: string | null;
  onAula: (id: string) => void;
  feitas: Set<string>;
  progresso: { total: number; n: number; percentual: number };
  certificado: CertificadoAcademy | null;
  onMarcar: (aulaId: string, concluida: boolean) => void;
  onEmitir: () => void;
  onVerCertificado: (c: CertificadoAcademy) => void;
  emitindo: boolean;
  quizAprovado: boolean;
  onResponderQuiz: (respostas: Record<string, number>) => Promise<ResultadoQuiz>;
  enviandoQuiz: boolean;
  meuEmail: string;
  souModerador: boolean;
}) {
  const aula = curso.aulas.find((a) => a.id === aulaAtivaId) ?? curso.aulas[0];
  const aulasConcluidas = progresso.total > 0 && progresso.n === progresso.total;
  const temQuiz = curso.perguntas.length > 0;
  const completo = aulasConcluidas && (!temQuiz || quizAprovado);

  return (
    <div className="grid min-h-0 flex-1 overflow-y-auto xl:grid-cols-[minmax(0,1fr)_22rem] xl:overflow-hidden 2xl:grid-cols-[minmax(0,1fr)_26rem]">
      {/* Esquerda: vídeo, lista de aulas, certificado e quiz. */}
      <div className="p-4 sm:p-6 xl:min-h-0 xl:overflow-y-auto">
        {aula ? (
          <>
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              <iframe
                key={`${aula.fonte}-${aula.videoId}`}
                src={urlEmbedAula(aula)}
                title={aula.titulo}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="size-full"
              />
            </div>
            <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold text-white">{aula.titulo}</h3>
                {aula.descricao ? (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-white/80">{aula.descricao}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onMarcar(aula.id, !feitas.has(aula.id))}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition",
                  feitas.has(aula.id)
                    ? "border border-brand text-brand"
                    : "bg-brand text-slate-900 hover:brightness-110",
                )}
              >
                <CheckCircle2 className="size-4" aria-hidden />
                {feitas.has(aula.id) ? "Aula concluída" : "Marcar como concluída"}
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-white/80">Este curso ainda não tem aulas.</p>
        )}

        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <ol className="grid content-start gap-1">
            {curso.aulas.map((a, i) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onAula(a.id)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-panel-active/60",
                    a.id === aula?.id && "bg-panel-active",
                  )}
                >
                  {feitas.has(a.id) ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                  ) : (
                    <Circle className="mt-0.5 size-4 shrink-0 text-white/50" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1 text-white">
                    {i + 1}. {a.titulo}
                    {a.duracaoMin ? (
                      <span className="ml-2 text-xs text-white/60">
                        {textoDuracao(a.duracaoMin)}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <div className="h-fit rounded-xl border border-panel-active bg-background p-4">
            <p className="text-sm font-semibold text-white">
              {progresso.n} de {progresso.total} aulas · {progresso.percentual}%
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-brand"
                style={{ width: `${progresso.percentual}%` }}
              />
            </div>
            {certificado ? (
              <button
                type="button"
                onClick={() => onVerCertificado(certificado)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 hover:brightness-110"
              >
                <Award className="size-4" aria-hidden /> Ver meu certificado
              </button>
            ) : (
              <button
                type="button"
                disabled={!completo || emitindo}
                onClick={onEmitir}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Award className="size-4" aria-hidden />{" "}
                {emitindo ? "Emitindo..." : "Emitir certificado"}
              </button>
            )}
            {!completo && !certificado ? (
              <p className="mt-2 text-xs text-white/70">
                {temQuiz
                  ? "Conclua todas as aulas e seja aprovado no quiz para liberar o certificado."
                  : "Conclua todas as aulas para liberar o certificado."}
              </p>
            ) : null}
          </div>
        </div>

        {temQuiz ? (
          <QuizCurso
            curso={curso}
            liberado={aulasConcluidas}
            aprovado={quizAprovado}
            onResponder={onResponderQuiz}
            enviando={enviandoQuiz}
          />
        ) : null}
      </div>

      {/* Direita: comentários da aula em exibição. */}
      {aula ? (
        <ComentariosAula
          key={aula.id}
          aulaId={aula.id}
          tituloAula={aula.titulo}
          meuEmail={meuEmail}
          souModerador={souModerador}
        />
      ) : (
        <div />
      )}
    </div>
  );
}

function ComentariosAula({
  aulaId,
  tituloAula,
  meuEmail,
  souModerador,
}: {
  aulaId: string;
  tituloAula: string;
  meuEmail: string;
  souModerador: boolean;
}) {
  const queryClient = useQueryClient();
  const [texto, setTexto] = useState("");
  const comentarios = useQuery({
    queryKey: ["academy-comentarios", aulaId],
    queryFn: () => listarComentarios(aulaId),
  });
  const lista = comentarios.data ?? [];

  const emails = useMemo(
    () => Array.from(new Set(lista.map((c) => c.autorEmail.toLowerCase()))).sort(),
    [lista],
  );
  const pessoas = useQuery({
    queryKey: ["academy-comentarios-pessoas", emails],
    enabled: emails.length > 0,
    queryFn: async () => {
      const { data, error } = await db
        .from("colaboradores_importados")
        .select("email, nome, nome_completo, foto_url, cargo_visivel")
        .in("email", emails);
      if (error) throw error;
      return Object.fromEntries(
        ((data ?? []) as Record<string, string>[]).map((p) => [
          String(p["email"]).toLowerCase(),
          {
            nome: p["nome_completo"] || p["nome"] || "",
            fotoUrl: p["foto_url"] || null,
            cargoVisivel: p["cargo_visivel"] || "",
          },
        ]),
      ) as Record<string, { nome: string; fotoUrl: string | null; cargoVisivel: string }>;
    },
  });

  const enviar = useMutation({
    mutationFn: (mensagem: string) => comentarAula(aulaId, meuEmail, mensagem),
    onSuccess: async () => {
      setTexto("");
      await queryClient.invalidateQueries({ queryKey: ["academy-comentarios", aulaId] });
    },
    onError: () => toast.error("Não foi possível publicar o comentário."),
  });
  const apagar = useMutation({
    mutationFn: (id: string) => excluirComentario(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["academy-comentarios", aulaId] }),
    onError: () => toast.error("Não foi possível excluir o comentário."),
  });

  return (
    <aside className="flex min-h-[20rem] flex-col border-t border-panel-active bg-background xl:min-h-0 xl:border-l xl:border-t-0">
      <div className="border-b border-panel-active px-4 py-3">
        <h3 className="text-sm font-semibold text-white">Comentários ({lista.length})</h3>
        <p className="truncate text-xs text-white/60">{tituloAula}</p>
      </div>
      <ul className="min-h-[10rem] flex-1 space-y-4 overflow-y-auto p-4 xl:min-h-0">
        {comentarios.isPending ? (
          <li className="text-sm text-white/70">Carregando...</li>
        ) : lista.length === 0 ? (
          <li className="text-sm text-white/70">
            Nenhum comentário ainda. Seja a primeira pessoa a comentar!
          </li>
        ) : (
          lista.map((c) => {
            const pessoa = pessoas.data?.[c.autorEmail.toLowerCase()];
            const nome = pessoa?.nome || c.autorEmail;
            const podeApagar =
              souModerador || c.autorEmail.toLowerCase() === meuEmail.toLowerCase();
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar className="size-[50px] border-2 border-white">
                  {pessoa?.fotoUrl ? <AvatarImage src={pessoa.fotoUrl} alt={nome} /> : null}
                  <AvatarFallback className="bg-panel-active text-xs text-white">
                    {nome
                      .split(/[\s@.]+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">
                    {nome}{" "}
                    <span className="text-xs font-normal text-white/60">
                      {new Date(c.criadoEm).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                  </p>
                  {pessoa?.cargoVisivel ? (
                    <p className="text-xs font-semibold text-red-500">{pessoa.cargoVisivel}</p>
                  ) : null}
                  <p className="whitespace-pre-wrap break-words text-sm text-white/90">
                    {c.mensagem}
                  </p>
                </div>
                {podeApagar ? (
                  <button
                    type="button"
                    aria-label="Excluir comentário"
                    onClick={() => apagar.mutate(c.id)}
                    className="h-fit rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const mensagem = texto.trim();
          if (mensagem) enviar.mutate(mensagem);
        }}
        className="space-y-2 border-t border-panel-active p-4"
      >
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Escreva um comentário..."
          aria-label="Escreva um comentário"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={enviar.isPending || !texto.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden /> {enviar.isPending ? "Enviando..." : "Comentar"}
          </button>
        </div>
      </form>
    </aside>
  );
}

// Quiz de múltipla escolha. A correção é feita no banco, que também guarda cada tentativa.
function QuizCurso({
  curso,
  liberado,
  aprovado,
  onResponder,
  enviando,
}: {
  curso: CursoAcademy;
  liberado: boolean;
  aprovado: boolean;
  onResponder: (respostas: Record<string, number>) => Promise<ResultadoQuiz>;
  enviando: boolean;
}) {
  const [respostas, setRespostas] = useState<Record<string, number>>({});
  const [resultado, setResultado] = useState<ResultadoQuiz | null>(null);
  const respondeuTudo = curso.perguntas.every((p) => respostas[p.id] !== undefined);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    try {
      setResultado(await onResponder(respostas));
    } catch {
      // O aviso de erro já é mostrado pela mutação.
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-panel-active bg-panel p-5">
      <h2 className="font-display text-lg font-semibold text-white">Quiz do curso</h2>
      <p className="text-xs text-white/70">
        Acerte pelo menos {curso.notaMinima}% das perguntas para liberar o certificado.
      </p>
      {aprovado ? (
        <p className="mt-3 rounded-lg bg-emerald-900/60 px-3 py-2 text-sm font-semibold text-white">
          Você já foi aprovado neste quiz. 🎉
        </p>
      ) : null}
      {!liberado && !aprovado ? (
        <p className="mt-3 text-sm text-white/80">Conclua todas as aulas para liberar o quiz.</p>
      ) : (
        <form onSubmit={enviar} className="mt-4 grid gap-5">
          {curso.perguntas.map((p, i) => (
            <fieldset key={p.id} className="grid gap-2">
              <legend className="text-sm font-semibold text-white">
                {i + 1}. {p.enunciado}
              </legend>
              {p.opcoes.map((o, k) => (
                <label
                  key={k}
                  className="flex cursor-pointer items-start gap-2 text-sm text-white/90"
                >
                  <input
                    type="radio"
                    name={`pergunta-${p.id}`}
                    checked={respostas[p.id] === k}
                    onChange={() => setRespostas((r) => ({ ...r, [p.id]: k }))}
                    className="mt-0.5 size-4"
                  />
                  {o}
                </label>
              ))}
            </fieldset>
          ))}
          {resultado ? (
            <p
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-semibold",
                resultado.aprovado ? "bg-emerald-900/60 text-white" : "bg-red-900/50 text-white",
              )}
            >
              Você acertou {resultado.acertos} de {resultado.total}.{" "}
              {resultado.aprovado
                ? "Aprovado!"
                : `Nota mínima: ${resultado.notaMinima}%. Tente novamente.`}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={!respondeuTudo || enviando}
            className="justify-self-start rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-slate-900 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Enviando..." : aprovado ? "Refazer o quiz" : "Enviar respostas"}
          </button>
        </form>
      )}
    </section>
  );
}
