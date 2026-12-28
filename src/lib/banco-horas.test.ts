import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  completarComCadastro,
  encadearSaldos,
  juntarEspelhos,
  maisRecentesSemSobreposicao,
  normalizarNome,
  novosPeriodos,
  periodosSobrepostos,
  type EspelhoSalvo,
} from "./banco-horas";

const espelho = (funcionario: string, departamento = ""): EspelhoSalvo => ({
  id: funcionario,
  funcionario,
  cargo: "",
  departamento,
  periodoInicio: "2026-09-21",
  periodoFim: "2026-10-20",
  mes: "2026-10",
  horasExtras: 0,
  horasFaltas: 0,
  trabalhado: 0,
  saldoAnterior: 0,
  saldoManual: null,
  pagarDescontar: 0,
  compensar: 0,
  observacao: "",
});

describe("completarComCadastro", () => {
  const cadastro = new Map([
    [
      normalizarNome("Eduarda Vitória dos Santos de Jesus"),
      { departamento: "Fiscal", cargo: "Analista Fiscal", desligado: false },
    ],
    [normalizarNome("Sem Cargo"), { departamento: "TI", cargo: "", desligado: false }],
    [
      normalizarNome("Ex Funcionario"),
      { departamento: "Fiscal", cargo: "Fiscal", desligado: true },
    ],
  ]);

  it("preenche pelo cadastro ignorando acento, maiúsculas e espaços", () => {
    const [e] = completarComCadastro([espelho("EDUARDA VITORIA  DOS SANTOS DE JESUS")], cadastro);
    expect(e?.departamento).toBe("Fiscal");
    expect(e?.cargo).toBe("Analista Fiscal");
  });

  it("cargo e departamento do cadastro valem mais que os do arquivo", () => {
    const [e] = completarComCadastro(
      [
        {
          ...espelho("EDUARDA VITORIA DOS SANTOS DE JESUS", "Social Media"),
          cargo: "Social Media Jr",
        },
      ],
      cadastro,
    );
    expect(e?.departamento).toBe("Fiscal");
    expect(e?.cargo).toBe("Analista Fiscal");
  });

  it("mantém o do arquivo quando ninguém no cadastro tem esse nome", () => {
    const [e] = completarComCadastro([espelho("FULANO DE TAL", "TI")], cadastro);
    expect(e?.departamento).toBe("TI");
  });

  it("mantém o cargo do arquivo quando o cadastro está sem cargo", () => {
    const [e] = completarComCadastro([{ ...espelho("SEM CARGO"), cargo: "Auxiliar" }], cadastro);
    expect(e?.departamento).toBe("TI");
    expect(e?.cargo).toBe("Auxiliar");
  });

  it("tira do banco de horas quem foi desligado no cadastro", () => {
    const lista = completarComCadastro(
      [espelho("EX FUNCIONARIO"), espelho("FULANO DE TAL")],
      cadastro,
    );
    expect(lista.map((e) => e.funcionario)).toEqual(["FULANO DE TAL"]);
  });

  it("deixa vazio quando não há nome no cadastro nem departamento no arquivo", () => {
    const [e] = completarComCadastro([espelho("FULANO DE TAL")], cadastro);
    expect(e?.departamento).toBe("");
  });
});

const periodo = (
  id: string,
  inicio: string,
  fim: string,
  extras: number,
  faltas: number,
  manual: number | null = null,
  nome = "ANA SOUZA",
): EspelhoSalvo => ({
  ...espelho(nome),
  id,
  periodoInicio: inicio,
  periodoFim: fim,
  horasExtras: extras,
  horasFaltas: faltas,
  saldoManual: manual,
});

describe("encadearSaldos", () => {
  it("o saldo anterior do mês é o banco de horas do mês anterior", () => {
    const set = periodo("set", "2026-08-21", "2026-09-20", 600, 120); // banco = 480
    const out = periodo("out", "2026-09-21", "2026-10-20", 60, 0); // saldo 480, banco = 540
    const nov = periodo("nov", "2026-10-21", "2026-11-20", 0, 0); // saldo 540
    // Fora de ordem de propósito: o encadeamento ordena por período.
    const [a, b, c] = encadearSaldos([nov, set, out]);
    expect(a?.saldoAnterior).toBe(540);
    expect(b?.saldoAnterior).toBe(0);
    expect(c?.saldoAnterior).toBe(480);
  });

  it("o valor digitado pelo RH vale no lugar do cálculo e segue para os meses seguintes", () => {
    const set = periodo("set", "2026-08-21", "2026-09-20", 600, 0);
    const out = periodo("out", "2026-09-21", "2026-10-20", 0, 0, 100);
    const nov = periodo("nov", "2026-10-21", "2026-11-20", 0, 0);
    const resultado = encadearSaldos([set, out, nov]);
    expect(resultado.map((e) => e.saldoAnterior)).toEqual([0, 100, 100]);
  });

  it("não mistura colaboradores", () => {
    const a = periodo("a1", "2026-08-21", "2026-09-20", 600, 0, null, "ANA SOUZA");
    const b = periodo("b2", "2026-09-21", "2026-10-20", 0, 0, null, "BIA LIMA");
    expect(encadearSaldos([a, b]).map((e) => e.saldoAnterior)).toEqual([0, 0]);
  });
});

describe("novosPeriodos", () => {
  const out = periodo("out", "2026-09-21", "2026-10-20", 60, 0);
  const outBia = periodo("outb", "2026-09-21", "2026-10-20", 0, 30, null, "BIA LIMA");

  it("não abre nada enquanto o período atual não terminou", () => {
    expect(novosPeriodos([out, outBia], "2026-10-20")).toEqual([]);
  });

  it("abre o período seguinte para todos quando ele começa", () => {
    const novos = novosPeriodos([out, outBia], "2026-10-21");
    expect(novos.map((n) => [n.funcionario, n.periodoInicio, n.periodoFim])).toEqual([
      ["ANA SOUZA", "2026-10-21", "2026-11-20"],
      ["BIA LIMA", "2026-10-21", "2026-11-20"],
    ]);
  });

  it("abre vários meses de uma vez se ninguém acessou por um tempo, sem repetir os que já existem", () => {
    const nov = periodo("nov", "2026-10-21", "2026-11-20", 0, 0);
    const novos = novosPeriodos([out, outBia, nov], "2026-12-25");
    const chaves = novos.map((n) => `${n.funcionario}|${n.periodoFim}`);
    expect(chaves).toEqual([
      "BIA LIMA|2026-11-20",
      "ANA SOUZA|2026-12-20",
      "BIA LIMA|2026-12-20",
      "ANA SOUZA|2027-01-20",
      "BIA LIMA|2027-01-20",
    ]);
  });

  it("passa o ano e ajusta fim de mês curto", () => {
    const dez = periodo("dez", "2026-11-21", "2026-12-20", 0, 0);
    expect(novosPeriodos([dez], "2026-12-21")[0]?.periodoFim).toBe("2027-01-20");
    const fev = periodo("jan", "2027-01-29", "2027-01-30", 0, 0);
    expect(novosPeriodos([fev], "2027-02-01")[0]?.periodoFim).toBe("2027-02-28");
  });

  it("não abre zerado em cima de um período que se sobrepõe ao que já existe", () => {
    // Novembro importado com fim em 28/11: o zerado de 21/11 a 20/12 e o de 29/11 a 28/12 se sobreporiam a ele.
    const outubro = periodo("out", "2026-09-21", "2026-10-20", 60, 0);
    const novembroLongo = periodo("nov28", "2026-10-21", "2026-11-28", 0, 0);
    expect(novosPeriodos([outubro, novembroLongo], "2026-11-30")).toEqual([]);
  });
});

describe("periodosSobrepostos", () => {
  it("considera sobreposto quando os intervalos se tocam", () => {
    expect(
      periodosSobrepostos(
        { periodoInicio: "2026-10-21", periodoFim: "2026-11-20" },
        { periodoInicio: "2026-10-21", periodoFim: "2026-11-28" },
      ),
    ).toBe(true);
    expect(
      periodosSobrepostos(
        { periodoInicio: "2026-09-21", periodoFim: "2026-10-20" },
        { periodoInicio: "2026-10-21", periodoFim: "2026-11-20" },
      ),
    ).toBe(false);
  });
});

describe("maisRecentesSemSobreposicao", () => {
  const pdf = (nome: string, inicio: string, fim: string) => ({
    funcionario: nome,
    periodoInicio: inicio,
    periodoFim: fim,
  });

  it("o último PDF substitui o anterior do mesmo colaborador com período sobreposto", () => {
    const antigo = pdf("ADALGIZA ARGÔLO DE SOUZA", "2026-10-21", "2026-11-20");
    const novo = pdf("ADALGIZA ARGÔLO DE SOUZA", "2026-10-21", "2026-11-28");
    expect(maisRecentesSemSobreposicao([antigo, novo])).toEqual([novo]);
  });

  it("compara o nome sem acento e sem espaços extras", () => {
    const a = pdf("ADALGIZA ARGOLO DE SOUZA", "2026-10-21", "2026-11-20");
    const b = pdf("ADALGIZA  ARGÔLO DE SOUZA", "2026-10-21", "2026-11-28");
    expect(maisRecentesSemSobreposicao([a, b])).toEqual([b]);
  });

  it("mantém períodos que não se sobrepõem e colaboradores diferentes", () => {
    const outubro = pdf("ANA SOUZA", "2026-09-21", "2026-10-20");
    const novembro = pdf("ANA SOUZA", "2026-10-21", "2026-11-20");
    const bia = pdf("BIA LIMA", "2026-10-21", "2026-11-20");
    expect(maisRecentesSemSobreposicao([outubro, novembro, bia])).toEqual([outubro, novembro, bia]);
  });
});

describe("juntarEspelhos", () => {
  it("junta a tabela e a função do setor sem repetir o mesmo espelho", () => {
    const proprio = espelho("LIDER TI");
    const doSetor = espelho("ANA TESTE", "TI");
    const repetido = espelho("LIDER TI");
    expect(juntarEspelhos([proprio], [doSetor, repetido]).map((e) => e.id)).toEqual([
      "LIDER TI",
      "ANA TESTE",
    ]);
  });

  it("devolve lista vazia quando não há nada", () => {
    expect(juntarEspelhos([], [])).toEqual([]);
  });
});
