import { describe, expect, it } from "vitest";

import {
  alertaDeVencimento,
  avaliarFerias,
  ciclosAte,
  dataDeTexto,
  dataBrasil,
  diasInclusivos,
  idadeEm,
  situacaoDoCiclo,
  somarAnos,
  sobrepoe,
  validarFracionamento,
} from "./ferias-ciclos";

const d = (texto: string) => dataDeTexto(texto)!;

describe("ciclos de férias", () => {
  it("calcula aquisitivo, aquisição e concessivo do Gabriel (admissão 22/12/2025)", () => {
    const ciclos = ciclosAte(d("22/12/2025"), d("01/06/2026"));
    const primeiro = ciclos[0]!;
    const segundo = ciclos[1]!;
    expect(dataBrasil(primeiro.aquisitivoInicio)).toBe("22/12/2025");
    expect(dataBrasil(primeiro.aquisitivoFim)).toBe("21/12/2026");
    expect(dataBrasil(primeiro.aquisicao)).toBe("22/12/2026");
    expect(dataBrasil(primeiro.concessivoFim)).toBe("21/12/2027");
    expect(dataBrasil(segundo.aquisitivoInicio)).toBe("22/12/2026");
    expect(dataBrasil(segundo.aquisitivoFim)).toBe("21/12/2027");
    expect(dataBrasil(segundo.aquisicao)).toBe("22/12/2027");
  });

  it("inclui o próximo ciclo para previsão, mesmo sem nenhum ciclo vencido", () => {
    const ciclos = ciclosAte(d("22/12/2025"), d("01/06/2026"));
    expect(ciclos.length).toBe(2);
  });

  it("29/02 em ano sem 29 vira 28/02", () => {
    expect(dataBrasil(somarAnos(d("29/02/2024"), 1))).toBe("28/02/2025");
    expect(dataBrasil(somarAnos(d("29/02/2024"), 4))).toBe("29/02/2028");
  });

  it("rejeita datas inexistentes como 31/02", () => {
    expect(dataDeTexto("31/02/2026")).toBeNull();
  });
});

describe("dias e saldo", () => {
  it("conta os dois extremos: 05/01 a 19/01 são 15 dias", () => {
    expect(diasInclusivos(d("05/01/2027"), d("19/01/2027"))).toBe(15);
  });

  it("30 dias com 15 + 15 fica concluída", () => {
    const situacao = situacaoDoCiclo({
      direito: 30,
      gozado: 30,
      programado: 0,
      concessivoFim: d("21/12/2027"),
      hoje: d("01/03/2027"),
    });
    expect(situacao).toEqual({ saldo: 0, situacao: "Concluída" });
  });

  it("15 dias gozados de 30 fica parcial, com saldo 15", () => {
    const situacao = situacaoDoCiclo({
      direito: 30,
      gozado: 15,
      programado: 0,
      concessivoFim: d("21/12/2027"),
      hoje: d("01/03/2027"),
    });
    expect(situacao).toEqual({ saldo: 15, situacao: "Parcial" });
  });

  it("saldo com prazo vencido vira Vencida", () => {
    const situacao = situacaoDoCiclo({
      direito: 30,
      gozado: 0,
      programado: 0,
      concessivoFim: d("21/12/2027"),
      hoje: d("22/12/2027"),
    });
    expect(situacao.situacao).toBe("Vencida");
  });
});

describe("alertas", () => {
  it("usa o menor intervalo que ainda não passou", () => {
    const alerta = alertaDeVencimento({
      concessivoFim: d("21/12/2027"),
      hoje: d("22/09/2027"), // 90 dias antes
      intervalos: [90, 60, 30, 15],
    });
    expect(alerta?.nivel).toBe("baixo");
    expect(alerta?.diasRestantes).toBe(90);
  });

  it("a 10 dias do fim, o nível é crítico", () => {
    const alerta = alertaDeVencimento({
      concessivoFim: d("21/12/2027"),
      hoje: d("11/12/2027"),
      intervalos: [90, 60, 30, 15],
    });
    expect(alerta?.nivel).toBe("critico");
  });

  it("antes de 90 dias não há alerta", () => {
    const alerta = alertaDeVencimento({
      concessivoFim: d("21/12/2027"),
      hoje: d("01/01/2027"),
      intervalos: [90, 60, 30, 15],
    });
    expect(alerta).toBeNull();
  });

  it("Gabriel: com saldo no primeiro ciclo, o acúmulo aparece 90 dias antes de 22/12/2027", () => {
    const avaliacoes = avaliarFerias({
      admissao: d("22/12/2025"),
      hoje: d("23/09/2027"),
      direitos: new Map(),
      periodos: [],
      intervalos: [90, 60, 30, 15],
    });
    const primeiro = avaliacoes[0]!;
    expect(primeiro.saldo).toBe(30);
    expect(primeiro.alertaAcumulo?.tipo).toBe("acumulo");
    expect(primeiro.alertaAcumulo?.diasRestantes).toBe(90);
  });

  it("Gabriel: sem gozo em 23/11/2027, o ciclo 1 já está vencido", () => {
    const avaliacoes = avaliarFerias({
      admissao: d("22/12/2025"),
      hoje: d("23/11/2027"),
      direitos: new Map(),
      periodos: [],
      intervalos: [90, 60, 30, 15],
    });
    expect(avaliacoes[0]!.situacao).toBe("Pendente");
    expect(avaliacoes[0]!.alertaVencimento?.nivel).toBe("alto");
  });
});

describe("fracionamento (art. 134 §1º)", () => {
  const periodo = (inicio: string, fim: string) => ({ inicio: d(inicio), fim: d(fim) });

  it("aceita 15 + 15", () => {
    const erros = validarFracionamento({
      periodosDoCiclo: [periodo("05/01/2027", "19/01/2027"), periodo("10/07/2027", "24/07/2027")],
      direito: 30,
      fracionamentoPermitido: true,
    });
    expect(erros).toEqual([]);
  });

  it("aceita 14 + 8 + 8", () => {
    const erros = validarFracionamento({
      periodosDoCiclo: [
        periodo("01/02/2027", "14/02/2027"),
        periodo("01/04/2027", "08/04/2027"),
        periodo("01/06/2027", "08/06/2027"),
      ],
      direito: 30,
      fracionamentoPermitido: true,
    });
    expect(erros).toEqual([]);
  });

  it("rejeita 10 + 10 + 10 (nenhum período com 14 dias)", () => {
    const erros = validarFracionamento({
      periodosDoCiclo: [
        periodo("01/02/2027", "10/02/2027"),
        periodo("01/04/2027", "10/04/2027"),
        periodo("01/06/2027", "10/06/2027"),
      ],
      direito: 30,
      fracionamentoPermitido: true,
    });
    expect(erros.some((erro) => erro.includes("14 dias"))).toBe(true);
  });

  it("rejeita quatro períodos", () => {
    const erros = validarFracionamento({
      periodosDoCiclo: [
        periodo("01/02/2027", "14/02/2027"),
        periodo("01/03/2027", "05/03/2027"),
        periodo("01/04/2027", "05/04/2027"),
        periodo("01/05/2027", "05/05/2027"),
      ],
      direito: 30,
      fracionamentoPermitido: true,
    });
    expect(erros.some((erro) => erro.includes("3 períodos"))).toBe(true);
  });

  it("rejeita soma acima do direito", () => {
    const erros = validarFracionamento({
      periodosDoCiclo: [periodo("01/02/2027", "28/02/2027"), periodo("01/04/2027", "10/04/2027")],
      direito: 30,
      fracionamentoPermitido: true,
    });
    expect(erros.some((erro) => erro.includes("passa do direito"))).toBe(true);
  });

  it("bloqueia fracionar para quem tem menos de 18 ou mais de 50", () => {
    const erros = validarFracionamento({
      periodosDoCiclo: [periodo("01/02/2027", "14/02/2027"), periodo("01/04/2027", "08/04/2027")],
      direito: 30,
      fracionamentoPermitido: false,
    });
    expect(erros.some((erro) => erro.includes("não pode fracionar"))).toBe(true);
  });

  it("idade completa considera o aniversário do ano", () => {
    expect(idadeEm(d("15/06/1980"), d("14/06/2026"))).toBe(45);
    expect(idadeEm(d("15/06/1980"), d("15/06/2026"))).toBe(46);
  });
});

describe("sobreposição", () => {
  it("detecta período que encosta em outro", () => {
    const existentes = [{ inicio: d("05/01/2027"), fim: d("19/01/2027"), status: "gozada" as const }];
    expect(sobrepoe({ inicio: d("19/01/2027"), fim: d("25/01/2027") }, existentes)).toBe(true);
    expect(sobrepoe({ inicio: d("20/01/2027"), fim: d("25/01/2027") }, existentes)).toBe(false);
  });

  it("período cancelado não bloqueia", () => {
    const existentes = [{ inicio: d("05/01/2027"), fim: d("19/01/2027"), status: "cancelada" as const }];
    expect(sobrepoe({ inicio: d("10/01/2027"), fim: d("12/01/2027") }, existentes)).toBe(false);
  });
});
