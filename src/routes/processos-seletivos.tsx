import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type MouseEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  ArrowLeft,
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  Link2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { excluirProcessoSeletivo } from "@/lib/processos-seletivos.functions";
import {
  AbrirProcessoDialog,
  type NovoProcessoSeletivo,
} from "@/components/processos-seletivos/abrir-processo-dialog";
import {
  PERFIS_DISC,
  TONS_DISC,
  type PerfilDisc,
  type PercentuaisDisc,
} from "@/components/processos-seletivos/perfis-disc";
import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusToggle } from "@/components/processos-seletivos/status-toggle";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  EmailCandidatoDialog,
  etapaTemEmail,
  type DadosEntrevistaEmail,
  type EtapaComEmail,
} from "@/components/processos-seletivos/email-candidato-dialog";
import { enviarEmailCandidato, notificarLideresEntrevista } from "@/lib/emails.functions";
import { listarLideres } from "@/lib/organograma-dados";
import { excluirInscricao, gerarLinkAnexo } from "@/lib/inscricao.functions";
import { desfazerContratacao, salvarAcompanhamentoCandidatura } from "@/lib/contratacao.functions";
import {
  podeExcluirCandidaturas,
  podeExcluirProcessosSeletivos,
  useUsuarioLogado,
} from "@/hooks/use-usuario-logado";
import { RelatorioDisc } from "@/components/disc/relatorio-disc";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { computeReport, decodeCode, type DocDisc } from "@/lib/disc/disc-core";

export const Route = createFileRoute("/processos-seletivos")({ component: ProcessosPage });

// Impressão do relatório DISC: abre uma janela só com o relatório (com os mesmos estilos) e imprime essa janela.
function imprimirRelatorio(elemento: HTMLElement | null) {
  if (!elemento) return;
  const janela = window.open("", "_blank", "width=900,height=1000");
  if (!janela) {
    toast.error(
      "O navegador bloqueou a janela de impressão. Permita pop-ups deste site e tente de novo.",
    );
    return;
  }
  const estilos = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((no) => no.outerHTML)
    .join("");
  janela.document.open();
  janela.document.write(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Teste DISC</title>${estilos}` +
      `<style>body{background:#fff;margin:0}.nao-imprimir{display:none!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>` +
      `</head><body><div class="somente-impressao p-6">${elemento.outerHTML}</div></body></html>`,
  );
  janela.document.close();
  setTimeout(() => {
    janela.focus();
    janela.print();
  }, 400);
}

// Resultado do DISC salvo na candidatura, lido para exibição. Código inválido vira "sem resultado".
function lerDisc(codigo: string | null): DocDisc | null {
  if (!codigo) return null;
  try {
    return decodeCode(codigo);
  } catch {
    return null;
  }
}

// Campo da ficha: perfil do DISC e atalho para o relatório completo.
function ResumoDisc({ codigo, aoVer }: { codigo: string | null; aoVer: () => void }) {
  const doc = lerDisc(codigo);
  if (!doc) return <>Ainda não realizado</>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {computeReport(doc).prof.nome}
      <button
        type="button"
        onClick={aoVer}
        className="text-xs font-semibold text-amber-400 underline"
      >
        Ver detalhes
      </button>
    </span>
  );
}

const ETAPAS = ["Novos", "Triagem", "Entrevista", "Proposta", "Reprovado", "Contratado"] as const;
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
const MOTIVOS_REPROVACAO = [
  "Não compareceu",
  "Desistência da vaga",
  "Não atendeu aos requisitos técnicos",
  "Perfil DISC incompatível com a vaga",
  "Não passou na entrevista",
  "Outro",
] as const;
type MotivoReprovacao = (typeof MOTIVOS_REPROVACAO)[number];
// Dados que vêm da inscrição (banco).
type Candidatura = {
  id: string;
  nome: string;
  endereco: string;
  bairro: string;
  cidade: string;
  cep: string;
  softSkills: string;
  hardSkills: string;
  telefone: string;
  email: string;
  dataNascimento: string;
  data: string;
  temCurriculo: boolean;
  motivacao: string;
  experienciaNaArea: boolean | null;
  tempoExperiencia: string;
  descricaoExperiencia: string;
  autorizaArmazenamento: boolean;
  perfilDisc: string;
  discCodigo: string | null;
  etapaSalva: Etapa;
  acompanhamentoSalvo: Partial<Acompanhamento>;
};
// Etapa e observações ainda ficam só nesta tela (não são gravadas no banco).
type Entrevista = {
  local: string;
  data: string;
  horario: string;
  levar: string;
  mensagem: string;
  lideres?: string[];
};
const MENSAGEM_BOA_SORTE =
  "Desejamos uma ótima entrevista! Fique tranquilo(a), queremos conhecer você melhor. Boa sorte!";
const ENTREVISTA_VAZIA: Entrevista = {
  local: "",
  data: "",
  horario: "",
  levar: "",
  mensagem: MENSAGEM_BOA_SORTE,
};
const formatarDataIso = (iso: string) => (iso ? iso.split("-").reverse().join("/") : "—");

type Acompanhamento = {
  etapa: Etapa;
  observacoes: string;
  entrevista?: Entrevista | undefined;
  motivo?: MotivoReprovacao | undefined;
  justificativa?: string | undefined;
};
type Pessoa = Candidatura & Acompanhamento;

const db = supabase as unknown as SupabaseClient<any>;

type ContratadoInfo = {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  setor: string;
  perfilDisc: string;
  perfilCriado: boolean;
  contaCriada: boolean;
};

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
  return PERFIS_DISC.map((perfil) => perfil.valor).reduce((maior, atual) =>
    disc[atual] > disc[maior] ? atual : maior,
  );
}

// Vagas da tabela vagas, com a contagem de inscrições e o perfil DISC salvo no formulário da vaga.
async function listarVagasProcessos(): Promise<Vaga[]> {
  const { data: linhas, error } = await db
    .from("vagas")
    .select("id, titulo, setor, status, inscricoes_abertas, criado_em, detalhes")
    .order("criado_em", { ascending: false });
  if (error) throw error;

  const { data: inscricoes, error: erroInscricoes } = await db
    .from("candidaturas")
    .select("vaga_id")
    .not("disc_concluido_em", "is", null);
  if (erroInscricoes) throw erroInscricoes;
  const contagem = new Map<string, number>();
  for (const inscricao of (inscricoes ?? []) as { vaga_id: string }[]) {
    contagem.set(inscricao.vaga_id, (contagem.get(inscricao.vaga_id) ?? 0) + 1);
  }

  const emailsGestores = [
    ...new Set(
      (linhas ?? [])
        .map((linha) => texto((linha.detalhes as Record<string, unknown> | null)?.["gestor"]))
        .filter(Boolean),
    ),
  ];
  const nomesGestores = new Map<string, string>();
  if (emailsGestores.length > 0) {
    const { data: pessoas, error: erroPessoas } = await db
      .from("colaboradores_importados")
      .select("email, nome")
      .in("email", emailsGestores);
    if (erroPessoas) throw erroPessoas;
    for (const pessoa of (pessoas ?? []) as { email: string; nome: string }[])
      nomesGestores.set(pessoa.email.toLowerCase(), pessoa.nome);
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
    .select(
      "id, nome, endereco, bairro, cidade, cep, soft_skills, hard_skills, telefone, email, data_nascimento, criado_em, curriculo_caminho, motivacao, experiencia_na_area, tempo_experiencia, descricao_experiencia, autoriza_armazenamento, perfil_disc, disc_codigo, etapa, acompanhamento",
    )
    .eq("vaga_id", vagaId)
    // Só entra no processo quem concluiu o teste DISC.
    .not("disc_concluido_em", "is", null)
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return (
    (data ?? []) as {
      id: string;
      nome: string;
      endereco: string | null;
      bairro: string | null;
      cidade: string | null;
      cep: string | null;
      soft_skills: string | null;
      hard_skills: string | null;
      telefone: string | null;
      email: string | null;
      data_nascimento: string | null;
      criado_em: string;
      curriculo_caminho: string | null;
      motivacao: string | null;
      experiencia_na_area: boolean | null;
      tempo_experiencia: string | null;
      descricao_experiencia: string | null;
      autoriza_armazenamento: boolean | null;
      perfil_disc: string | null;
      disc_codigo: string | null;
      etapa: string | null;
      acompanhamento: Partial<Acompanhamento> | null;
    }[]
  ).map((linha) => ({
    id: linha.id,
    nome: linha.nome,
    endereco: linha.endereco ?? "",
    bairro: linha.bairro ?? "",
    cidade: linha.cidade ?? "",
    cep: linha.cep ? linha.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2") : "",
    softSkills: linha.soft_skills ?? "",
    hardSkills: linha.hard_skills ?? "",
    telefone: linha.telefone ?? "",
    email: linha.email ?? "",
    dataNascimento: linha.data_nascimento ? formatarData(linha.data_nascimento) : "Não informada",
    data: formatarData(linha.criado_em),
    temCurriculo: Boolean(linha.curriculo_caminho),
    motivacao: linha.motivacao ?? "",
    experienciaNaArea: linha.experiencia_na_area,
    tempoExperiencia: linha.tempo_experiencia ?? "",
    descricaoExperiencia: linha.descricao_experiencia ?? "",
    autorizaArmazenamento: linha.autoriza_armazenamento === true,
    perfilDisc: linha.perfil_disc ?? "",
    discCodigo: linha.disc_codigo ?? null,
    etapaSalva: (linha.etapa ?? "Novos") as Etapa,
    acompanhamentoSalvo: linha.acompanhamento ?? {},
  }));
}

function formatarTelefone(valor: string) {
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return valor || "—";
}

// Idade a partir de "dd/mm/aaaa"; devolve "—" se a data não foi informada.
function idadeDe(dataBr: string) {
  const [d, m, a] = dataBr.split("/").map(Number);
  if (!d || !m || !a) return "—";
  const hoje = new Date();
  let idade = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade--;
  return `${idade} anos`;
}

// Foto do candidato (128x128) carregada por um link temporário, só quando a ficha dele está aberta.
function FotoCandidato({ candidaturaId }: { candidaturaId: string }) {
  const foto = useQuery({
    queryKey: ["candidatura-foto", candidaturaId],
    queryFn: () => gerarLinkAnexo({ data: { candidaturaId, anexo: "foto" } }),
    retry: false,
  });
  return (
    <div className="grid size-36 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted">
      {foto.data ? (
        <img src={foto.data.url} alt="Foto do candidato" className="size-full object-cover" />
      ) : (
        <span className="text-xs text-muted-foreground">{foto.isError ? "Sem foto" : "..."}</span>
      )}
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
  const { data: atual, error: erroBusca } = await db
    .from("vagas")
    .select("detalhes")
    .eq("id", id)
    .maybeSingle();
  if (erroBusca) throw erroBusca;
  const detalhes = { ...((atual?.detalhes ?? {}) as Record<string, unknown>), disc };
  const { error } = await db.from("vagas").update({ detalhes }).eq("id", id);
  if (error) throw error;
}

// Abre ou fecha as inscrições da vaga. Só funciona com a vaga ativa e não confidencial.
function ControleInscricoes({
  vaga,
  processando,
  onAlternar,
}: {
  vaga: Vaga;
  processando: boolean;
  onAlternar: (abertas: boolean) => void;
}) {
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
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={bloqueado}
      title={dica}
      onClick={copiar}
    >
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
  const [entrevistando, setEntrevistando] = useState<{ id: string; dados: Entrevista } | null>(
    null,
  );
  const [emailando, setEmailando] = useState<{
    id: string;
    etapa: EtapaComEmail;
    entrevista?: DadosEntrevistaEmail | undefined;
  } | null>(null);
  const [enviandoEmail, setEnviandoEmail] = useState(false);
  const [reprovando, setReprovando] = useState<{
    id: string;
    motivo: MotivoReprovacao | "";
    justificativa: string;
  } | null>(null);
  const [verDisc, setVerDisc] = useState(false);
  const [contratado, setContratado] = useState<ContratadoInfo | null>(null);

  const vagasQuery = useQuery({ queryKey: ["processos-vagas"], queryFn: listarVagasProcessos });
  const lideresQuery = useQuery({ queryKey: ["lideres-entrevista"], queryFn: listarLideres });
  const vagas = vagasQuery.data ?? [];
  const vagaSelecionada = vagas.find((vaga) => vaga.id === vagaSelecionadaId) ?? null;
  const candidaturasQuery = useQuery({
    queryKey: ["processos-candidaturas", vagaSelecionadaId],
    queryFn: () => listarCandidaturas(vagaSelecionadaId ?? ""),
    enabled: Boolean(vagaSelecionadaId),
  });

  const pessoas: Pessoa[] = (candidaturasQuery.data ?? []).map((candidatura) => {
    // Enquanto uma alteração está sendo gravada, vale o valor da tela; depois, o valor do banco.
    const local = acompanhamento[candidatura.id];
    // Dados em cache de antes da alteração podem não ter estes campos.
    const salvo: Partial<Acompanhamento> = candidatura.acompanhamentoSalvo ?? {};
    return {
      ...candidatura,
      etapa: local?.etapa ?? candidatura.etapaSalva ?? "Novos",
      observacoes: local ? (local.observacoes ?? "") : (salvo.observacoes ?? ""),
      entrevista: local ? local.entrevista : salvo.entrevista,
      motivo: local ? local.motivo : salvo.motivo,
      justificativa: local ? local.justificativa : salvo.justificativa,
    };
  });
  const pessoaAtiva = pessoas.find((pessoa) => pessoa.id === pessoaAtivaId) ?? null;

  const filtradas = useMemo(
    () =>
      vagas.filter(
        (vaga) =>
          (filtroStatus === "todos" ||
            (filtroStatus === "ativos" ? vaga.status === "Ativo" : vaga.status === "Fechado")) &&
          vaga.cargo.toLowerCase().includes(busca.toLowerCase()),
      ),
    [vagas, filtroStatus, busca],
  );

  const { data: usuario } = useUsuarioLogado();
  const excluirCandidatura = useMutation({
    mutationFn: (id: string) => excluirInscricao({ data: { candidaturaId: id } }),
    onSuccess: () => {
      setPessoaAtivaId(null);
      void queryClient.invalidateQueries({ queryKey: ["processos-candidaturas"] });
      toast.success("Inscrição excluída.");
    },
    onError: (erro) =>
      toast.error(erro instanceof Error ? erro.message : "Não foi possível excluir a inscrição."),
  });
  const statusVaga = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "ativa" | "encerrada" }) =>
      definirStatusVaga(id, status),
    onSuccess: (_, { status }) => {
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      toast.success(status === "encerrada" ? "Vaga fechada." : "Vaga reaberta.");
    },
    onError: () => toast.error("Não foi possível alterar o status da vaga."),
  });

  const inscricoesVaga = useMutation({
    mutationFn: ({ id, abertas }: { id: string; abertas: boolean }) =>
      definirInscricoes(id, abertas),
    onSuccess: (_, { abertas }) => {
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      toast.success(
        abertas ? "Inscrições abertas. O link já pode ser usado." : "Inscrições fechadas.",
      );
    },
    onError: () => toast.error("Não foi possível alterar as inscrições."),
  });

  const excluirProcessoFn = useServerFn(excluirProcessoSeletivo);
  const excluirProcesso = useMutation({
    mutationFn: (vagaId: string) => excluirProcessoFn({ data: { vagaId } }),
    onSuccess: (_, vagaId) => {
      setVagaSelecionadaId((atual) => (atual === vagaId ? null : atual));
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      void queryClient.invalidateQueries({ queryKey: ["processos-candidaturas"] });
      toast.success("Processo seletivo excluído.");
    },
    onError: (erro) =>
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível excluir o processo seletivo.",
      ),
  });

  const abrirProcesso = useMutation({
    mutationFn: (novo: NovoProcessoSeletivo) => {
      if (!novo.vagaId)
        throw new Error("Abra a vaga pela tela Vagas antes de iniciar o processo seletivo.");
      return salvarDiscDaVaga(novo.vagaId, novo.percentuaisDisc);
    },
    onSuccess: (_, novo) => {
      void queryClient.invalidateQueries({ queryKey: ["processos-vagas"] });
      setFiltroStatus("ativos");
      toast.success(`Processo seletivo aberto para ${novo.cargo}.`);
    },
    onError: (erro) =>
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível abrir o processo seletivo.",
      ),
  });

  function atualizarAcompanhamento(id: string, mudanca: Partial<Acompanhamento>) {
    const base = pessoas.find((pessoa) => pessoa.id === id);
    setAcompanhamento((atual) => ({
      ...atual,
      [id]: {
        etapa: base?.etapa ?? "Novos",
        observacoes: base?.observacoes ?? "",
        entrevista: base?.entrevista,
        motivo: base?.motivo,
        justificativa: base?.justificativa,
        ...atual[id],
        ...mudanca,
      },
    }));
  }

  // Tira a alteração provisória da tela: a partir daqui vale o que está no banco.
  function soltarAlteracao(id: string) {
    setAcompanhamento((atual) => {
      const resto = { ...atual };
      delete resto[id];
      return resto;
    });
  }

  const salvarProcesso = useMutation({
    mutationFn: (dados: {
      id: string;
      etapa: Etapa;
      acompanhamento: Omit<Acompanhamento, "etapa">;
    }) =>
      salvarAcompanhamentoCandidatura({
        data: { candidaturaId: dados.id, etapa: dados.etapa, acompanhamento: dados.acompanhamento },
      }),
    onSuccess: async (resultado, dados) => {
      await queryClient.invalidateQueries({ queryKey: ["processos-candidaturas"] });
      soltarAlteracao(dados.id);
      const contratacao = resultado.contratacao;
      if (contratacao) {
        const pessoa = (candidaturasQuery.data ?? []).find(
          (candidato) => candidato.id === dados.id,
        );
        if (pessoa) {
          setContratado({
            id: pessoa.id,
            nome: pessoa.nome,
            email: pessoa.email,
            cargo: vagaSelecionada?.cargo ?? "",
            setor: vagaSelecionada?.setor ?? "",
            perfilDisc: pessoa.perfilDisc,
            perfilCriado: contratacao.perfilCriado,
            contaCriada: contratacao.contaCriada,
          });
        }
      }
    },
    onError: (erro, dados) => {
      soltarAlteracao(dados.id);
      toast.error(erro instanceof Error ? erro.message : "Não foi possível salvar a etapa.");
    },
  });

  const desfazer = useMutation({
    mutationFn: (candidaturaId: string) => desfazerContratacao({ data: { candidaturaId } }),
    onSuccess: async (resultado, candidaturaId) => {
      await queryClient.invalidateQueries({ queryKey: ["processos-candidaturas"] });
      soltarAlteracao(candidaturaId);
      toast.success(
        resultado.removido
          ? "Contratação desfeita."
          : "Não havia perfil criado para este candidato.",
      );
    },
    onError: (erro) =>
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível desfazer a contratação.",
      ),
  });

  // Atualiza a tela e grava no banco, com o valor final da etapa e do acompanhamento.
  function gravarEtapa(id: string, mudanca: Partial<Acompanhamento>) {
    const atual = pessoas.find((pessoa) => pessoa.id === id);
    if (!atual) return;
    const novo = { ...atual, ...mudanca };
    atualizarAcompanhamento(id, mudanca);
    salvarProcesso.mutate({
      id,
      etapa: novo.etapa,
      acompanhamento: {
        observacoes: novo.observacoes,
        entrevista: novo.entrevista,
        motivo: novo.motivo,
        justificativa: novo.justificativa,
      },
    });
  }

  function moverPessoa(id: string, etapa: Etapa) {
    const atual = pessoas.find((pessoa) => pessoa.id === id);
    if (etapa === "Reprovado") {
      setReprovando({ id, motivo: "", justificativa: "" });
      return;
    }
    if (etapa === "Entrevista") {
      if (atual?.etapa === "Entrevista") return;
      setEntrevistando({ id, dados: atual?.entrevista ?? ENTREVISTA_VAZIA });
      return;
    }
    if (atual?.etapa === etapa) return;
    gravarEtapa(id, { etapa, motivo: undefined, justificativa: undefined });
    if (etapaTemEmail(etapa)) setEmailando({ id, etapa });
  }

  async function enviarEmail(assunto: string, mensagem: string) {
    if (!emailando) return;
    setEnviandoEmail(true);
    try {
      const { status } = await enviarEmailCandidato({
        data: { candidaturaId: emailando.id, etapa: emailando.etapa, assunto, mensagem },
      });
      if (status === "enviado") {
        toast.success("E-mail enviado ao candidato.");
        setEmailando(null);
      } else if (status === "pulado") {
        toast.error("O candidato não tem um e-mail válido cadastrado.");
      } else {
        toast.error("Não foi possível enviar o e-mail. Tente novamente.");
      }
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar o e-mail.");
    } finally {
      setEnviandoEmail(false);
    }
  }

  const notificarLideres = useMutation({
    mutationFn: (dados: {
      referencia: string;
      candidato: string;
      cargo: string;
      local: string;
      data: string;
      horario: string;
      levar: string;
      lideres: string[];
    }) => notificarLideresEntrevista({ data: dados }),
    onSuccess: (resultado) =>
      toast.success(`E-mail enviado a ${resultado.enviados} de ${resultado.total} líder(es).`),
    onError: () => toast.error("Não foi possível avisar os líderes por e-mail."),
  });

  function confirmarEntrevista() {
    if (!entrevistando) return;
    const { dados } = entrevistando;
    if (!dados.local.trim() || !dados.data || !dados.horario) return;
    gravarEtapa(entrevistando.id, {
      etapa: "Entrevista",
      motivo: undefined,
      justificativa: undefined,
      entrevista: {
        ...dados,
        local: dados.local.trim(),
        levar: dados.levar.trim(),
        mensagem: dados.mensagem.trim(),
      },
    });
    const lideresMarcados = dados.lideres ?? [];
    if (lideresMarcados.length > 0) {
      const candidato = pessoas.find((pessoa) => pessoa.id === entrevistando.id);
      notificarLideres.mutate({
        referencia: entrevistando.id,
        candidato: candidato?.nome ?? "Candidato",
        cargo: vagaSelecionada?.cargo ?? "",
        local: dados.local.trim(),
        data: formatarDataIso(dados.data),
        horario: dados.horario,
        levar: dados.levar.trim(),
        lideres: lideresMarcados,
      });
    }
    setEmailando({
      id: entrevistando.id,
      etapa: "Entrevista",
      entrevista: {
        ...dados,
        local: dados.local.trim(),
        levar: dados.levar.trim(),
        mensagem: dados.mensagem.trim(),
      },
    });
    setEntrevistando(null);
  }

  function confirmarReprovacao() {
    if (!reprovando || !reprovando.motivo || !reprovando.justificativa.trim()) return;
    gravarEtapa(reprovando.id, {
      etapa: "Reprovado",
      motivo: reprovando.motivo,
      justificativa: reprovando.justificativa.trim(),
    });
    setEmailando({ id: reprovando.id, etapa: "Reprovado" });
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

  return (
    <div className="flex min-h-screen w-full bg-background">
      {contratado ? (
        <Dialog
          open
          onOpenChange={(aberto) => {
            if (!aberto) setContratado(null);
          }}
        >
          <DialogContent className="border-panel-active bg-panel text-white sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Contratação concluída</DialogTitle>
            </DialogHeader>
            <dl className="grid grid-cols-[11rem_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-white/60">Nome</dt>
              <dd>{contratado.nome}</dd>
              <dt className="text-white/60">E-mail</dt>
              <dd className="break-all">{contratado.email}</dd>
              <dt className="text-white/60">Cargo</dt>
              <dd>{contratado.cargo || "—"}</dd>
              <dt className="text-white/60">Setor</dt>
              <dd>{contratado.setor || "—"}</dd>
              <dt className="text-white/60">Perfil DISC</dt>
              <dd>{contratado.perfilDisc || "Não definido"}</dd>
              <dt className="text-white/60">Perfil de colaborador</dt>
              <dd>{contratado.perfilCriado ? "Criado agora" : "Já existia"}</dd>
              <dt className="text-white/60">Conta de acesso</dt>
              <dd>{contratado.contaCriada ? "Criada, sem senha" : "Já existia"}</dd>
              <dt className="text-white/60">Convite por e-mail</dt>
              <dd>Não enviado</dd>
            </dl>
            <p className="text-sm text-white/70">
              O primeiro acesso é feito depois, pelo convite de acesso do colaborador.
            </p>
            <div className="flex justify-between gap-2 pt-2">
              {contratado.perfilCriado || contratado.contaCriada ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={desfazer.isPending}
                  onClick={() => {
                    desfazer.mutate(contratado.id);
                    setContratado(null);
                  }}
                >
                  Desfazer contratação
                </Button>
              ) : (
                <span />
              )}
              <Button type="button" onClick={() => setContratado(null)}>
                Fechar
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <Card className="min-h-[34rem] rounded-2xl shadow-sm">
          <CardContent className="p-6 sm:p-8">
            {vagaSelecionada ? (
              <>
                <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Button
                      variant="ghost"
                      className="mb-3 -ml-3"
                      onClick={() => {
                        setVagaSelecionadaId(null);
                        setPessoaAtivaId(null);
                      }}
                    >
                      <ArrowLeft className="mr-2 size-4" /> Voltar aos processos
                    </Button>
                    <h1 className="font-display text-3xl font-semibold">{vagaSelecionada.cargo}</h1>
                    <p className="mt-2 text-sm text-panel-label">
                      {vagaSelecionada.setor} <span className="mx-2">·</span>{" "}
                      <Badge variant={vagaSelecionada.status === "Ativo" ? "default" : "secondary"}>
                        {vagaSelecionada.status}
                      </Badge>
                      {vagaSelecionada.perfilDisc && vagaSelecionada.percentuaisDisc ? (
                        <>
                          <span className="mx-2">·</span>
                          <span className="mt-2 inline-flex flex-wrap items-center gap-1.5">
                            {PERFIS_DISC.map((perfil) => {
                              const tom = TONS_DISC[perfil.valor];
                              const ativo = perfil.valor === vagaSelecionada.perfilDisc;
                              return (
                                <span
                                  key={perfil.valor}
                                  title={`${perfil.valor}: ${vagaSelecionada.percentuaisDisc?.[perfil.valor] ?? 0}%`}
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tom.chip} ${ativo ? "" : "opacity-40"}`}
                                >
                                  <span className="grid size-4 place-items-center rounded-full bg-white/25 text-[0.6rem] font-bold">
                                    {perfil.atalho}
                                  </span>
                                  {perfil.valor}{" "}
                                  {vagaSelecionada.percentuaisDisc?.[perfil.valor] ?? 0}%
                                </span>
                              );
                            })}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex flex-wrap justify-end gap-2">
                      <ControleInscricoes
                        vaga={vagaSelecionada}
                        processando={inscricoesVaga.isPending}
                        onAlternar={(abertas) =>
                          inscricoesVaga.mutate({ id: vagaSelecionada.id, abertas })
                        }
                      />
                      <BotaoLinkInscricao vaga={vagaSelecionada} />
                    </div>
                    <p className="max-w-xs break-all text-right text-xs text-muted-foreground">
                      {vagaSelecionada.inscricoesAbertas &&
                      vagaSelecionada.status === "Ativo" &&
                      !vagaSelecionada.confidencial
                        ? linkInscricao(vagaSelecionada.id)
                        : "Inscrições fechadas: o link não aceita candidatos."}
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto pb-4">
                  <div className="flex min-w-max items-start gap-4">
                    {ETAPAS.map((etapa) => {
                      const itens = pessoas.filter((p) => p.etapa === etapa);
                      return (
                        <section
                          key={etapa}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            const id = e.dataTransfer.getData("text/plain");
                            if (id) moverPessoa(id, etapa);
                          }}
                          className="w-64 rounded-xl bg-muted/50 p-3"
                        >
                          <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-sm font-semibold">{etapa}</h2>
                            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900">
                              {itens.length}
                            </span>
                          </div>
                          <div className="min-h-36 space-y-2">
                            {itens.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                draggable
                                onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)}
                                onClick={() => setPessoaAtivaId(p.id)}
                                className="w-full cursor-grab rounded-lg border border-border bg-card p-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md active:cursor-grabbing"
                              >
                                <span className="block text-sm font-medium">{p.nome}</span>
                                <span className="mt-2 flex items-center gap-1.5 text-xs text-panel-label">
                                  <CalendarDays className="size-3.5" />
                                  {p.data}
                                </span>
                                {p.motivo && (
                                  <span className="mt-1 block text-xs font-semibold text-red-500">
                                    {p.motivo}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>
                {candidaturasQuery.isPending ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Carregando candidatos...
                  </p>
                ) : null}
                {candidaturasQuery.isError ? (
                  <p className="py-6 text-center text-sm text-destructive">
                    Não foi possível carregar os candidatos.
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="mb-2 flex items-center gap-2 text-sm font-medium text-brand">
                      <BriefcaseBusiness className="size-4" /> Recrutamento
                    </p>
                    <h1 className="font-display text-3xl font-semibold">Processos Seletivos</h1>
                    <p className="mt-2 text-sm text-panel-label">
                      Acompanhe suas vagas e candidatos em cada etapa.
                    </p>
                  </div>
                  <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
                    <div className="relative w-full sm:w-72">
                      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-panel-label" />
                      <Input
                        aria-label="Buscar cargo"
                        placeholder="Buscar por cargo..."
                        value={busca}
                        onChange={(e) => setBusca(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                    <Button
                      type="button"
                      className="shrink-0 rounded-full bg-brand px-5 text-slate-900 shadow hover:brightness-110 hover:text-slate-900"
                      onClick={() => setDialogoAberto(true)}
                    >
                      <Plus className="size-4" aria-hidden />
                      Abrir Processo Seletivo
                    </Button>
                  </div>
                </header>
                <div role="group" aria-label="Filtrar vagas" className="flex flex-wrap gap-2">
                  {(
                    [
                      [
                        "todos",
                        "Todos",
                        "border-brand bg-brand text-slate-900",
                        "border-slate-300 text-slate-700 hover:bg-slate-100",
                      ],
                      [
                        "ativos",
                        "Abertos",
                        "border-blue-600 bg-blue-600 text-white",
                        "border-blue-600 text-blue-600 hover:bg-blue-50",
                      ],
                      [
                        "fechados",
                        "Fechados",
                        "border-red-500 bg-red-500 text-white",
                        "border-red-500 text-red-500 hover:bg-red-50",
                      ],
                    ] as const
                  ).map(([valor, rotulo, ativoCls, inativoCls]) => (
                    <button
                      key={valor}
                      type="button"
                      aria-pressed={filtroStatus === valor}
                      onClick={() => setFiltroStatus(valor)}
                      className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${filtroStatus === valor ? ativoCls : inativoCls}`}
                    >
                      {rotulo}
                    </button>
                  ))}
                </div>
                <div className="mt-5 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cargo</TableHead>
                        <TableHead>Setor</TableHead>
                        <TableHead>Gestor</TableHead>
                        <TableHead>Nº de candidatos</TableHead>
                        <TableHead>Data de abertura</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Inscrição</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtradas.map((v) => (
                        <TableRow
                          key={v.id}
                          onClick={() => setVagaSelecionadaId(v.id)}
                          className="cursor-pointer"
                        >
                          <TableCell className="font-medium">{v.cargo}</TableCell>
                          <TableCell>{v.setor}</TableCell>
                          <TableCell>{v.gestor}</TableCell>
                          <TableCell>
                            <span className="flex items-center gap-2">
                              <Users className="size-4 text-muted-foreground" />
                              {v.candidatos}
                            </span>
                          </TableCell>
                          <TableCell>{v.abertura}</TableCell>
                          <TableCell>
                            <StatusToggle
                              ativo={v.status === "Ativo"}
                              rotulo={v.cargo}
                              onAlternar={() =>
                                statusVaga.mutate({
                                  id: v.id,
                                  status: v.status === "Ativo" ? "encerrada" : "ativa",
                                })
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-2">
                              <ControleInscricoes
                                vaga={v}
                                processando={inscricoesVaga.isPending}
                                onAlternar={(abertas) =>
                                  inscricoesVaga.mutate({ id: v.id, abertas })
                                }
                              />
                              <BotaoLinkInscricao vaga={v} />
                              {podeExcluirProcessosSeletivos(usuario) ? (
                                <button
                                  type="button"
                                  aria-label={`Excluir o processo ${v.cargo}`}
                                  disabled={excluirProcesso.isPending}
                                  onClick={(evento) => {
                                    evento.stopPropagation();
                                    if (
                                      window.confirm(
                                        `Excluir o processo de ${v.cargo}? As inscrições e os currículos e fotos dos candidatos serão apagados. Essa ação não pode ser desfeita.`,
                                      )
                                    )
                                      excluirProcesso.mutate(v.id);
                                  }}
                                  className="inline-flex items-center gap-2 rounded-md border border-destructive px-3 py-2 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                                >
                                  <Trash2 className="size-4" aria-hidden />
                                  Excluir
                                </button>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {vagasQuery.isPending ? (
                    <p className="py-12 text-center text-sm text-muted-foreground">
                      Carregando processos...
                    </p>
                  ) : null}
                  {vagasQuery.isError ? (
                    <p className="py-12 text-center text-sm text-destructive">
                      Não foi possível carregar os processos.
                    </p>
                  ) : null}
                  {!vagasQuery.isPending && filtradas.length === 0 && (
                    <p className="py-12 text-center text-sm text-muted-foreground">
                      Nenhum processo encontrado{busca ? <> para “{busca}”</> : null}.
                    </p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
        <Sheet
          open={!!pessoaAtiva}
          onOpenChange={(open) => {
            if (!open) {
              setPessoaAtivaId(null);
              setVerDisc(false);
            }
          }}
        >
          <SheetContent
            id="painel-ficha"
            className={`w-full overflow-y-auto p-0 ${verDisc ? "" : "sm:max-w-2xl"}`}
            style={verDisc ? { width: "min(96vw, 1200px)", maxWidth: "96vw" } : undefined}
          >
            <SheetHeader className="nao-imprimir space-y-0 bg-brand px-6 py-4 text-left">
              <SheetTitle className="text-base font-semibold text-slate-900">
                Ficha do candidato
              </SheetTitle>
              <SheetDescription className="sr-only">Detalhes da candidatura</SheetDescription>
            </SheetHeader>
            {pessoaAtiva && verDisc && lerDisc(pessoaAtiva.discCodigo) ? (
              <div className="min-w-0 overflow-x-auto px-6 pb-8 pt-6">
                <div className="nao-imprimir mb-6 flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display text-xl font-bold">
                    Teste DISC · {pessoaAtiva.nome}
                  </h2>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => imprimirRelatorio(document.getElementById("impressao-disc"))}
                    >
                      Imprimir
                    </Button>
                    <Button variant="outline" onClick={() => setVerDisc(false)}>
                      <ArrowLeft className="mr-2 size-4" /> Voltar à ficha
                    </Button>
                  </div>
                </div>
                {/* O relatório foi feito para fundo claro: o texto fica escuro mesmo dentro do painel escuro. */}
                <div id="impressao-disc" className="text-slate-900">
                  <RelatorioDisc doc={lerDisc(pessoaAtiva.discCodigo) as DocDisc} />
                </div>
              </div>
            ) : (
              pessoaAtiva && (
                <div className="px-6 pb-8 pt-6">
                  <div className="flex items-center gap-5 border-b border-border pb-6">
                    <FotoCandidato candidaturaId={pessoaAtiva.id} />
                    <div className="min-w-0 space-y-2">
                      <h2 className="break-words font-display text-2xl font-bold">
                        {pessoaAtiva.nome}
                      </h2>
                      <span className="inline-block rounded-full bg-amber-400/20 px-3 py-0.5 text-xs font-semibold text-amber-400">
                        Etapa: {pessoaAtiva.etapa}
                      </span>
                      <p className="text-xs text-panel-label">Candidatura em {pessoaAtiva.data}</p>
                    </div>
                  </div>
                  <section className="space-y-3 border-b border-border py-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-brand">
                      Contato
                    </h3>
                    <dl className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-xs text-panel-label">Telefone</dt>
                        <dd className="font-semibold">{formatarTelefone(pessoaAtiva.telefone)}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-panel-label">E-mail</dt>
                        <dd className="break-all font-semibold">{pessoaAtiva.email || "—"}</dd>
                      </div>
                    </dl>
                  </section>
                  <section className="space-y-3 border-b border-border py-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-brand">
                      Dados pessoais
                    </h3>
                    <dl className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-xs text-panel-label">Nascimento</dt>
                        <dd className="font-semibold">{pessoaAtiva.dataNascimento}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-panel-label">Idade</dt>
                        <dd className="font-semibold">{idadeDe(pessoaAtiva.dataNascimento)}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-xs text-panel-label">Endereço</dt>
                        <dd className="font-semibold">{pessoaAtiva.endereco || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-panel-label">Bairro</dt>
                        <dd className="font-semibold">{pessoaAtiva.bairro || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-panel-label">Cidade</dt>
                        <dd className="font-semibold">{pessoaAtiva.cidade || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-panel-label">CEP</dt>
                        <dd className="font-semibold">{pessoaAtiva.cep || "—"}</dd>
                      </div>
                    </dl>
                  </section>
                  <section className="space-y-4 border-b border-border py-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-brand">
                      Informações de seleção
                    </h3>
                    <div className="space-y-1">
                      <p className="text-xs text-panel-label">Objetivo profissional</p>
                      <p className="whitespace-pre-wrap text-sm font-semibold">
                        {pessoaAtiva.motivacao || "Não respondido"}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-panel-label">Soft skills</p>
                      <p className="whitespace-pre-wrap text-sm font-semibold">
                        {pessoaAtiva.softSkills || "Não informado"}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-panel-label">Hard skills</p>
                      <p className="whitespace-pre-wrap text-sm font-semibold">
                        {pessoaAtiva.hardSkills || "Não informado"}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-panel-label">Experiência na área</p>
                      <p className="text-sm font-semibold">
                        {pessoaAtiva.experienciaNaArea === null
                          ? "Não respondido"
                          : pessoaAtiva.experienciaNaArea
                            ? `Sim, ${pessoaAtiva.tempoExperiencia || "tempo não informado"}`
                            : "Não"}
                      </p>
                      {pessoaAtiva.descricaoExperiencia ? (
                        <p className="whitespace-pre-wrap text-sm">
                          {pessoaAtiva.descricaoExperiencia}
                        </p>
                      ) : null}
                    </div>
                    <dl className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-xs text-panel-label">Teste DISC</dt>
                        <dd className="font-semibold">
                          <ResumoDisc
                            codigo={pessoaAtiva.discCodigo}
                            aoVer={() => setVerDisc(true)}
                          />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-panel-label">
                          Guardar dados para futuras entrevistas
                        </dt>
                        <dd className="font-semibold">
                          {pessoaAtiva.autorizaArmazenamento ? "Sim" : "Não"}
                        </dd>
                      </div>
                    </dl>
                  </section>
                  <section className="space-y-3 border-b border-border py-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-brand">
                      Arquivos
                    </h3>
                    {pessoaAtiva.temCurriculo ? (
                      <button
                        type="button"
                        onClick={() => abrirCurriculo(pessoaAtiva.id)}
                        className="flex items-center gap-3 text-left text-sm text-brand underline"
                      >
                        <FileText className="size-4" />
                        Abrir currículo
                      </button>
                    ) : (
                      <p className="flex items-center gap-3 text-sm text-panel-label">
                        <FileText className="size-4" />
                        Sem currículo enviado
                      </p>
                    )}
                  </section>
                  <section className="space-y-4 pt-6">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-brand">
                      Acompanhamento
                    </h3>
                    <div>
                      <label htmlFor="etapa" className="mb-2 block text-xs text-panel-label">
                        Etapa atual
                      </label>
                      <select
                        id="etapa"
                        value={pessoaAtiva.etapa}
                        onChange={(e) => moverPessoa(pessoaAtiva.id, e.target.value as Etapa)}
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        {ETAPAS.map((e) => (
                          <option key={e}>{e}</option>
                        ))}
                      </select>
                    </div>
                    {pessoaAtiva.etapa === "Entrevista" && pessoaAtiva.entrevista && (
                      <div className="space-y-1 rounded-lg border border-brand/40 bg-brand/5 p-3 text-sm">
                        <p className="font-semibold text-brand">
                          Entrevista: {formatarDataIso(pessoaAtiva.entrevista.data)} às{" "}
                          {pessoaAtiva.entrevista.horario}
                        </p>
                        <p>Local: {pessoaAtiva.entrevista.local}</p>
                        {pessoaAtiva.entrevista.levar ? (
                          <p className="whitespace-pre-wrap">
                            Levar: {pessoaAtiva.entrevista.levar}
                          </p>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            setEntrevistando({
                              id: pessoaAtiva.id,
                              dados: pessoaAtiva.entrevista ?? ENTREVISTA_VAZIA,
                            })
                          }
                          className="pt-1 text-xs font-semibold text-brand underline"
                        >
                          Editar dados da entrevista
                        </button>
                      </div>
                    )}
                    {pessoaAtiva.etapa === "Reprovado" && pessoaAtiva.motivo && (
                      <div className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 text-sm">
                        <p className="font-semibold text-red-500">Motivo: {pessoaAtiva.motivo}</p>
                        <p className="mt-1 whitespace-pre-wrap">{pessoaAtiva.justificativa}</p>
                      </div>
                    )}
                    {pessoaAtiva.etapa === "Contratado" && (
                      <div className="rounded-lg border border-amber-400/40 bg-amber-400/5 p-3 text-sm">
                        <p className="font-semibold text-amber-400">
                          Perfil e conta criados sem senha.
                        </p>
                        <button
                          type="button"
                          onClick={() => desfazer.mutate(pessoaAtiva.id)}
                          disabled={desfazer.isPending}
                          className="pt-1 text-xs font-semibold text-red-400 underline disabled:opacity-40"
                        >
                          Desfazer contratação
                        </button>
                      </div>
                    )}
                    <div>
                      <label htmlFor="observacoes" className="mb-2 block text-xs text-panel-label">
                        Observações
                      </label>
                      <Textarea
                        id="observacoes"
                        rows={5}
                        placeholder="Adicione observações sobre este candidato..."
                        value={pessoaAtiva.observacoes}
                        onChange={(e) =>
                          atualizarAcompanhamento(pessoaAtiva.id, { observacoes: e.target.value })
                        }
                        onBlur={(e) => gravarEtapa(pessoaAtiva.id, { observacoes: e.target.value })}
                      />
                    </div>
                  </section>
                  {podeExcluirCandidaturas(usuario) ? (
                    <section className="pt-6">
                      <button
                        type="button"
                        disabled={excluirCandidatura.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Excluir a inscrição de ${pessoaAtiva.nome}? A ficha, a foto e o currículo serão apagados. Essa ação não pode ser desfeita.`,
                            )
                          )
                            excluirCandidatura.mutate(pessoaAtiva.id);
                        }}
                        className="rounded-md border border-destructive px-4 py-2 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                      >
                        {excluirCandidatura.isPending ? "Excluindo..." : "Excluir inscrição"}
                      </button>
                    </section>
                  ) : null}
                </div>
              )
            )}
          </SheetContent>
        </Sheet>
        {entrevistando && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="presentation"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="entrevista-titulo"
              className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-panel-active bg-panel p-5 shadow-2xl"
            >
              <h2 id="entrevista-titulo" className="font-display text-xl font-semibold text-white">
                Agendar entrevista
              </h2>
              <p className="mt-1 text-sm text-white/80">
                Informe os dados da entrevista com{" "}
                <strong>{pessoas.find((p) => p.id === entrevistando.id)?.nome}</strong>.
              </p>
              <div className="mt-4 grid gap-4">
                <div className="grid content-start gap-4">
                  <label className="grid gap-1.5 text-sm font-semibold text-white">
                    <span>
                      Local da entrevista <span className="text-destructive">*</span>
                    </span>
                    <input
                      value={entrevistando.dados.local}
                      onChange={(e) =>
                        setEntrevistando({
                          ...entrevistando,
                          dados: { ...entrevistando.dados, local: e.target.value },
                        })
                      }
                      maxLength={300}
                      placeholder="Endereço, sala ou link da videochamada"
                      className="h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1.5 text-sm font-semibold text-white">
                      <span>
                        Data <span className="text-destructive">*</span>
                      </span>
                      <input
                        type="date"
                        value={entrevistando.dados.data}
                        onChange={(e) =>
                          setEntrevistando({
                            ...entrevistando,
                            dados: { ...entrevistando.dados, data: e.target.value },
                          })
                        }
                        className="h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      />
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold text-white">
                      <span>
                        Horário <span className="text-destructive">*</span>
                      </span>
                      <input
                        type="time"
                        value={entrevistando.dados.horario}
                        onChange={(e) =>
                          setEntrevistando({
                            ...entrevistando,
                            dados: { ...entrevistando.dados, horario: e.target.value },
                          })
                        }
                        className="h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      />
                    </label>
                  </div>
                  <label className="grid gap-1.5 text-sm font-semibold text-white">
                    <span>O que o participante precisa trazer</span>
                    <textarea
                      rows={3}
                      value={entrevistando.dados.levar}
                      onChange={(e) =>
                        setEntrevistando({
                          ...entrevistando,
                          dados: { ...entrevistando.dados, levar: e.target.value },
                        })
                      }
                      maxLength={1000}
                      placeholder="Ex.: documento com foto, currículo impresso, portfólio..."
                      className="w-full rounded-lg border border-panel-active bg-background px-3 py-2 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand"
                    />
                  </label>
                </div>
                <div className="grid content-start gap-4">
                  <fieldset className="grid gap-2">
                    <legend className="text-sm font-semibold text-white">
                      Líderes envolvidos (recebem o e-mail com a entrevista)
                    </legend>
                    <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border border-panel-active bg-background p-3">
                      {(lideresQuery.data ?? []).length === 0 ? (
                        <p className="text-xs text-white/60">Nenhum líder cadastrado.</p>
                      ) : null}
                      {(lideresQuery.data ?? []).map((lider) => {
                        const marcados = entrevistando.dados.lideres ?? [];
                        return (
                          <label
                            key={lider.email}
                            className="flex items-center gap-2 text-sm text-white"
                          >
                            <input
                              type="checkbox"
                              checked={marcados.includes(lider.email)}
                              onChange={(e) =>
                                setEntrevistando({
                                  ...entrevistando,
                                  dados: {
                                    ...entrevistando.dados,
                                    lideres: e.target.checked
                                      ? [...marcados, lider.email]
                                      : marcados.filter((m) => m !== lider.email),
                                  },
                                })
                              }
                            />
                            <span>{lider.nome}</span>
                            <span className="text-xs text-white/60">{lider.email}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  <label className="grid gap-1.5 text-sm font-semibold text-white">
                    <span>Mensagem para o participante</span>
                    <textarea
                      rows={4}
                      value={entrevistando.dados.mensagem}
                      onChange={(e) =>
                        setEntrevistando({
                          ...entrevistando,
                          dados: { ...entrevistando.dados, mensagem: e.target.value },
                        })
                      }
                      maxLength={1000}
                      className="w-full rounded-lg border border-panel-active bg-background px-3 py-2 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand"
                    />
                  </label>
                  <p className="text-xs text-white/60">
                    Já vem com uma mensagem de boa sorte; edite como preferir.
                  </p>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEntrevistando(null)}
                  className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarEntrevista}
                  disabled={
                    !entrevistando.dados.local.trim() ||
                    !entrevistando.dados.data ||
                    !entrevistando.dados.horario
                  }
                  className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Confirmar entrevista
                </button>
              </div>
            </div>
          </div>
        )}
        {reprovando && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="presentation"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reprovacao-titulo"
              className="w-full max-w-md rounded-2xl border border-panel-active bg-panel p-6 shadow-2xl"
            >
              <h2 id="reprovacao-titulo" className="font-display text-xl font-semibold text-white">
                Reprovar candidato
              </h2>
              <p className="mt-1 text-sm text-white/80">
                Informe o motivo e por que a pessoa foi reprovada.
              </p>
              <div className="mt-5 grid gap-4">
                <label className="grid gap-1.5 text-sm font-semibold text-white">
                  <span>
                    Motivo <span className="text-destructive">*</span>
                  </span>
                  <select
                    value={reprovando.motivo}
                    onChange={(e) =>
                      setReprovando({ ...reprovando, motivo: e.target.value as MotivoReprovacao })
                    }
                    className="h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <option value="">Selecione um motivo</option>
                    {MOTIVOS_REPROVACAO.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-white">
                  <span>
                    Por que a pessoa foi reprovada? <span className="text-destructive">*</span>
                  </span>
                  <textarea
                    rows={4}
                    value={reprovando.justificativa}
                    onChange={(e) =>
                      setReprovando({ ...reprovando, justificativa: e.target.value })
                    }
                    placeholder="Descreva o motivo com detalhes..."
                    className="w-full rounded-lg border border-panel-active bg-background px-3 py-2 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand"
                  />
                </label>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReprovando(null)}
                  className="rounded-lg border border-panel-active px-4 py-2 text-sm font-semibold text-white transition hover:bg-panel-active"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarReprovacao}
                  disabled={!reprovando.motivo || !reprovando.justificativa.trim()}
                  className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Confirmar reprovação
                </button>
              </div>
            </div>
          </div>
        )}
        {emailando &&
          vagaSelecionada &&
          (() => {
            const candidato = pessoas.find((p) => p.id === emailando.id);
            if (!candidato) return null;
            return (
              <EmailCandidatoDialog
                key={`${emailando.id}:${emailando.etapa}`}
                etapa={emailando.etapa}
                candidatoNome={candidato.nome}
                candidatoEmail={candidato.email}
                cargo={vagaSelecionada.cargo}
                entrevista={emailando.entrevista}
                enviando={enviandoEmail}
                onEnviar={enviarEmail}
                onNaoEnviar={() => setEmailando(null)}
              />
            );
          })()}
        <AbrirProcessoDialog
          open={dialogoAberto}
          onOpenChange={setDialogoAberto}
          onCriar={(novo) => abrirProcesso.mutate(novo)}
        />
      </main>
    </div>
  );
}
