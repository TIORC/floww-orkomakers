// Cálculo de férias: ciclos (aquisitivo e concessivo), saldos, alertas e regras de fracionamento.
// Só funções puras: não acessam o banco. Datas são meia-noite local.

const DIA_MS = 24 * 60 * 60 * 1000;

export function dataDeTexto(texto: string | null | undefined): Date | null {
  const valor = (texto ?? "").trim();
  if (!valor) return null;
  const brasil = valor.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = valor.match(/^(\d{4})-(\d{2})-(\d{2})/);
  let data: Date | null = null;
  if (brasil) data = new Date(Number(brasil[3]), Number(brasil[2]) - 1, Number(brasil[1]));
  else if (iso) data = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  if (!data || Number.isNaN(data.getTime())) return null;
  // Rejeita datas que o JS ajustou sozinho (ex.: 31/02).
  if (brasil && data.getDate() !== Number(brasil[1])) return null;
  if (iso && data.getDate() !== Number(iso[3])) return null;
  return data;
}

export function dataParaIso(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${mes}-${dia}`;
}

export function dataBrasil(data: Date): string {
  const dia = String(data.getDate()).padStart(2, "0");
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}/${data.getFullYear()}`;
}

export function somarDias(data: Date, dias: number): Date {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate() + dias);
}

// Soma anos. 29/02 em ano sem 29 vira 28/02 (e não 01/03).
export function somarAnos(data: Date, anos: number): Date {
  const alvo = new Date(data.getFullYear() + anos, data.getMonth(), data.getDate());
  if (data.getMonth() === 1 && data.getDate() === 29 && alvo.getMonth() !== 1) {
    return new Date(alvo.getFullYear(), 1, 28);
  }
  return alvo;
}

// Dias corridos contando os dois extremos (05/01 a 19/01 = 15 dias).
export function diasInclusivos(inicio: Date, fim: Date): number {
  return Math.round((fim.getTime() - inicio.getTime()) / DIA_MS) + 1;
}

// Dias do hoje até uma data futura (0 = hoje). Negativo se já passou.
export function diasAte(hoje: Date, data: Date): number {
  return Math.round((data.getTime() - hoje.getTime()) / DIA_MS);
}

export type Ciclo = {
  numero: number;
  aquisitivoInicio: Date;
  aquisitivoFim: Date;
  aquisicao: Date; // dia em que o direito é adquirido (início do concessivo)
  concessivoInicio: Date;
  concessivoFim: Date; // último dia para gozar
};

function montarCiclo(numero: number, aquisitivoInicio: Date): Ciclo {
  const aquisicao = somarAnos(aquisitivoInicio, 1);
  return {
    numero,
    aquisitivoInicio,
    aquisitivoFim: somarDias(aquisicao, -1),
    aquisicao,
    concessivoInicio: aquisicao,
    concessivoFim: somarDias(somarAnos(aquisicao, 1), -1),
  };
}

// Todos os ciclos desde a admissão até o primeiro que começa depois de `hoje` (inclusive, para previsão).
// Ciclos não dependem de férias gozadas: avançam sempre a cada 12 meses.
export function ciclosAte(admissao: Date, hoje: Date): Ciclo[] {
  const ciclos: Ciclo[] = [];
  for (let numero = 1; ; numero++) {
    const ciclo = montarCiclo(numero, somarAnos(admissao, numero - 1));
    ciclos.push(ciclo);
    if (ciclo.aquisitivoInicio > hoje) break;
  }
  return ciclos;
}

// Ciclo em que uma data de gozo cai (pelo início do período aquisitivo).
export function cicloDaData(ciclos: Ciclo[], data: Date): Ciclo | null {
  let encontrado: Ciclo | null = null;
  for (const ciclo of ciclos) {
    if (ciclo.aquisitivoInicio <= data) encontrado = ciclo;
  }
  return encontrado;
}

export type PeriodoGozo = { inicio: Date; fim: Date; status: "programada" | "gozada" | "cancelada" };

export type SituacaoCiclo = "Pendente" | "Parcial" | "Programada" | "Concluída" | "Vencida";

export function situacaoDoCiclo(params: {
  direito: number;
  gozado: number;
  programado: number;
  concessivoFim: Date;
  hoje: Date;
}): { saldo: number; situacao: SituacaoCiclo } {
  const saldo = params.direito - params.gozado - params.programado;
  if (saldo > 0 && params.hoje > params.concessivoFim) return { saldo, situacao: "Vencida" };
  if (saldo === 0 && params.programado > 0) return { saldo, situacao: "Programada" };
  if (saldo === 0) return { saldo, situacao: "Concluída" };
  if (params.gozado === 0 && params.programado === 0) return { saldo, situacao: "Pendente" };
  return { saldo, situacao: "Parcial" };
}

export type NivelAlerta = "vencida" | "critico" | "alto" | "medio" | "baixo";

// Os intervalos vêm do cadastro (ex.: 90, 60, 30, 15). Quanto mais perto, mais grave.
// O mais próximo que ainda não passou define o nível: o menor intervalo é crítico, o próximo é alto, e assim por diante.
function nivelPelaPosicao(posicao: number): NivelAlerta {
  if (posicao === 0) return "critico";
  if (posicao === 1) return "alto";
  if (posicao === 2) return "medio";
  return "baixo";
}

export type Alerta = { nivel: NivelAlerta; diasRestantes: number; tipo: "vencimento" | "acumulo" };

// Alerta de vencimento: saldo ainda pendente e prazo concessivo chegando ao fim.
export function alertaDeVencimento(params: {
  concessivoFim: Date;
  hoje: Date;
  intervalos: number[];
}): Alerta | null {
  const restam = diasAte(params.hoje, params.concessivoFim);
  if (restam < 0) return { nivel: "vencida", diasRestantes: restam, tipo: "vencimento" };
  const ordenados = [...params.intervalos].sort((a, b) => a - b);
  const posicao = ordenados.findIndex((limite) => restam <= limite);
  if (posicao === -1) return null;
  return { nivel: nivelPelaPosicao(posicao), diasRestantes: restam, tipo: "vencimento" };
}

// Alerta de acúmulo: o ciclo atual ainda tem saldo e o próximo período já está prestes a ser adquirido.
// É evento diferente do vencimento: o direito novo chega antes de o anterior ser usufruído.
export function alertaDeAcumulo(params: {
  saldoAtual: number;
  aquisicaoProxima: Date;
  hoje: Date;
  intervalos: number[];
}): Alerta | null {
  if (params.saldoAtual <= 0) return null;
  const restam = diasAte(params.hoje, params.aquisicaoProxima);
  if (restam < 0) return null;
  const ordenados = [...params.intervalos].sort((a, b) => a - b);
  const posicao = ordenados.findIndex((limite) => restam <= limite);
  if (posicao === -1) return null;
  return { nivel: nivelPelaPosicao(posicao), diasRestantes: restam, tipo: "acumulo" };
}

export type AvaliacaoCiclo = {
  ciclo: Ciclo;
  direito: number;
  gozado: number;
  programado: number;
  saldo: number;
  situacao: SituacaoCiclo;
  alertaVencimento: Alerta | null;
  alertaAcumulo: Alerta | null;
  periodos: PeriodoGozo[];
};

// Avaliação completa de uma pessoa: um item por ciclo, com saldo, situação e alertas.
export function avaliarFerias(params: {
  admissao: Date;
  hoje: Date;
  direitos: Map<string, number>; // chave: dataParaIso(aquisitivoInicio)
  periodos: PeriodoGozo[];
  intervalos: number[];
}): AvaliacaoCiclo[] {
  const maiorFim = params.periodos.reduce(
    (maior, periodo) => (periodo.fim > maior ? periodo.fim : maior),
    params.hoje,
  );
  const ciclos = ciclosAte(params.admissao, maiorFim);

  return ciclos.map((ciclo, indice) => {
    const direito = params.direitos.get(dataParaIso(ciclo.aquisitivoInicio)) ?? 30;
    const periodos = params.periodos.filter(
      (periodo) => periodo.status !== "cancelada" && cicloDaData(ciclos, periodo.inicio) === ciclo,
    );
    const gozado = periodos
      .filter((periodo) => periodo.status === "gozada")
      .reduce((total, periodo) => total + diasInclusivos(periodo.inicio, periodo.fim), 0);
    const programado = periodos
      .filter((periodo) => periodo.status === "programada")
      .reduce((total, periodo) => total + diasInclusivos(periodo.inicio, periodo.fim), 0);

    const { saldo, situacao } = situacaoDoCiclo({
      direito,
      gozado,
      programado,
      concessivoFim: ciclo.concessivoFim,
      hoje: params.hoje,
    });

    const proximo = ciclos[indice + 1];
    return {
      ciclo,
      direito,
      gozado,
      programado,
      saldo,
      situacao,
      alertaVencimento: saldo > 0 ? alertaDeVencimento({ concessivoFim: ciclo.concessivoFim, hoje: params.hoje, intervalos: params.intervalos }) : null,
      alertaAcumulo: proximo
        ? alertaDeAcumulo({ saldoAtual: saldo, aquisicaoProxima: proximo.aquisicao, hoje: params.hoje, intervalos: params.intervalos })
        : null,
      periodos,
    };
  });
}

export type NovoPeriodo = { inicio: Date; fim: Date };

// Regras do art. 134 da CLT, aplicadas ao conjunto de períodos de um ciclo (já gozados/programados + o novo).
// Não limita combinações: valida as regras sobre os dias informados.
export function validarFracionamento(params: {
  periodosDoCiclo: NovoPeriodo[]; // inclui o novo
  direito: number;
  fracionamentoPermitido: boolean; // menor de 18 ou maior de 50 não pode fracionar (art. 134 §2º)
}): string[] {
  const erros: string[] = [];
  const dias = params.periodosDoCiclo.map((periodo) => diasInclusivos(periodo.inicio, periodo.fim));
  const total = dias.reduce((soma, valor) => soma + valor, 0);

  if (total > params.direito) {
    erros.push(`O total de ${total} dias passa do direito de ${params.direito} dias deste ciclo.`);
  }
  if (params.periodosDoCiclo.length > 3) {
    erros.push("Um ciclo pode ter no máximo 3 períodos de férias.");
  }
  if (params.periodosDoCiclo.length > 1) {
    if (!params.fracionamentoPermitido) {
      erros.push("Esta pessoa não pode fracionar as férias (menor de 18 ou maior de 50 anos).");
    }
    if (!dias.some((valor) => valor >= 14)) {
      erros.push("Quando as férias são fracionadas, um dos períodos deve ter pelo menos 14 dias corridos.");
    }
    if (dias.some((valor) => valor < 5)) {
      erros.push("Os demais períodos devem ter pelo menos 5 dias corridos cada.");
    }
  }
  return erros;
}

// Há sobreposição entre o novo período e algum já existente (fora os cancelados)?
export function sobrepoe(novo: NovoPeriodo, existentes: PeriodoGozo[]): boolean {
  return existentes.some(
    (periodo) => periodo.status !== "cancelada" && periodo.inicio <= novo.fim && novo.inicio <= periodo.fim,
  );
}

// Idade completa em uma data (para a regra de fracionamento).
export function idadeEm(nascimento: Date, data: Date): number {
  let idade = data.getFullYear() - nascimento.getFullYear();
  const aniversarioAindaNaoChegou =
    data.getMonth() < nascimento.getMonth() ||
    (data.getMonth() === nascimento.getMonth() && data.getDate() < nascimento.getDate());
  if (aniversarioAindaNaoChegou) idade -= 1;
  return idade;
}
