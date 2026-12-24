import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { FolhaCertificado } from "@/components/academy/certificado";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { podeGerirAcademy, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import {
  alternarPublicacao,
  excluirCurso,
  extrairVideo,
  linkEdicaoAula,
  listarCursos,
  capaDoCurso,
  miniaturaYoutube,
  listarGabaritos,
  salvarCurso,
  textoDuracao,
  MODELO_ISO_PADRAO,
  type CursoAcademy,
  type ModeloCertificado,
} from "@/lib/academy";

export const Route = createFileRoute("/gestao-academy")({
  head: () => ({ meta: [{ title: "Gestão Academy — Orcoma Orkomakers" }] }),
  component: GestaoAcademyPage,
});

// `id` guarda a aula já salva: editar o curso mantém a aula (e os comentários dela).
type AulaForm = {
  id: string | null;
  titulo: string;
  descricao: string;
  link: string;
  duracaoMin: string;
};
type PerguntaForm = { enunciado: string; opcoes: string[]; correta: number };
type CursoForm = {
  modelo: ModeloCertificado | null;
  capaUrl: string;
  notaMinima: string;
  perguntas: PerguntaForm[];
  titulo: string;
  descricao: string;
  categoria: string;
  instrutor: string;
  cargaHorariaMin: string;
  publicado: boolean;
  aulas: AulaForm[];
};

const PERGUNTA_VAZIA: PerguntaForm = { enunciado: "", opcoes: ["", ""], correta: 0 };
const AULA_VAZIA: AulaForm = { id: null, titulo: "", descricao: "", link: "", duracaoMin: "" };
const CURSO_VAZIO: CursoForm = {
  modelo: null,
  titulo: "",
  descricao: "",
  categoria: "",
  instrutor: "",
  cargaHorariaMin: "",
  capaUrl: "",
  publicado: false,
  notaMinima: "70",
  perguntas: [],
  aulas: [{ ...AULA_VAZIA }],
};

function formDoCurso(c: CursoAcademy, gabaritos: Record<string, number>): CursoForm {
  return {
    modelo: c.modeloCertificado,
    titulo: c.titulo,
    descricao: c.descricao,
    categoria: c.categoria,
    instrutor: c.instrutor,
    cargaHorariaMin: c.cargaHorariaMin ? String(c.cargaHorariaMin) : "",
    capaUrl: c.capaUrl,
    publicado: c.publicado,
    notaMinima: String(c.notaMinima),
    perguntas: c.perguntas.map((p) => ({
      enunciado: p.enunciado,
      opcoes: p.opcoes,
      correta: gabaritos[p.id] ?? 0,
    })),
    aulas: c.aulas.map((a) => ({
      id: a.id,
      titulo: a.titulo,
      descricao: a.descricao,
      link: linkEdicaoAula(a),
      duracaoMin: a.duracaoMin ? String(a.duracaoMin) : "",
    })),
  };
}

function GestaoAcademyPage() {
  const queryClient = useQueryClient();
  const { data: usuario, isPending: carregandoUsuario } = useUsuarioLogado();
  const permitido = podeGerirAcademy(usuario);
  const cursos = useQuery({
    queryKey: ["academy-cursos"],
    queryFn: listarCursos,
    enabled: permitido,
  });
  const [editando, setEditando] = useState<{ id: string | null; form: CursoForm } | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function recarregar() {
    await queryClient.invalidateQueries({ queryKey: ["academy-cursos"] });
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!editando) return;
    const { form } = editando;
    const aulas = [];
    for (const [i, a] of form.aulas.entries()) {
      const video = extrairVideo(a.link);
      if (!video) {
        toast.error(`Aula ${i + 1}: use um link do YouTube ou do Google Drive.`);
        return;
      }
      aulas.push({
        id: a.id,
        titulo: a.titulo.trim(),
        descricao: a.descricao.trim(),
        fonte: video.fonte,
        videoId: video.videoId,
        duracaoMin: Number(a.duracaoMin) || 0,
      });
    }
    const perguntas = [];
    for (const [i, p] of form.perguntas.entries()) {
      const opcoes = p.opcoes.map((o) => o.trim());
      if (opcoes.length < 2 || opcoes.some((o) => !o)) {
        toast.error(`Pergunta ${i + 1}: preencha todas as alternativas (mínimo 2).`);
        return;
      }
      perguntas.push({
        enunciado: p.enunciado.trim(),
        opcoes,
        correta: Math.min(p.correta, opcoes.length - 1),
      });
    }
    const notaMinima = Math.min(100, Math.max(0, Number(form.notaMinima) || 0));
    if (form.publicado && aulas.length === 0) {
      toast.error("Adicione ao menos uma aula para publicar o curso.");
      return;
    }
    setSalvando(true);
    try {
      await salvarCurso(editando.id, {
        titulo: form.titulo.trim(),
        descricao: form.descricao.trim(),
        categoria: form.categoria.trim(),
        instrutor: form.instrutor.trim(),
        cargaHorariaMin: Number(form.cargaHorariaMin) || 0,
        capaUrl: form.capaUrl,
        modeloCertificado: form.modelo,
        publicado: form.publicado,
        notaMinima,
        aulas,
        perguntas,
      });
      toast.success("Curso salvo.");
      setEditando(null);
      await recarregar();
    } catch {
      toast.error("Não foi possível salvar o curso.");
    } finally {
      setSalvando(false);
    }
  }

  async function abrirEdicao(c: CursoAcademy) {
    try {
      const gabaritos = await listarGabaritos(c.perguntas.map((p) => p.id));
      setEditando({ id: c.id, form: formDoCurso(c, gabaritos) });
    } catch {
      toast.error("Não foi possível abrir o curso.");
    }
  }
  function mudarPergunta(i: number, parte: Partial<PerguntaForm>) {
    setEditando((e) =>
      e
        ? {
            ...e,
            form: {
              ...e.form,
              perguntas: e.form.perguntas.map((p, j) => (j === i ? { ...p, ...parte } : p)),
            },
          }
        : e,
    );
  }

  async function publicar(c: CursoAcademy) {
    try {
      await alternarPublicacao(c.id, !c.publicado);
      await recarregar();
    } catch {
      toast.error("Não foi possível alterar a publicação.");
    }
  }

  async function excluir(c: CursoAcademy) {
    if (
      !window.confirm(
        `Excluir o curso "${c.titulo}"? O progresso e os certificados dele também serão apagados.`,
      )
    )
      return;
    try {
      await excluirCurso(c.id);
      await recarregar();
    } catch {
      toast.error("Não foi possível excluir o curso.");
    }
  }

  function mudarForm(parte: Partial<CursoForm>) {
    setEditando((e) => (e ? { ...e, form: { ...e.form, ...parte } } : e));
  }
  function mudarAula(i: number, parte: Partial<AulaForm>) {
    setEditando((e) =>
      e
        ? {
            ...e,
            form: {
              ...e.form,
              aulas: e.form.aulas.map((a, j) => (j === i ? { ...a, ...parte } : a)),
            },
          }
        : e,
    );
  }
  function moverAula(i: number, delta: number) {
    setEditando((e) => {
      if (!e) return e;
      const aulas = [...e.form.aulas];
      const j = i + delta;
      if (j < 0 || j >= aulas.length) return e;
      [aulas[i], aulas[j]] = [aulas[j]!, aulas[i]!];
      return { ...e, form: { ...e.form, aulas } };
    });
  }

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="rounded-2xl border border-panel-active bg-panel p-6 sm:p-8">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-semibold text-white">Gestão Academy</h1>
              <p className="mt-2 max-w-2xl text-sm text-white/80">
                Cadastre cursos com aulas em vídeo do YouTube ou do Google Drive. No YouTube, use
                vídeos "não listados". No Drive, compartilhe o arquivo com quem deve assistir.
              </p>
            </div>
            {permitido ? (
              <Button
                onClick={() =>
                  setEditando({ id: null, form: { ...CURSO_VAZIO, aulas: [{ ...AULA_VAZIA }] } })
                }
                className="bg-brand text-slate-900 hover:bg-brand/90"
              >
                <Plus className="mr-2 size-4" /> Novo curso
              </Button>
            ) : null}
          </header>

          {carregandoUsuario ? (
            <p className="mt-6 text-sm text-white/80">Carregando...</p>
          ) : !permitido ? (
            <p className="mt-6 text-sm text-white/80">
              Você não tem permissão para gerenciar a Academy.
            </p>
          ) : cursos.isPending ? (
            <p className="mt-6 text-sm text-white/80">Carregando...</p>
          ) : cursos.isError ? (
            <p className="mt-6 text-sm text-red-400">Não foi possível carregar os cursos.</p>
          ) : (cursos.data ?? []).length === 0 ? (
            <p className="mt-6 text-sm text-white/80">
              Nenhum curso cadastrado. Clique em "Novo curso" para começar.
            </p>
          ) : (
            <ul className="mt-6 grid gap-3">
              {(cursos.data ?? []).map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center gap-4 rounded-xl border border-panel-active bg-background p-4"
                >
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-panel-active">
                    {capaDoCurso(c) ? (
                      <img src={capaDoCurso(c) ?? ""} alt="" className="size-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold text-white">{c.titulo}</h2>
                    <p className="text-xs text-white/70">
                      {c.categoria ? `${c.categoria} · ` : ""}
                      {c.aulas.length} {c.aulas.length === 1 ? "aula" : "aulas"}
                      {c.cargaHorariaMin ? ` · ${textoDuracao(c.cargaHorariaMin)}` : ""}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${c.publicado ? "bg-emerald-800 text-white" : "bg-muted text-muted-foreground"}`}
                    >
                      {c.publicado ? "Publicado" : "Rascunho"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={c.publicado ? "Despublicar" : "Publicar"}
                      title={c.publicado ? "Despublicar" : "Publicar"}
                      onClick={() => publicar(c)}
                      className="rounded-md p-2 text-white/80 hover:bg-white/10"
                    >
                      {c.publicado ? (
                        <EyeOff className="size-4" aria-hidden />
                      ) : (
                        <Eye className="size-4" aria-hidden />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Editar"
                      onClick={() => abrirEdicao(c)}
                      className="rounded-md p-2 text-white/80 hover:bg-white/10"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir"
                      onClick={() => excluir(c)}
                      className="rounded-md p-2 text-white/80 hover:bg-white/10"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <Dialog open={editando !== null} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="max-h-[94vh] w-[96vw] max-w-[1400px] overflow-y-auto border-panel-active bg-panel sm:max-w-[1400px]">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {editando?.id ? "Editar curso" : "Novo curso"}
            </DialogTitle>
          </DialogHeader>
          {editando ? (
            <form className="grid gap-4" onSubmit={salvar}>
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                Título
                <Input
                  required
                  maxLength={200}
                  value={editando.form.titulo}
                  onChange={(e) => mudarForm({ titulo: e.target.value })}
                />
              </label>
              <CampoCapa
                url={editando.form.capaUrl}
                primeiraAula={extrairVideo(editando.form.aulas[0]?.link ?? "")}
                onMudar={(url) => mudarForm({ capaUrl: url })}
              />
              <EditorCertificado
                modelo={editando.form.modelo}
                titulo={editando.form.titulo}
                cargaHorariaMin={Number(editando.form.cargaHorariaMin) || 0}
                onMudar={(modelo) => mudarForm({ modelo })}
              />
              <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                Descrição
                <Textarea
                  rows={3}
                  value={editando.form.descricao}
                  onChange={(e) => mudarForm({ descricao: e.target.value })}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                  Categoria
                  <Input
                    value={editando.form.categoria}
                    onChange={(e) => mudarForm({ categoria: e.target.value })}
                    placeholder="Ex.: Integração"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                  Instrutor
                  <Input
                    value={editando.form.instrutor}
                    onChange={(e) => mudarForm({ instrutor: e.target.value })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-foreground">
                  Carga horária (min)
                  <Input
                    type="number"
                    min={0}
                    value={editando.form.cargaHorariaMin}
                    onChange={(e) => mudarForm({ cargaHorariaMin: e.target.value })}
                    placeholder="Soma das aulas se vazio"
                  />
                </label>
              </div>

              <div className="grid items-start gap-6 lg:grid-cols-2">
                <fieldset className="grid gap-3">
                  <legend className="mb-1 text-sm font-semibold text-foreground">
                    Aulas (vídeos do YouTube ou Google Drive)
                  </legend>
                  {editando.form.aulas.map((a, i) => (
                    <div
                      key={i}
                      className="grid gap-2 rounded-xl border border-panel-active bg-background p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-brand">Aula {i + 1}</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            aria-label="Subir aula"
                            onClick={() => moverAula(i, -1)}
                            className="rounded p-1 text-white/70 hover:bg-white/10"
                          >
                            <ArrowUp className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label="Descer aula"
                            onClick={() => moverAula(i, 1)}
                            className="rounded p-1 text-white/70 hover:bg-white/10"
                          >
                            <ArrowDown className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover aula"
                            onClick={() =>
                              mudarForm({ aulas: editando.form.aulas.filter((_, j) => j !== i) })
                            }
                            className="rounded p-1 text-white/70 hover:bg-white/10"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        </div>
                      </div>
                      <Input
                        required
                        maxLength={200}
                        value={a.titulo}
                        onChange={(e) => mudarAula(i, { titulo: e.target.value })}
                        placeholder="Título da aula"
                        aria-label={`Título da aula ${i + 1}`}
                      />
                      <div className="grid gap-2 sm:grid-cols-[1fr_8rem]">
                        <Input
                          required
                          value={a.link}
                          onChange={(e) => mudarAula(i, { link: e.target.value })}
                          placeholder="Link do YouTube ou do Google Drive"
                          aria-label={`Link da aula ${i + 1}`}
                        />
                        <Input
                          type="number"
                          min={0}
                          value={a.duracaoMin}
                          onChange={(e) => mudarAula(i, { duracaoMin: e.target.value })}
                          placeholder="Min"
                          aria-label={`Duração da aula ${i + 1} em minutos`}
                        />
                      </div>
                      <Textarea
                        rows={2}
                        value={a.descricao}
                        onChange={(e) => mudarAula(i, { descricao: e.target.value })}
                        placeholder="Descrição da aula (opcional)"
                        aria-label={`Descrição da aula ${i + 1}`}
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      mudarForm({ aulas: [...editando.form.aulas, { ...AULA_VAZIA }] })
                    }
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand"
                  >
                    <Plus className="size-4" aria-hidden /> Adicionar aula
                  </button>
                </fieldset>

                <fieldset className="grid gap-3">
                  <legend className="mb-1 text-sm font-semibold text-foreground">
                    Perguntas do quiz (opcional)
                  </legend>
                  <p className="text-xs text-white/70">
                    Com perguntas, o certificado só é liberado depois de atingir a nota mínima.
                  </p>
                  <label className="grid max-w-xs gap-1.5 text-sm text-foreground">
                    Nota mínima para aprovação (%)
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={editando.form.notaMinima}
                      onChange={(e) => mudarForm({ notaMinima: e.target.value })}
                    />
                  </label>
                  {editando.form.perguntas.map((p, i) => (
                    <div
                      key={i}
                      className="grid gap-2 rounded-xl border border-panel-active bg-background p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-brand">Pergunta {i + 1}</span>
                        <button
                          type="button"
                          aria-label="Remover pergunta"
                          onClick={() =>
                            mudarForm({
                              perguntas: editando.form.perguntas.filter((_, j) => j !== i),
                            })
                          }
                          className="rounded p-1 text-white/70 hover:bg-white/10"
                        >
                          <X className="size-4" aria-hidden />
                        </button>
                      </div>
                      <Textarea
                        required
                        rows={2}
                        maxLength={500}
                        value={p.enunciado}
                        onChange={(e) => mudarPergunta(i, { enunciado: e.target.value })}
                        placeholder="Enunciado da pergunta"
                        aria-label={`Enunciado da pergunta ${i + 1}`}
                      />
                      {p.opcoes.map((o, k) => (
                        <div key={k} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correta-${i}`}
                            checked={p.correta === k}
                            onChange={() => mudarPergunta(i, { correta: k })}
                            aria-label={`Marcar alternativa ${k + 1} como correta`}
                            className="size-4 shrink-0"
                          />
                          <Input
                            value={o}
                            onChange={(e) =>
                              mudarPergunta(i, {
                                opcoes: p.opcoes.map((x, m) => (m === k ? e.target.value : x)),
                              })
                            }
                            placeholder={`Alternativa ${k + 1}`}
                            aria-label={`Alternativa ${k + 1} da pergunta ${i + 1}`}
                          />
                          {p.opcoes.length > 2 ? (
                            <button
                              type="button"
                              aria-label="Remover alternativa"
                              onClick={() =>
                                mudarPergunta(i, {
                                  opcoes: p.opcoes.filter((_, m) => m !== k),
                                  correta:
                                    p.correta === k ? 0 : p.correta > k ? p.correta - 1 : p.correta,
                                })
                              }
                              className="rounded p-1 text-white/70 hover:bg-white/10"
                            >
                              <X className="size-4" aria-hidden />
                            </button>
                          ) : null}
                        </div>
                      ))}
                      {p.opcoes.length < 6 ? (
                        <button
                          type="button"
                          onClick={() => mudarPergunta(i, { opcoes: [...p.opcoes, ""] })}
                          className="justify-self-start text-xs font-semibold text-brand"
                        >
                          + Adicionar alternativa
                        </button>
                      ) : null}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      mudarForm({
                        perguntas: [
                          ...editando.form.perguntas,
                          { ...PERGUNTA_VAZIA, opcoes: ["", ""] },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand"
                  >
                    <Plus className="size-4" aria-hidden /> Adicionar pergunta
                  </button>
                </fieldset>
              </div>

              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={editando.form.publicado}
                  onChange={(e) => mudarForm({ publicado: e.target.checked })}
                  className="size-4"
                />
                Publicar para os colaboradores
              </label>
              <Button
                type="submit"
                disabled={salvando}
                className="bg-brand text-slate-900 hover:bg-brand/90"
              >
                {salvando ? "Salvando..." : "Salvar curso"}
              </Button>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const TIPOS_CAPA = ["image/jpeg", "image/png", "image/webp"] as const;
const LIMITE_CAPA = 5 * 1024 * 1024;

// Capa do curso: envia uma imagem (JPG, PNG ou WebP, até 5 MB). Sem imagem, vale a miniatura do primeiro vídeo.
function CampoCapa({
  url,
  primeiraAula,
  onMudar,
}: {
  url: string;
  primeiraAula: ReturnType<typeof extrairVideo>;
  onMudar: (url: string) => void;
}) {
  const [enviando, setEnviando] = useState(false);

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!(TIPOS_CAPA as readonly string[]).includes(arquivo.type)) {
      toast.error("Use uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (arquivo.size > LIMITE_CAPA) {
      toast.error("A imagem deve ter no máximo 5 MB.");
      return;
    }
    setEnviando(true);
    try {
      const extensao =
        { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[arquivo.type] ?? "jpg";
      const caminho = `${crypto.randomUUID()}.${extensao}`;
      const { error } = await supabase.storage
        .from("academy-capas")
        .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
      if (error) throw error;
      onMudar(supabase.storage.from("academy-capas").getPublicUrl(caminho).data.publicUrl);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar a capa.");
    } finally {
      setEnviando(false);
    }
  }

  // Vídeos do Drive não têm miniatura pública: sem capa enviada, a prévia fica vazia.
  const previa =
    url || (primeiraAula?.fonte === "youtube" ? miniaturaYoutube(primeiraAula.videoId) : "");
  return (
    <div className="grid gap-1.5 text-sm font-semibold text-foreground">
      Imagem de capa
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-44 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-panel-active bg-background text-xs font-normal text-white/60">
          {previa ? (
            <img src={previa} alt="Prévia da capa" className="size-full object-cover" />
          ) : (
            "Sem capa"
          )}
        </div>
        <div className="grid gap-2">
          <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-brand px-3 py-1.5 text-sm font-semibold text-brand transition hover:bg-brand/10">
            {enviando ? "Enviando..." : url ? "Trocar imagem" : "Enviar imagem"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={enviando}
              onChange={(e) => {
                void escolher(e.target.files?.[0]);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
          {url ? (
            <button
              type="button"
              onClick={() => onMudar("")}
              className="w-fit text-xs font-semibold text-white/70 underline"
            >
              Remover imagem
            </button>
          ) : (
            <p className="text-xs font-normal text-white/60">
              Sem imagem, vale a miniatura do primeiro vídeo. Ideal: 1280×720 (16:9).
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// Modelo do certificado do curso, com prévia ao vivo (nome de exemplo no lugar de quem concluir).
function EditorCertificado({
  modelo,
  titulo,
  cargaHorariaMin,
  onMudar,
}: {
  modelo: ModeloCertificado | null;
  titulo: string;
  cargaHorariaMin: number;
  onMudar: (m: ModeloCertificado | null) => void;
}) {
  const [enviando, setEnviando] = useState(false);

  async function enviarAssinatura(arquivo: File | undefined) {
    if (!arquivo || !modelo) return;
    if (!(TIPOS_CAPA as readonly string[]).includes(arquivo.type) || arquivo.size > LIMITE_CAPA) {
      toast.error("Use uma imagem JPG, PNG ou WebP de até 5 MB.");
      return;
    }
    setEnviando(true);
    try {
      const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[arquivo.type] ?? "png";
      const caminho = `assinaturas/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage
        .from("academy-capas")
        .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
      if (error) throw error;
      onMudar({
        ...modelo,
        assinaturaUrl: supabase.storage.from("academy-capas").getPublicUrl(caminho).data.publicUrl,
      });
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar a assinatura.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-xl border border-panel-active p-4">
      <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <input
          type="checkbox"
          checked={modelo !== null}
          onChange={(e) => onMudar(e.target.checked ? { ...MODELO_ISO_PADRAO } : null)}
        />
        Usar certificado no modelo ISO (faixa azul, selo, logo e assinatura)
      </label>
      {modelo ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              Linha abaixo do título
              <Input
                value={modelo.subtitulo}
                onChange={(e) => onMudar({ ...modelo, subtitulo: e.target.value })}
                placeholder="Ex.: Inscrição Aberta"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              Nome de quem assina
              <Input
                value={modelo.assinanteNome}
                onChange={(e) => onMudar({ ...modelo, assinanteNome: e.target.value })}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-foreground">
              Cargo de quem assina
              <Input
                value={modelo.assinanteCargo}
                onChange={(e) => onMudar({ ...modelo, assinanteCargo: e.target.value })}
              />
            </label>
            <div className="grid gap-1.5 text-sm font-semibold text-foreground">
              Imagem da assinatura
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer rounded-lg border border-brand px-3 py-1.5 text-sm font-semibold text-brand">
                  {enviando ? "Enviando..." : modelo.assinaturaUrl ? "Trocar" : "Enviar"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={enviando}
                    className="sr-only"
                    onChange={(e) => {
                      void enviarAssinatura(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {modelo.assinaturaUrl ? (
                  <button
                    type="button"
                    className="text-xs underline"
                    onClick={() => onMudar({ ...modelo, assinaturaUrl: "" })}
                  >
                    Remover
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">
            Temas abordados
            <Textarea
              rows={3}
              value={modelo.temas}
              onChange={(e) => onMudar({ ...modelo, temas: e.target.value })}
              placeholder="O que ISO; Princípios da qualidade; Requisitos; ..."
            />
          </label>
          <p className="text-sm font-semibold text-foreground">Prévia</p>
          <FolhaCertificado
            modelo={modelo}
            certificado={{
              id: "previa",
              cursoId: "previa",
              nome: "Nome do Colaborador",
              cursoTitulo: titulo || "Título do curso",
              cargaHorariaMin,
              codigo: "PREVIA",
              emitidoEm: new Date().toISOString(),
            }}
          />
        </>
      ) : null}
    </div>
  );
}
