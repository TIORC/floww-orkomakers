import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { aplicarSomenteAtivos } from "@/lib/desligamento";
import {
  avaliarFerias,
  ciclosAte,
  cicloDaData,
  dataDeTexto,
  dataParaIso,
  idadeEm,
  sobrepoe,
  validarFracionamento,
  type AvaliacaoCiclo,
  type PeriodoGozo,
} from "@/lib/ferias-ciclos";

// A tipagem gerada do banco ainda não inclui as tabelas de férias.
const db = supabase as unknown as SupabaseClient<any>;

export const INTERVALOS_PADRAO = [90, 60, 30, 15];

export type PessoaFerias = {
  email: string;
  nome: string;
  setor: string;
  cargo: string;
  liderDireto: string;
  gestorEmail: string;
  admissao: string; // dd/mm/aaaa, como vem do cadastro
  nascimento: string; // dd/mm/aaaa
};

export type GozoRegistrado = {
  id: string;
  email: string;
  inicio: Date;
  fim: Date;
  status: "programada" | "gozada" | "cancelada";
  criadoPor: string;
  motivoCancelamento: string;
};

export type DireitoRegistrado = { email: string; cicloInicio: string; dias: number };

export type DadosFerias = {
  pessoas: PessoaFerias[];
  gozos: GozoRegistrado[];
  direitos: DireitoRegistrado[];
  intervalos: number[];
};

function texto(linha: Record<string, unknown>, campo: string): string {
  const valor = linha[campo];
  return typeof valor === "string" ? valor : "";
}

export async function buscarDadosFerias(): Promise<DadosFerias> {
  const [pessoasRes, gozosRes, programadasRes, direitosRes, configRes] = await Promise.all([
    aplicarSomenteAtivos(
      db
        .from("colaboradores_importados")
        .select(
          "email, nome, nome_completo, departamento, cargo_visivel, cargo, gestor_direto, gestor_direto_email, data_admissao, data_nascimento, situacao, desligamento, ultimo_dia_trabalhado",
        ),
    ).order("nome", { ascending: true }),
    db.from("ferias_usufrutos").select("id, colaborador_email, inicio, fim, status, criado_por, motivo_cancelamento"),
    db.from("ferias_programadas").select("id, colaborador_email, inicio, fim, programado_por_email"),
    db.from("ferias_direitos").select("colaborador_email, ciclo_inicio, dias_direito"),
    db.from("ferias_alertas_config").select("dias").eq("id", "padrao").maybeSingle(),
  ]);
  for (const res of [pessoasRes, gozosRes, programadasRes, direitosRes, configRes]) {
    if (res.error) throw res.error;
  }

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const pessoas: PessoaFerias[] = ((pessoasRes.data ?? []) as Record<string, unknown>[]).map((linha) => ({
    email: texto(linha, "email"),
    nome: texto(linha, "nome_completo") || texto(linha, "nome"),
    setor: texto(linha, "departamento"),
    cargo: texto(linha, "cargo_visivel") || texto(linha, "cargo"),
    liderDireto: texto(linha, "gestor_direto"),
    gestorEmail: texto(linha, "gestor_direto_email"),
    admissao: texto(linha, "data_admissao"),
    nascimento: texto(linha, "data_nascimento"),
  }));

  // Gozos registrados pelo RH.
  const gozos: GozoRegistrado[] = [];
  for (const linha of (gozosRes.data ?? []) as Record<string, unknown>[]) {
    const inicio = dataDeTexto(texto(linha, "inicio"));
    const fim = dataDeTexto(texto(linha, "fim"));
    if (!inicio || !fim) continue;
    gozos.push({
      id: texto(linha, "id"),
      email: texto(linha, "colaborador_email"),
      inicio,
      fim,
      status: texto(linha, "status") as GozoRegistrado["status"],
      criadoPor: texto(linha, "criado_por"),
      motivoCancelamento: texto(linha, "motivo_cancelamento"),
    });
  }

  // Programações antigas (tabela ferias_programadas). Sem status: já terminadas viram gozadas.
  for (const linha of (programadasRes.data ?? []) as Record<string, unknown>[]) {
    const inicio = dataDeTexto(texto(linha, "inicio"));
    const fim = dataDeTexto(texto(linha, "fim"));
    if (!inicio || !fim) continue;
    gozos.push({
      id: `programacao-${texto(linha, "id")}`,
      email: texto(linha, "colaborador_email"),
      inicio,
      fim,
      status: fim < hoje ? "gozada" : "programada",
      criadoPor: texto(linha, "programado_por_email"),
      motivoCancelamento: "",
    });
  }

  const direitos: DireitoRegistrado[] = ((direitosRes.data ?? []) as Record<string, unknown>[]).map((linha) => ({
    email: texto(linha, "colaborador_email"),
    cicloInicio: texto(linha, "ciclo_inicio"),
    dias: Number(linha["dias_direito"] ?? 30),
  }));

  const configuracao = configRes.data as { dias?: number[] } | null;
  const intervalos = Array.isArray(configuracao?.dias) ? configuracao.dias : INTERVALOS_PADRAO;

  return { pessoas, gozos, direitos, intervalos };
}

function periodosDaPessoa(email: string, gozos: GozoRegistrado[]): PeriodoGozo[] {
  const chave = email.toLowerCase();
  return gozos
    .filter((gozo) => gozo.email.toLowerCase() === chave)
    .map((gozo) => ({ inicio: gozo.inicio, fim: gozo.fim, status: gozo.status }));
}

// Situação de férias de uma pessoa, ciclo a ciclo. Null se a admissão não for uma data válida.
export function avaliarPessoa(pessoa: PessoaFerias, dados: DadosFerias, hoje: Date): AvaliacaoCiclo[] | null {
  const admissao = dataDeTexto(pessoa.admissao);
  if (!admissao) return null;
  const chave = pessoa.email.toLowerCase();
  const direitos = new Map(
    dados.direitos
      .filter((direito) => direito.email.toLowerCase() === chave)
      .map((direito) => [direito.cicloInicio, direito.dias]),
  );
  return avaliarFerias({
    admissao,
    hoje,
    direitos,
    periodos: periodosDaPessoa(pessoa.email, dados.gozos),
    intervalos: dados.intervalos,
  });
}

export type NovoGozo = { inicio: Date; fim: Date; status: "programada" | "gozada" };

// Valida um novo gozo antes de gravar. Devolve erros (bloqueiam) e avisos (informam).
export function validarNovoGozo(params: {
  pessoa: PessoaFerias;
  dados: DadosFerias;
  novo: NovoGozo;
  hoje: Date;
}): { erros: string[]; avisos: string[]; cicloInicio: string | null } {
  const { pessoa, dados, novo, hoje } = params;
  const erros: string[] = [];
  const avisos: string[] = [];

  if (novo.fim < novo.inicio) erros.push("A data final é anterior à data inicial.");

  const admissao = dataDeTexto(pessoa.admissao);
  if (!admissao) {
    erros.push("A admissão desta pessoa não está cadastrada. Preencha a data de admissão antes de registrar férias.");
    return { erros, avisos, cicloInicio: null };
  }

  const ciclos = ciclosAte(admissao, novo.fim > hoje ? novo.fim : hoje);
  const ciclo = cicloDaData(ciclos, novo.inicio);
  if (!ciclo) {
    erros.push("O período começa antes da admissão.");
    return { erros, avisos, cicloInicio: null };
  }

  const periodos = periodosDaPessoa(pessoa.email, dados.gozos);
  if (sobrepoe(novo, periodos)) {
    erros.push("Este período se sobrepõe a outro já registrado para esta pessoa.");
  }

  const chave = pessoa.email.toLowerCase();
  const direito =
    dados.direitos.find(
      (item) => item.email.toLowerCase() === chave && item.cicloInicio === dataParaIso(ciclo.aquisitivoInicio),
    )?.dias ?? 30;

  const doCiclo = periodos.filter(
    (periodo) => periodo.status !== "cancelada" && cicloDaData(ciclos, periodo.inicio) === ciclo,
  );

  const nascimento = dataDeTexto(pessoa.nascimento);
  let fracionamentoPermitido = true;
  if (nascimento) {
    const idade = idadeEm(nascimento, novo.inicio);
    fracionamentoPermitido = idade >= 18 && idade <= 50;
  } else {
    avisos.push("Data de nascimento não informada: não foi possível checar a regra de fracionamento por idade.");
  }

  if (novo.fim >= novo.inicio) {
    erros.push(
      ...validarFracionamento({
        periodosDoCiclo: [...doCiclo, { inicio: novo.inicio, fim: novo.fim }],
        direito,
        fracionamentoPermitido,
      }),
    );
  }

  if (novo.inicio > ciclo.concessivoFim) {
    avisos.push("O período começa depois do prazo concessivo: a empresa fica sujeita ao pagamento em dobro (art. 137).");
  }

  return { erros, avisos, cicloInicio: dataParaIso(ciclo.aquisitivoInicio) };
}

export async function registrarGozo(params: {
  email: string;
  nome: string;
  ciclo: string;
  novo: NovoGozo;
  registradoPor: string;
}) {
  const { error } = await db.from("ferias_usufrutos").insert({
    colaborador_email: params.email,
    ciclo_inicio: params.ciclo,
    inicio: dataParaIso(params.novo.inicio),
    fim: dataParaIso(params.novo.fim),
    status: params.novo.status,
    criado_por: params.registradoPor,
  });
  if (error) throw error;
}

// Não apaga: marca como cancelado, com motivo e autor, para manter o histórico.
export async function cancelarGozo(id: string, motivo: string, canceladoPor: string) {
  const { error } = await db
    .from("ferias_usufrutos")
    .update({
      status: "cancelada",
      motivo_cancelamento: motivo,
      cancelado_por: canceladoPor,
      cancelado_em: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function salvarDireito(params: {
  email: string;
  ciclo: string;
  dias: number;
  motivo: string;
  ajustadoPor: string;
}) {
  const { error } = await db.from("ferias_direitos").upsert({
    colaborador_email: params.email,
    ciclo_inicio: params.ciclo,
    dias_direito: params.dias,
    motivo_ajuste: params.motivo,
    ajustado_por: params.ajustadoPor,
    ajustado_em: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function salvarIntervalos(dias: number[], atualizadoPor: string) {
  const { error } = await db.from("ferias_alertas_config").upsert({
    id: "padrao",
    dias,
    atualizado_por: atualizadoPor,
    atualizado_em: new Date().toISOString(),
  });
  if (error) throw error;
}
