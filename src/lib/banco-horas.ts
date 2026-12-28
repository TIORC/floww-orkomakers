import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { ehContaDeTeste } from "@/lib/contas-de-teste";
import { estaDesligado } from "@/lib/desligamento";
import { limparDepartamento, type EspelhoPonto } from "@/lib/espelho-ponto";

// A tipagem gerada do banco ainda não inclui as tabelas do banco de horas.
const db = supabase as unknown as SupabaseClient<any>;

// Uma linha da planilha: um colaborador em um período. Todos os horários são minutos.
// Regiões do banco de horas. Vêm do campo "unidade" do cadastro (ver regiaoDaUnidade).
export const REGIOES = ["Maracás", "Jequié", "Jaguaquara"] as const;

// Região pelo texto da unidade, igual à função regiao_banco_horas do banco. Sem região reconhecida, retorna "".
export function regiaoDaUnidade(unidade: string | undefined): string {
  const n = normalizarNome(unidade ?? "");
  if (n.includes("MARACAS")) return "Maracás";
  if (n.includes("JEQUIE")) return "Jequié";
  if (n.includes("JAGUAQUARA")) return "Jaguaquara";
  return "";
}

export type EspelhoSalvo = {
  id: string;
  funcionario: string;
  cargo: string;
  departamento: string;
  // Região do colaborador pelo cadastro ("" quando não está no cadastro ou sem região).
  regiao?: string;
  periodoInicio: string;
  periodoFim: string;
  // "2026-10": o mês em que o período termina.
  mes: string;
  // Calculados a partir do PDF do espelho.
  horasExtras: number;
  horasFaltas: number;
  trabalhado: number;
  // Saldo anterior em uso: o digitado pelo RH ou, se não houver, o banco de horas do período anterior.
  saldoAnterior: number;
  // O que o RH digitou. Null quer dizer "automático".
  saldoManual: number | null;
  // Digitados pelo RH. Horas para compensar têm sinal; horas a pagar/descontar é sempre negativo.
  pagarDescontar: number;
  compensar: number;
  observacao: string;
};

// Campos que o RH edita na tela, com o nome da coluna no banco. As três horas vêm do PDF, mas podem ser corrigidas.
const COLUNA_DO_CAMPO = {
  horasExtras: "horas_extras_min",
  horasFaltas: "horas_faltas_min",
  trabalhado: "horas_trabalhadas_min",
  saldoAnterior: "saldo_anterior_min",
  pagarDescontar: "horas_pagar_desc_min",
  compensar: "horas_compensar_min",
  observacao: "observacao",
} as const;

export type CampoEditavel = keyof typeof COLUNA_DO_CAMPO;

type LinhaEspelho = {
  id: string;
  colaborador_nome: string;
  colaborador_cargo: string;
  colaborador_departamento: string;
  periodo_inicio: string;
  periodo_fim: string;
  mes_referencia: string;
  horas_extras_min: number;
  horas_faltas_min: number;
  horas_trabalhadas_min: number;
  saldo_anterior_min: number | null;
  horas_pagar_desc_min: number;
  horas_compensar_min: number;
  observacao: string;
};

// O banco de horas do mês, como na planilha: saldo anterior + horas extras - horas faltas.
export function bancoDeHoras(
  espelho: Pick<EspelhoSalvo, "saldoAnterior" | "horasExtras" | "horasFaltas">,
) {
  return espelho.saldoAnterior + espelho.horasExtras - espelho.horasFaltas;
}

// Nome sem acento, em maiúsculas e com espaços simples, para comparar "Vitória" com "VITORIA".
export function normalizarNome(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

// Dados do cadastro de colaboradores usados no banco de horas.
export type DadosCadastro = {
  departamento: string;
  cargo: string;
  desligado: boolean;
  unidade?: string;
};

// Cargo e departamento do cadastro de colaboradores (casando pelo nome) valem mais que os gravados no espelho, que são
// só uma cópia da planilha e ficam desatualizados. Sem correspondência (ou campo vazio no cadastro), fica o do espelho.
export function completarComCadastro(
  espelhos: EspelhoSalvo[],
  cadastro: Map<string, DadosCadastro>,
): EspelhoSalvo[] {
  return (
    espelhos
      // Quem foi desligado não aparece no banco de horas, igual ao Cadastro e Desligamento. Quem não está no cadastro fica.
      .filter((e) => !cadastro.get(normalizarNome(e.funcionario))?.desligado)
      .map((e) => {
        const doCadastro = cadastro.get(normalizarNome(e.funcionario));
        if (!doCadastro) return e;
        return {
          ...e,
          departamento: doCadastro.departamento || e.departamento,
          cargo: doCadastro.cargo || e.cargo,
          regiao: regiaoDaUnidade(doCadastro.unidade),
        };
      })
  );
}

// Encadeia os saldos: o saldo anterior de um período é o banco de horas do período anterior do mesmo colaborador,
// a menos que o RH tenha digitado outro valor. Corrigir um mês corrige os seguintes, porque tudo é recalculado.
export function encadearSaldos(espelhos: EspelhoSalvo[]): EspelhoSalvo[] {
  const efetivos = new Map<string, EspelhoSalvo>();
  const porColaborador = new Map<string, EspelhoSalvo[]>();
  for (const e of espelhos) {
    const chave = normalizarNome(e.funcionario);
    porColaborador.set(chave, [...(porColaborador.get(chave) ?? []), e]);
  }
  for (const periodos of porColaborador.values()) {
    periodos.sort((a, b) => a.periodoInicio.localeCompare(b.periodoInicio));
    let anterior: EspelhoSalvo | undefined;
    for (const e of periodos) {
      const automatico = anterior ? bancoDeHoras(anterior) : 0;
      const atual = { ...e, saldoAnterior: e.saldoManual ?? automatico };
      efetivos.set(e.id, atual);
      anterior = atual;
    }
  }
  return espelhos.map((e) => efetivos.get(e.id) ?? e);
}

const MS_DIA = 24 * 60 * 60 * 1000;

function paraIso(data: Date) {
  return data.toISOString().slice(0, 10);
}

// Um mês depois, no mesmo dia (ou no último dia do mês, se ele não existir): 2026-10-20 vira 2026-11-20.
function maisUmMes(iso: string) {
  const [ano = 0, mes = 1, dia = 1] = iso.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return paraIso(new Date(Date.UTC(ano, mes, Math.min(dia, ultimoDia))));
}

function diaSeguinte(iso: string) {
  return paraIso(new Date(Date.parse(iso) + MS_DIA));
}

export type NovoPeriodo = Pick<
  EspelhoSalvo,
  "funcionario" | "cargo" | "departamento" | "periodoInicio" | "periodoFim"
>;

// Dois períodos se sobrepõem quando um começa antes de o outro terminar. Datas ISO comparam como texto.
export function periodosSobrepostos(
  a: Pick<EspelhoSalvo, "periodoInicio" | "periodoFim">,
  b: Pick<EspelhoSalvo, "periodoInicio" | "periodoFim">,
) {
  return a.periodoInicio <= b.periodoFim && b.periodoInicio <= a.periodoFim;
}

// Regra da importação: o PDF mais recente (o último da lista) é o certo. Entre os períodos do mesmo colaborador que
// se sobrepõem, só o último fica. Lotes com dois PDFs do mesmo colaborador e período também caem nessa regra.
export function maisRecentesSemSobreposicao<
  T extends Pick<EspelhoPonto, "funcionario" | "periodoInicio" | "periodoFim">,
>(itens: T[]): T[] {
  let mantidos: T[] = [];
  for (const item of itens) {
    const nome = normalizarNome(item.funcionario);
    mantidos = [
      ...mantidos.filter(
        (m) => !(normalizarNome(m.funcionario) === nome && periodosSobrepostos(m, item)),
      ),
      item,
    ];
  }
  return mantidos;
}

const chaveDoPeriodo = (e: NovoPeriodo) =>
  `${normalizarNome(e.funcionario)}|${e.periodoInicio}|${e.periodoFim}`;

// Períodos que já deveriam existir e ainda não existem. Quando o último período termina, o seguinte começa no dia
// seguinte e dura um mês (21/09 a 20/10 é seguido de 21/10 a 20/11). Cada colaborador do último período ganha
// uma linha zerada, e o saldo anterior dela vem do cálculo automático. "hoje" é uma data ISO (2026-10-26).
export function novosPeriodos(espelhos: EspelhoSalvo[], hoje: string): NovoPeriodo[] {
  if (espelhos.length === 0) return [];
  const existentes = new Set(espelhos.map(chaveDoPeriodo));

  // Seguem quem tem espelho no último período ou no anterior (quem saiu antes disso não ganha linha nova).
  const fins = [...new Set(espelhos.map((e) => e.periodoFim))].sort().reverse();
  const corte = fins[1] ?? fins[0] ?? "";
  const maisRecente = new Map<string, EspelhoSalvo>();
  for (const e of espelhos) {
    const chave = normalizarNome(e.funcionario);
    const atual = maisRecente.get(chave);
    if (!atual || e.periodoFim > atual.periodoFim) maisRecente.set(chave, e);
  }
  const colaboradores = [...maisRecente.values()].filter((e) => e.periodoFim >= corte);

  // Quem já tem um período que se sobrepõe ao novo (um PDF importado com outras datas, por exemplo) não ganha zerado em cima.
  const periodosDoColaborador = new Map<string, EspelhoSalvo[]>();
  for (const e of espelhos) {
    const chave = normalizarNome(e.funcionario);
    periodosDoColaborador.set(chave, [...(periodosDoColaborador.get(chave) ?? []), e]);
  }

  const criados: NovoPeriodo[] = [];
  // Parte do período anterior ao último, para completar quem ficou de fora do último; os que já existem são pulados.
  let fimAtual = corte;
  // O limite evita laço infinito se a data de hoje vier errada.
  for (let rodada = 0; rodada < 24; rodada++) {
    const inicio = diaSeguinte(fimAtual);
    if (inicio > hoje) break;
    fimAtual = maisUmMes(fimAtual);
    for (const e of colaboradores) {
      const novo: NovoPeriodo = {
        funcionario: e.funcionario,
        cargo: e.cargo,
        departamento: e.departamento,
        periodoInicio: inicio,
        periodoFim: fimAtual,
      };
      const doColaborador = periodosDoColaborador.get(normalizarNome(novo.funcionario)) ?? [];
      const sobrepoe = doColaborador.some((p) => periodosSobrepostos(p, novo));
      if (!existentes.has(chaveDoPeriodo(novo)) && !sobrepoe) criados.push(novo);
    }
  }
  return criados;
}

// Abre no banco os períodos que faltam, zerados. Se outra pessoa abrir ao mesmo tempo, as linhas repetidas são ignoradas.
export async function abrirNovosPeriodos(espelhos: EspelhoSalvo[], hoje: string): Promise<number> {
  const novos = novosPeriodos(espelhos, hoje);
  for (let inicio = 0; inicio < novos.length; inicio += TAMANHO_LOTE) {
    const { error } = await db.from("banco_horas_espelhos").upsert(
      novos.slice(inicio, inicio + TAMANHO_LOTE).map((e) => ({
        colaborador_nome: e.funcionario,
        colaborador_cargo: e.cargo,
        colaborador_departamento: e.departamento,
        periodo_inicio: e.periodoInicio,
        periodo_fim: e.periodoFim,
        importado_por: "automático",
      })),
      { onConflict: "colaborador_nome,periodo_inicio,periodo_fim", ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  return novos.length;
}

const TAMANHO_PAGINA_CADASTRO = 1000;

// Cargo e departamento de cada colaborador do cadastro, pelo nome completo e pelo nome. O cargo é o mesmo que o Cadastro e
// Desligamento mostra (cargo visível, ou o cargo). Se falhar, a tela segue com os dados do espelho.
async function dadosDoCadastro(): Promise<Map<string, DadosCadastro>> {
  const porNome = new Map<string, DadosCadastro>();
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA_CADASTRO) {
    const { data, error } = await db
      .from("colaboradores_importados")
      .select(
        "nome, nome_completo, departamento, cargo, cargo_visivel, unidade, situacao, desligamento, ultimo_dia_trabalhado",
      )
      .order("id", { ascending: true })
      .range(inicio, inicio + TAMANHO_PAGINA_CADASTRO - 1);
    if (error) throw error;
    const lote = (data ?? []) as {
      nome: string | null;
      nome_completo: string | null;
      departamento: string | null;
      cargo: string | null;
      cargo_visivel: string | null;
      unidade: string | null;
      situacao: string | null;
      desligamento: string | null;
      ultimo_dia_trabalhado: string | null;
    }[];
    for (const c of lote) {
      const dados: DadosCadastro = {
        departamento: limparDepartamento(c.departamento ?? ""),
        cargo: (c.cargo_visivel || c.cargo || "").trim(),
        desligado: estaDesligado(c),
        unidade: c.unidade ?? "",
      };
      for (const nome of [c.nome_completo, c.nome])
        if (nome) porNome.set(normalizarNome(nome), dados);
    }
    if (lote.length < TAMANHO_PAGINA_CADASTRO) return porNome;
  }
}

function paraEspelho(e: LinhaEspelho): EspelhoSalvo {
  return {
    id: e.id,
    funcionario: e.colaborador_nome,
    cargo: e.colaborador_cargo,
    departamento: limparDepartamento(e.colaborador_departamento),
    periodoInicio: e.periodo_inicio,
    periodoFim: e.periodo_fim,
    mes: e.mes_referencia.slice(0, 7),
    horasExtras: e.horas_extras_min,
    horasFaltas: e.horas_faltas_min,
    trabalhado: e.horas_trabalhadas_min,
    saldoAnterior: e.saldo_anterior_min ?? 0,
    saldoManual: e.saldo_anterior_min,
    pagarDescontar: e.horas_pagar_desc_min,
    compensar: e.horas_compensar_min,
    observacao: e.observacao,
  };
}

// Contas de teste (nome com "teste") ficam fora do banco de horas. Cargo e departamento vêm do cadastro.
async function prepararEspelhos(linhas: LinhaEspelho[]): Promise<EspelhoSalvo[]> {
  const espelhos = linhas.filter((e) => !ehContaDeTeste(e.colaborador_nome)).map(paraEspelho);
  try {
    return completarComCadastro(espelhos, await dadosDoCadastro());
  } catch {
    return espelhos;
  }
}

export async function carregarEspelhos(): Promise<EspelhoSalvo[]> {
  const { data, error } = await db
    .from("banco_horas_espelhos")
    .select("*")
    .order("mes_referencia", { ascending: false })
    .order("colaborador_nome", { ascending: true });
  if (error) throw error;
  return prepararEspelhos((data ?? []) as LinhaEspelho[]);
}

// Espelhos dos colaboradores dos setores que quem está logado lidera. A função do banco confere o vínculo em
// setor_gestores e responde erro para quem não é gestor de setor. A tabela não libera esses espelhos para o líder.
export async function carregarEspelhosDoSetor(): Promise<EspelhoSalvo[]> {
  const { data, error } = await db.rpc("get_banco_horas_do_setor");
  if (error) throw error;
  return prepararEspelhos((data ?? []) as LinhaEspelho[]);
}

// Junta listas de espelhos sem repetir: o próprio espelho pode vir da tabela e também da função do setor.
export function juntarEspelhos(...listas: EspelhoSalvo[][]): EspelhoSalvo[] {
  const porId = new Map<string, EspelhoSalvo>();
  for (const lista of listas) for (const e of lista) if (!porId.has(e.id)) porId.set(e.id, e);
  return [...porId.values()];
}

const TAMANHO_LOTE = 100;
const TAMANHO_LOTE_DIAS = 500;

const TAMANHO_PAGINA_PERIODOS = 1000;

// Períodos já gravados (de qualquer colaborador) que se sobrepõem ao intervalo dado, lidos em páginas.
async function carregarPeriodosNoIntervalo(inicio: string, fim: string) {
  const achados: {
    id: string;
    colaborador_nome: string;
    periodo_inicio: string;
    periodo_fim: string;
  }[] = [];
  for (let de = 0; ; de += TAMANHO_PAGINA_PERIODOS) {
    const { data, error } = await db
      .from("banco_horas_espelhos")
      .select("id, colaborador_nome, periodo_inicio, periodo_fim")
      .lte("periodo_inicio", fim)
      .gte("periodo_fim", inicio)
      .order("id", { ascending: true })
      .range(de, de + TAMANHO_PAGINA_PERIODOS - 1);
    if (error) throw error;
    const lote = (data ?? []) as typeof achados;
    achados.push(...lote);
    if (lote.length < TAMANHO_PAGINA_PERIODOS) return achados;
  }
}

// Grava os totais lidos dos PDFs, em lotes (um pedido ao banco por lote, não um por arquivo). Regra: o PDF mais
// recente é o certo. Ele substitui os períodos do mesmo colaborador que se sobrepõem, inclusive os zerados abertos
// automaticamente, então nada duplica. Se o colaborador já tem esse período exato, os totais são atualizados, mas o
// que o RH digitou (saldo anterior, a pagar/descontar, a compensar e observações) é mantido: essas colunas não entram
// no upsert.
export async function salvarEspelhos(espelhos: EspelhoPonto[]) {
  const { data: auth } = await supabase.auth.getUser();
  const importadoPor = auth.user?.email ?? "";

  const escolhidos = maisRecentesSemSobreposicao(espelhos);
  if (escolhidos.length === 0) return;
  const inicioMaisAntigo = escolhidos.map((e) => e.periodoInicio).sort()[0] ?? "";
  const fimMaisRecente =
    escolhidos
      .map((e) => e.periodoFim)
      .sort()
      .reverse()[0] ?? "";
  const existentes = await carregarPeriodosNoIntervalo(inicioMaisAntigo, fimMaisRecente);

  const linhas = escolhidos.map((espelho) => ({
    colaborador_nome: espelho.funcionario,
    colaborador_cargo: espelho.cargo,
    colaborador_departamento: espelho.departamento,
    periodo_inicio: espelho.periodoInicio,
    periodo_fim: espelho.periodoFim,
    horas_extras_min: espelho.totais.horasExtras,
    horas_faltas_min: espelho.totais.horasFaltas,
    horas_trabalhadas_min: espelho.totais.trabalhado,
    importado_por: importadoPor,
  }));

  const ids = new Map<string, string>();
  for (let inicio = 0; inicio < linhas.length; inicio += TAMANHO_LOTE) {
    const { data, error } = await db
      .from("banco_horas_espelhos")
      .upsert(linhas.slice(inicio, inicio + TAMANHO_LOTE), {
        onConflict: "colaborador_nome,periodo_inicio,periodo_fim",
      })
      .select("id, colaborador_nome, periodo_inicio, periodo_fim");
    if (error) throw error;
    for (const e of (data ?? []) as {
      id: string;
      colaborador_nome: string;
      periodo_inicio: string;
      periodo_fim: string;
    }[]) {
      ids.set(`${e.colaborador_nome}|${e.periodo_inicio}|${e.periodo_fim}`, e.id);
    }
  }

  // Os períodos que se sobrepõem a um novo e não foram regravados com a mesma chave são de PDFs anteriores: saem.
  // As horas e o que o RH digitou neles saem junto (os dias somem pela cascata).
  const gravados = new Set(
    escolhidos.map((e) => `${e.funcionario}|${e.periodoInicio}|${e.periodoFim}`),
  );
  const substituidos = existentes
    .filter((r) => !gravados.has(`${r.colaborador_nome}|${r.periodo_inicio}|${r.periodo_fim}`))
    .filter((r) =>
      escolhidos.some(
        (e) =>
          normalizarNome(e.funcionario) === normalizarNome(r.colaborador_nome) &&
          periodosSobrepostos(e, { periodoInicio: r.periodo_inicio, periodoFim: r.periodo_fim }),
      ),
    )
    .map((r) => r.id);
  for (let inicio = 0; inicio < substituidos.length; inicio += TAMANHO_LOTE) {
    const { error } = await db
      .from("banco_horas_espelhos")
      .delete()
      .in("id", substituidos.slice(inicio, inicio + TAMANHO_LOTE));
    if (error) throw error;
  }

  // Os dias de cada espelho, para a tela de detalhe. O tratamento da falta não entra no upsert, então se mantém.
  const dias = escolhidos.flatMap((espelho) => {
    const espelhoId = ids.get(
      `${espelho.funcionario}|${espelho.periodoInicio}|${espelho.periodoFim}`,
    );
    if (!espelhoId) return [];
    return espelho.dias.map((dia) => ({
      espelho_id: espelhoId,
      data: dia.dataIso,
      dia_semana: dia.diaSemana,
      trabalhado_min: dia.trabalhado,
      horas_extras_min: dia.horasExtras,
      horas_faltas_min: dia.horasFaltas,
      observacao: dia.observacao,
    }));
  });
  for (let inicio = 0; inicio < dias.length; inicio += TAMANHO_LOTE_DIAS) {
    const { error } = await db
      .from("banco_horas_dias")
      .upsert(dias.slice(inicio, inicio + TAMANHO_LOTE_DIAS), { onConflict: "espelho_id,data" });
    if (error) throw error;
  }
}

// Um dia do espelho de ponto, como no PDF. Horários em minutos.
export type DiaSalvo = {
  id: string;
  // "2026-09-21", para ordenar os dias do PDF junto com os do bater ponto.
  dataIso: string;
  // "21/09"
  data: string;
  diaSemana: string;
  trabalhado: number;
  horasExtras: number;
  horasFaltas: number;
  // Digitado pelo RH.
  tratamento: string;
  // Vem do PDF.
  observacao: string;
};

type LinhaDia = {
  id: string;
  data: string;
  dia_semana: string;
  trabalhado_min: number;
  horas_extras_min: number;
  horas_faltas_min: number;
  tratamento: string;
  observacao: string;
};

function paraDia(d: LinhaDia): DiaSalvo {
  return {
    id: d.id,
    dataIso: String(d.data).slice(0, 10),
    data: `${d.data.slice(8, 10)}/${d.data.slice(5, 7)}`,
    diaSemana: d.dia_semana,
    trabalhado: d.trabalhado_min,
    horasExtras: d.horas_extras_min,
    horasFaltas: d.horas_faltas_min,
    tratamento: d.tratamento,
    observacao: d.observacao,
  };
}

// Os dias de um espelho, em ordem de data. Vazio quando o PDF foi importado antes de o detalhe ser guardado.
// "doSetor": o espelho é de um colaborador dos setores que quem está logado lidera; os dias vêm pela função do banco.
export async function carregarDias(espelhoId: string, doSetor = false): Promise<DiaSalvo[]> {
  if (doSetor) {
    const { data, error } = await db.rpc("get_banco_horas_dias_do_setor", {
      p_espelho_id: espelhoId,
    });
    if (error) throw error;
    return ((data ?? []) as LinhaDia[]).map(paraDia);
  }
  const { data, error } = await db
    .from("banco_horas_dias")
    .select("*")
    .eq("espelho_id", espelhoId)
    .order("data", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as LinhaDia[]).map(paraDia);
}

export async function atualizarTratamentoDoDia(id: string, tratamento: string) {
  const { error } = await db.from("banco_horas_dias").update({ tratamento }).eq("id", id);
  if (error) throw error;
}

export async function atualizarEspelho(
  id: string,
  campo: CampoEditavel,
  valor: number | string | null,
) {
  const { error } = await db
    .from("banco_horas_espelhos")
    .update({ [COLUNA_DO_CAMPO[campo]]: valor })
    .eq("id", id);
  if (error) throw error;
}

export async function excluirEspelho(id: string) {
  const { error } = await db.from("banco_horas_espelhos").delete().eq("id", id);
  if (error) throw error;
}

// Lê uma tabela inteira, em páginas, sem o limite de linhas por pedido.
async function lerTabelaInteira(tabela: string): Promise<Record<string, unknown>[]> {
  const linhas: Record<string, unknown>[] = [];
  for (let de = 0; ; de += TAMANHO_PAGINA_PERIODOS) {
    const { data, error } = await db
      .from(tabela)
      .select("*")
      .order("id", { ascending: true })
      .range(de, de + TAMANHO_PAGINA_PERIODOS - 1);
    if (error) throw error;
    const lote = (data ?? []) as Record<string, unknown>[];
    linhas.push(...lote);
    if (lote.length < TAMANHO_PAGINA_PERIODOS) return linhas;
  }
}

// Backup completo do banco de horas (todos os meses, com os dias e o que o RH digitou), em JSON, para restaurar se precisar.
export async function baixarBackupBancoDeHoras(): Promise<number> {
  const espelhos = await lerTabelaInteira("banco_horas_espelhos");
  const dias = await lerTabelaInteira("banco_horas_dias");
  const hoje = new Date();
  const conteudo = JSON.stringify({ gerado_em: hoje.toISOString(), espelhos, dias }, null, 2);
  const arquivo = new Blob([conteudo], { type: "application/json" });
  const endereco = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = endereco;
  link.download = `backup-banco-de-horas-${hoje.toLocaleDateString("sv-SE")}.json`;
  link.click();
  URL.revokeObjectURL(endereco);
  return espelhos.length;
}

// Zera o mês ("2026-10"): horas, saldos e observações voltam a zero e os dias somem, mas os colaboradores continuam no mês.
// Só a TI Maracas, a Yasmin e a Cléo; o banco confere de novo.
export async function zerarMesBancoDeHoras(mes: string): Promise<number> {
  const { data, error } = await db.rpc("zerar_mes_banco_de_horas", { p_mes: `${mes}-01` });
  if (error) throw error;
  return Number(data ?? 0);
}

// "2026-10" para "outubro de 2026".
export function rotuloMes(mes: string): string {
  const [ano, numero] = mes.split("-").map(Number);
  return new Date(ano ?? 0, (numero ?? 1) - 1, 1).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}
