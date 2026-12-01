import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type MouseEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { ArrowLeft, BriefcaseBusiness, CalendarDays, FileText, Link2, MapPin, Plus, Search, Users } from "lucide-react";
import { AbrirProcessoDialog, type NovoProcessoSeletivo } from "@/components/processos-seletivos/abrir-processo-dialog";
import { PERFIS_DISC, TONS_DISC, type PerfilDisc, type PercentuaisDisc } from "@/components/processos-seletivos/perfis-disc";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusToggle } from "@/components/processos-seletivos/status-toggle";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { gerarLinkAnexo } from "@/lib/inscricao.functions";

export const Route = createFileRoute("/processos-seletivos")({ component: ProcessosPage });

const ETAPAS = ["Novos", "Triagem", "Entrevista", "Proposta", "Contratado", "Reprovado"] as const;
type Etapa = (typeof ETAPAS)[number];
type Vaga = {
  id: string;
  cargo: string;
  setor: string;
  gestor: string;
  candidatos: number;
  abertura: string;
  status: "Ativo" | "Fechado";
  confidencial: boolean;
  inscricoesAbertas: boolean;
  perfilDisc?: PerfilDisc | undefined;
  percentuaisDisc?: PercentuaisDisc | undefined;
};
const MOTIVOS_REPROVACAO = ["Não compareceu", "Desistência da vaga", "Não atendeu aos requisitos técnicos", "Perfil DISC incompatível com a vaga", "Não passou na entrevista", "Outro"] as const;
type MotivoReprovacao = (typeof MOTIVOS_REPROVACAO)[number];
// Dados que vêm da inscrição (banco).
type Candidatura = { id: string; nome: string; dataNascimento: string; data: string; temCurriculo: boolean; motivacao: string; experienciaNaArea: boolean | null; tempoExperiencia: string; descricaoExperiencia: string; autorizaArmazenamento: boolean; perfilDisc: string };
// Etapa e observações ainda ficam só nesta tela (não são gravadas no banco).
type Acompanhamento = { etapa: Etapa; observacoes: string; motivo?: MotivoReprovacao | undefined; justificativa?: string | undefined };
type Pessoa = Candidatura & Acompanhamento;

const db = supabase as unknown as SupabaseClient<any>;

function texto(valor: unknown) {
  return typeof valor === "string" ? valor : "";
}

function formatarData(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR");
}

// Link público da vaga. Só existe para vaga ativa e não confidencial (o servidor confere de novo).
function linkInscricao(vagaId: string) {
  return `${window.location.origin}/inscricao/${vagaId}`;
}

function perfilPredominante(disc: PercentuaisDisc): PerfilDisc {
  return PERFIS_DISC.map((perfil) => perfil.valor).reduce((maior, atual) => (disc[atual] > disc[maior] ? atual : maior));
}

// Vagas da tabela vagas, com a contagem de inscrições e o perfil DISC salvo no formulário da vaga.
async function listarVagasProcessos(): Promise<Vaga[]> {
  const { data: linhas, error } = await db
    .from("vagas")
    .select("id, titulo, setor, status, inscricoes_abertas, criado_em, detalhes")
    .order("criado_em", { ascending: false });
  if (error) throw error;

  const { data: inscricoes, error: erroInscricoes } = await db.from("candidaturas").select("vaga_id");
  if (erroInscricoes) throw erroInscricoes;
  const contagem = new Map<string, number>();
  for (const inscricao of (inscricoes ?? []) as { vaga_id: string }[]) {
    contagem.set(inscricao.vaga_id, (contagem.get(inscricao.vaga_id) ?? 0) + 1);
  }

  const emailsGestores = [...new Set((linhas ?? []).map((linha) => texto((linha.detalhes as Record<string, unknown> | null)?.["gestor"])).filter(Boolean))];
  const nomesGestores = new Map<string, string>();
  if (emailsGestores.length > 0) {
    const { data: pessoas, error: erroPessoas } = await db.from("colaboradores_importados").select("email, nome").in("email", emailsGestores);
    if (erroPessoas) throw erroPessoas;
    for (const pessoa of (pessoas ?? []) as { email: string; nome: string }[]) nomesGestores.set(pessoa.email.toLowerCase(), pessoa.nome);
  }

  return (linhas ?? []).map((linha) => {
    const detalhes = (linha.detalhes ?? {}) as Record<string, unknown>;
    const email = texto(detalhes["gestor"]).toLowerCase();
    const disc = detalhes["disc"] as PercentuaisDisc | undefined;
    return {
      id: linha.id,
      cargo: linha.titulo,
      setor: linha.setor,
      gestor: nomesGestores.get(email) ?? (email || "—"),
      candidatos: contagem.get(linha.id) ?? 0,
      abertura: formatarData(linha.criado_em),
      status: linha.status === "ativa" ? "Ativo" : "Fechado",
      confidencial: detalhes["confidencial"] === true,
      inscricoesAbertas: linha.inscricoes_abertas === true,
      perfilDisc: disc ? perfilPredominante(disc) : undefined,
      percentuaisDisc: disc,
    };
  });
}

async function listarCandidaturas(vagaId: string): Promise<Candidatura[]> {
  const { data, error } = await db
    .from("candidaturas")
    .select("id, nome, data_nascimento, criado_em, curriculo_caminho, motivacao, experiencia_na_area, tempo_experiencia, descricao_experiencia, autoriza_armazenamento, perfil_disc")
    .eq("vaga_id", vagaId)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as { id: string; nome: string; data_nascimento: string | null; criado_em: string; curriculo_caminho: string | null; motivacao: string | null; experiencia_na_area: boolean | null; tempo_experiencia: string | null; descricao_experiencia: string | null; autoriza_armazenamento: boolean | null; perfil_disc: string | null }[]).map((linha) => ({
    id: linha.id,
    nome: linha.nome,
    dataNascimento: linha.data_nascimento ? formatarData(linha.data_nascimento) : "Não informada",
    data: formatarData(linha.criado_em),
    temCurriculo: Boolean(linha.curriculo_caminho),
    motivacao: linha.motivacao ?? "",
    experienciaNaArea: linha.experiencia_na_area,
    tempoExperiencia: linha.tempo_experiencia ?? "",
    descricaoExperiencia: linha.descricao_experiencia ?? "",
    autorizaArmazenamento: linha.autoriza_armazenamento === true,
    perfilDisc: linha.perfil_disc ?? "",
  }));
}

// Foto do candidato (80x80) carregada por um link temporário, só quando a ficha dele está aberta.
function FotoCandidato({ candidaturaId }: { candidaturaId: string }) {
  const foto = useQuery({
    queryKey: ["candidatura-foto", candidaturaId],
    queryFn: () => gerarLinkAnexo({ data: { candidaturaId, anexo: "foto" } }),
    retry: false,
  });
  return (
    <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted">
      {foto.data ? <img src={foto.data.url} alt="Foto do candidato" className="size-full object-cover" /> : <span className="text-xs text-muted-foreground">{foto.isError ? "Sem foto" : "..."}</span>}
    </div>
  );
}

async function definirStatusVaga(id: string, status: "ativa" | "encerrada") {
  const { error } = await db.from("vagas").update({ status }).eq("id", id);
  if (error) throw error;
}

async function definirInscricoes(id: string, abertas: boolean) {
  const { error } = await db.from("vagas").update({ inscricoes_abertas: abertas }).eq("id", id);
  if (error) throw error;
}

// O perfil DISC escolhido no processo fica salvo nos detalhes da vaga, junto com o restante do formulário.
async function salvarDiscDaVaga(id: string, disc: PercentuaisDisc) {
  const { data: atual, error: erroBusca } = await db.from("vagas").select("detalhes").eq("id", id).maybeSingle();
  if (erroBusca) throw erroBusca;
  const detalhes = { ...((atual?.detalhes ?? {}) as Record<string, unknown>), disc };
  const { error } = await db.from("vagas").update({ detalhes }).eq("id", id);
  if (error) throw error;
}

// Abre ou fecha as inscrições da vaga. Só funciona com a vaga ativa e não confidencial.
function ControleInscricoes({ vaga, processando, onAlternar }: { vaga: Vaga; processando: boolean; onAlternar: (abertas: boolean) => void }) {
  const motivoBloqueio = vaga.confidencial
    ? "Vaga confidencial não recebe inscrições pelo link"
    : vaga.status !== "Ativo"
      ? "Reabra a vaga para abrir as inscrições"
      : "";

  return (
    <Button
      type="button"
      size="sm"
      variant={vaga.inscricoesAbertas ? "outline" : "default"}
      disabled={processando || Boolean(motivoBloqueio)}
      title={motivoBloqueio || undefined}
      onClick={(evento) => {
        evento.stopPropagation();
        onAlternar(!vaga.inscricoesAbertas);
      }}
    >
      {vaga.inscricoesAbertas ? "Fechar inscrições" : "Abrir inscrições"}
    </Button>
  );
}

function BotaoLinkInscricao({ vaga }: { vaga: Vaga }) {
  const bloqueado = vaga.status !== "Ativo" || vaga.confidencial || !vaga.inscricoesAbertas;
  const dica = vaga.confidencial
    ? "Vaga confidencial não tem link público"
    : vaga.status !== "Ativo"
      ? "Vaga fechada não recebe inscrições"
      : !vaga.inscricoesAbertas
        ? "Abra as inscrições para liberar o link"
        : "Copiar link de inscrição";

  async function copiar(evento: MouseEvent<HTMLButtonElement>) {
    evento.stopPropagation();
    try {
      await navigator.clipboard.writeText(linkInscricao(vaga.id));
      toast.success("Link de inscrição copiado.");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" disabled={bloqueado} title={dica} onClick={copiar}>
      <Link2 className="mr-2 size-4" aria-hidden />
      Copiar link
    </Button>
  );
}

function ProcessosPage() {
  const queryClient = useQueryClient();
  const [vagaSelecionadaId, setVagaSelecionadaId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [pessoaAtivaId, setPessoaAtivaId] = useState<string | null>(null);
  const [filtroStatus, setFiltroStatus] = useState<"todos" | "ativos" | "fechados">("todos");
  const [dialogoAberto, setDialogoAberto] = useState(false);
  const [acompanhamento, setAcompanhamento] = useState<Record<string, Acompanhamento>>({});
  const [reprovando, setReprovando] = useState<{ id: string; motivo: MotivoReprovacao | ""; justificativa: string } | null>(null);

  const vagasQuery = useQuery({ queryKey: ["processos-vagas"], queryFn: listarVagasProcessos });
  const vagas = vagasQuery.data ?? [];
  const vagaSelecionada = vagas.find((vaga) => vaga.id === vagaSelecionadaId) ?? null;
  const candidaturasQuery = useQuery({
    queryKey: ["processos-candidaturas", vagaSelecionadaId],
    queryFn: () => listarCandidaturas(vagaSelecionadaId ?? ""),
    enabled: Boolean(vagaSelecionadaId),
  });

  const pessoas: Pessoa[] = (candidaturasQuery.data ?? []).map((candidatura) => ({
    ...candidatura,
    etapa: acompanhamento[candidatura.id]?.etapa ?? "Novos",
    observacoes: acompanhamento[candidatura.id]?.observacoes ?? "",
    motivo: acompanhamento[candidatura.id]?.motivo,
    justificativa: acompanhamento[candidatura.id]?.justificativa,
  }));
  const pessoaAtiva = pessoas.find((pessoa) => pessoa.id === pessoaAtivaId) ?? null;

  const filtradas = useMemo(
    () => vagas.filter((vaga) => (filtroStatus === "todos" || (filtroStatus === "ativos" ? vaga.status === "Ativo" : vaga.status === "Fechado")) && vaga.cargo.toLowerCase().includes(busca.toLowerCase())),
    [vagas, filtroStatus, busca],
  );

  const statusVaga = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "ativa" | "encerrada" }) => definirStatusVaga(id, status),
    onSuccess: (_, { status }) => {
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      toast.success(status === "encerrada" ? "Vaga fechada." : "Vaga reaberta.");
    },
    onError: () => toast.error("Não foi possível alterar o status da vaga."),
  });

  const inscricoesVaga = useMutation({
    mutationFn: ({ id, abertas }: { id: string; abertas: boolean }) => definirInscricoes(id, abertas),
    onSuccess: (_, { abertas }) => {
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      toast.success(abertas ? "Inscrições abertas. O link já pode ser usado." : "Inscrições fechadas.");
    },
    onError: () => toast.error("Não foi possível alterar as inscrições."),
  });

  const abrirProcesso = useMutation({
    mutationFn: (novo: NovoProcessoSeletivo) => {
      if (!novo.vagaId) throw new Error("Abra a vaga pela tela Vagas antes de iniciar o processo seletivo.");
      return salvarDiscDaVaga(novo.vagaId, novo.percentuaisDisc);
    },
    onSuccess: (_, novo) => {
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      setFiltroStatus("ativos");
      toast.success(`Processo seletivo aberto para ${novo.cargo}.`);
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível abrir o processo seletivo."),
  });

  function atualizarAcompanhamento(id: string, mudanca: Partial<Acompanhamento>) {
    setAcompanhamento((atual) => ({ ...atual, [id]: { etapa: "Novos", observacoes: "", ...atual[id], ...mudanca } }));
  }

  function moverPessoa(id: string, etapa: Etapa) {
    if (etapa === "Reprovado") {
      setReprovando({ id, motivo: "", justificativa: "" });
      return;
    }
    atualizarAcompanhamento(id, { etapa, motivo: undefined, justificativa: undefined });
  }

  function confirmarReprovacao() {
    if (!reprovando || !reprovando.motivo || !reprovando.justificativa.trim()) return;
    atualizarAcompanhamento(reprovando.id, { etapa: "Reprovado", motivo: reprovando.motivo, justificativa: reprovando.justificativa.trim() });
    setReprovando(null);
  }

  async function abrirCurriculo(candidaturaId: string) {
    try {
      const { url } = await gerarLinkAnexo({ data: { candidaturaId, anexo: "curriculo" } });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível abrir o currículo.");
    }
  }

  return <div className="flex min-h-screen w-full bg-background"><PainelSidebar /><main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
    <Card className="min-h-[34rem] rounded-2xl shadow-sm"><CardContent className="p-6 sm:p-8">
      {vagaSelecionada ? <>
        <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
          <div><Button variant="ghost" className="mb-3 -ml-3" onClick={() => { setVagaSelecionadaId(null); setPessoaAtivaId(null); }}><ArrowLeft className="mr-2 size-4" /> Voltar aos processos</Button><h1 className="font-display text-3xl font-semibold">{vagaSelecionada.cargo}</h1><p className="mt-2 text-sm text-panel-label">{vagaSelecionada.setor} <span className="mx-2">·</span> <Badge variant={vagaSelecionada.status === "Ativo" ? "default" : "secondary"}>{vagaSelecionada.status}</Badge>{vagaSelecionada.perfilDisc && vagaSelecionada.percentuaisDisc ? <><span className="mx-2">·</span><span className="mt-2 inline-flex flex-wrap items-center gap-1.5">{PERFIS_DISC.map(perfil => { const tom = TONS_DISC[perfil.valor]; const ativo = perfil.valor === vagaSelecionada.perfilDisc; return <span key={perfil.valor} title={`${perfil.valor}: ${vagaSelecionada.percentuaisDisc?.[perfil.valor] ?? 0}%`} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tom.chip} ${ativo ? "" : "opacity-40"}`}><span className="grid size-4 place-items-center rounded-full bg-white/25 text-[0.6rem] font-bold">{perfil.atalho}</span>{perfil.valor} {vagaSelecionada.percentuaisDisc?.[perfil.valor] ?? 0}%</span>; })}</span></> : null}</p></div>
          <div className="flex flex-col items-end gap-2"><div className="flex flex-wrap justify-end gap-2"><ControleInscricoes vaga={vagaSelecionada} processando={inscricoesVaga.isPending} onAlternar={abertas => inscricoesVaga.mutate({ id: vagaSelecionada.id, abertas })} /><BotaoLinkInscricao vaga={vagaSelecionada} /></div><p className="max-w-xs break-all text-right text-xs text-muted-foreground">{vagaSelecionada.inscricoesAbertas && vagaSelecionada.status === "Ativo" && !vagaSelecionada.confidencial ? linkInscricao(vagaSelecionada.id) : "Inscrições fechadas: o link não aceita candidatos."}</p></div>
        </div>
        <div className="overflow-x-auto pb-4"><div className="flex min-w-max items-start gap-4">{ETAPAS.map(etapa => {
          const itens = pessoas.filter(p => p.etapa === etapa);
          return <section key={etapa} onDragOver={e => e.preventDefault()} onDrop={e => { const id = e.dataTransfer.getData("text/plain"); if (id) moverPessoa(id, etapa); }} className="w-64 rounded-xl bg-muted/50 p-3">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">{etapa}</h2><span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900">{itens.length}</span></div>
            <div className="min-h-36 space-y-2">{itens.map(p => <button key={p.id} type="button" draggable onDragStart={e => e.dataTransfer.setData("text/plain", p.id)} onClick={() => setPessoaAtivaId(p.id)} className="w-full cursor-grab rounded-lg border border-border bg-card p-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md active:cursor-grabbing"><span className="block text-sm font-medium">{p.nome}</span><span className="mt-2 flex items-center gap-1.5 text-xs text-panel-label"><CalendarDays className="size-3.5" />{p.data}</span>{p.motivo && <span className="mt-1 block text-xs font-semibold text-red-500">{p.motivo}</span>}</button>)}</div>
          </section>;
        })}</div></div>
        {candidaturasQuery.isPending ? <p className="py-6 text-center text-sm text-muted-foreground">Carregando candidatos...</p> : null}
        {candidaturasQuery.isError ? <p className="py-6 text-center text-sm text-destructive">Não foi possível carregar os candidatos.</p> : null}
      </> : <>
        <header className="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 flex items-center gap-2 text-sm font-medium text-brand"><BriefcaseBusiness className="size-4" /> Recrutamento</p><h1 className="font-display text-3xl font-semibold">Processos Seletivos</h1><p className="mt-2 text-sm text-panel-label">Acompanhe suas vagas e candidatos em cada etapa.</p></div><div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto"><div className="relative w-full sm:w-72"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-panel-label"/><Input aria-label="Buscar cargo" placeholder="Buscar por cargo..." value={busca} onChange={e => setBusca(e.target.value)} className="pl-9"/></div><Button type="button" className="shrink-0 rounded-full bg-brand px-5 text-slate-900 shadow hover:brightness-110 hover:text-slate-900" onClick={() => setDialogoAberto(true)}><Plus className="size-4" aria-hidden />Abrir Processo Seletivo</Button></div></header>
        <div role="group" aria-label="Filtrar vagas" className="flex flex-wrap gap-2">{([["todos", "Todos", "border-brand bg-brand text-slate-900", "border-slate-300 text-slate-700 hover:bg-slate-100"], ["ativos", "Abertos", "border-blue-600 bg-blue-600 text-white", "border-blue-600 text-blue-600 hover:bg-blue-50"], ["fechados", "Fechados", "border-red-500 bg-red-500 text-white", "border-red-500 text-red-500 hover:bg-red-50"]] as const).map(([valor, rotulo, ativoCls, inativoCls]) => <button key={valor} type="button" aria-pressed={filtroStatus === valor} onClick={() => setFiltroStatus(valor)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${filtroStatus === valor ? ativoCls : inativoCls}`}>{rotulo}</button>)}</div>
        <div className="mt-5 overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Cargo</TableHead><TableHead>Setor</TableHead><TableHead>Gestor</TableHead><TableHead>Nº de candidatos</TableHead><TableHead>Data de abertura</TableHead><TableHead>Status</TableHead><TableHead>Inscrição</TableHead></TableRow></TableHeader><TableBody>{filtradas.map(v => <TableRow key={v.id} onClick={() => setVagaSelecionadaId(v.id)} className="cursor-pointer"><TableCell className="font-medium">{v.cargo}</TableCell><TableCell>{v.setor}</TableCell><TableCell>{v.gestor}</TableCell><TableCell><span className="flex items-center gap-2"><Users className="size-4 text-muted-foreground"/>{v.candidatos}</span></TableCell><TableCell>{v.abertura}</TableCell><TableCell><StatusToggle ativo={v.status === "Ativo"} rotulo={v.cargo} onAlternar={() => statusVaga.mutate({ id: v.id, status: v.status === "Ativo" ? "encerrada" : "ativa" })} /></TableCell><TableCell><div className="flex flex-wrap gap-2"><ControleInscricoes vaga={v} processando={inscricoesVaga.isPending} onAlternar={abertas => inscricoesVaga.mutate({ id: v.id, abertas })} /><BotaoLinkInscricao vaga={v} /></div></TableCell></TableRow>)}</TableBody></Table>{vagasQuery.isPending ? <p className="py-12 text-center text-sm text-muted-foreground">Carregando processos...</p> : null}{vagasQuery.isError ? <p className="py-12 text-center text-sm text-destructive">Não foi possível carregar os processos.</p> : null}{!vagasQuery.isPending && filtradas.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">Nenhum processo encontrado{busca ? <> para “{busca}”</> : null}.</p>}</div>
      </>}
    </CardContent></Card>
    <Sheet open={!!pessoaAtiva} onOpenChange={open => !open && setPessoaAtivaId(null)}><SheetContent className="w-full overflow-y-auto sm:max-w-md"><SheetHeader className="text-left"><SheetTitle>{pessoaAtiva?.nome}</SheetTitle><SheetDescription>Detalhes da candidatura</SheetDescription></SheetHeader>{pessoaAtiva && <div className="mt-7 space-y-6"><div className="flex items-start justify-between gap-4"><div className="space-y-4 text-sm"><p className="flex items-center gap-3"><CalendarDays className="size-4 text-panel-label"/>Nascimento: {pessoaAtiva.dataNascimento}</p></div><FotoCandidato candidaturaId={pessoaAtiva.id} /></div><div className="space-y-4 text-sm">{pessoaAtiva.temCurriculo ? <button type="button" onClick={() => abrirCurriculo(pessoaAtiva.id)} className="flex items-center gap-3 text-left text-brand underline"><FileText className="size-4"/>Abrir currículo</button> : <p className="flex items-center gap-3 text-panel-label"><FileText className="size-4"/>Currículo não enviado</p>}<p className="flex items-center gap-3"><MapPin className="size-4 text-panel-label"/>Candidatura em {pessoaAtiva.data}</p><div className="space-y-1"><p className="text-sm font-medium">Por que se candidatou</p><p className="whitespace-pre-wrap text-sm text-panel-label">{pessoaAtiva.motivacao || "Não respondido"}</p></div><div className="space-y-1"><p className="text-sm font-medium">Experiência na área</p><p className="text-sm text-panel-label">{pessoaAtiva.experienciaNaArea === null ? "Não respondido" : pessoaAtiva.experienciaNaArea ? `Sim, ${pessoaAtiva.tempoExperiencia || "tempo não informado"}` : "Não"}</p>{pessoaAtiva.descricaoExperiencia ? <p className="whitespace-pre-wrap text-sm text-panel-label">{pessoaAtiva.descricaoExperiencia}</p> : null}</div><div className="space-y-1"><p className="text-sm font-medium">Autoriza guardar os dados para futuras entrevistas</p><p className="text-sm text-panel-label">{pessoaAtiva.autorizaArmazenamento ? "Sim" : "Não"}</p></div><div className="space-y-1"><p className="text-sm font-medium">Teste DISC</p><p className="text-sm text-panel-label">{pessoaAtiva.perfilDisc || "Ainda não realizado"}</p></div></div><div><label htmlFor="etapa" className="mb-2 block text-sm font-medium">Etapa atual</label><select id="etapa" value={pessoaAtiva.etapa} onChange={e => moverPessoa(pessoaAtiva.id, e.target.value as Etapa)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{ETAPAS.map(e => <option key={e}>{e}</option>)}</select></div>{pessoaAtiva.etapa === "Reprovado" && pessoaAtiva.motivo && <div className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 text-sm"><p className="font-semibold text-red-500">Motivo: {pessoaAtiva.motivo}</p><p className="mt-1 whitespace-pre-wrap">{pessoaAtiva.justificativa}</p></div>}<div><label htmlFor="observacoes" className="mb-2 block text-sm font-medium">Observações</label><Textarea id="observacoes" rows={5} placeholder="Adicione observações sobre este candidato..." value={pessoaAtiva.observacoes} onChange={e => atualizarAcompanhamento(pessoaAtiva.id, { observacoes: e.target.value })}/></div></div>}</SheetContent></Sheet>
    {reprovando && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation"><div role="dialog" aria-modal="true" aria-labelledby="reprovacao-titulo" className="w-full max-w-md rounded-2xl border border-panel-active bg-panel p-6 shadow-2xl"><h2 id="reprovacao-titulo" className="font-display text-xl font-semibold text-white">Reprovar candidato</h2><p className="mt-1 text-sm text-white/80">Informe o motivo e por que a pessoa foi reprovada.</p><div className="mt-5 grid gap-4"><label className="grid gap-1.5 text-sm font-semibold text-white">Motivo <span className="text-destructive">*</span><select value={reprovando.motivo} onChange={e => setReprovando({ ...reprovando, motivo: e.target.value as MotivoReprovacao })} className="h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"><option value="">Selecione um motivo</option>{MOTIVOS_REPROVACAO.map(m => <option key={m} value={m}>{m}</option>)}</select></label><label className="grid gap-1.5 text-sm font-semibold text-white">Por que a pessoa foi reprovada? <span className="text-destructive">*</span><textarea rows={4} value={reprovando.justificativa} onChange={e => setReprovando({ ...reprovando, justificativa: e.target.value })} placeholder="Descreva o motivo com detalhes..." className="w-full rounded-lg border border-panel-active bg-background px-3 py-2 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand" /></label></div><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setReprovando(null)} className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active">Cancelar</button><button type="button" onClick={confirmarReprovacao} disabled={!reprovando.motivo || !reprovando.justificativa.trim()} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">Confirmar reprovação</button></div></div></div>}
    <AbrirProcessoDialog open={dialogoAberto} onOpenChange={setDialogoAberto} onCriar={(novo) => abrirProcesso.mutate(novo)} />
  </main></div>;
}
