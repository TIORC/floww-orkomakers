import { describe, expect, it } from "vitest";

import {
  CURSO_ONBOARDING,
  cursoOnboardingConcluido,
  ehNovoNaEmpresa,
  lerDataAdmissao,
  pendenciaOnboarding,
  TAREFAS_ONBOARDING,
} from "./onboarding-novo-inicio";

const HOJE = new Date(2026, 11, 24); // 24/12/2026

describe("lerDataAdmissao", () => {
  it("aceita dd/mm/aaaa, aaaa-mm-dd e número de série do Excel", () => {
    expect(lerDataAdmissao("01/12/2026")).toEqual(new Date(2026, 11, 1));
    expect(lerDataAdmissao("2026-12-01")).toEqual(new Date(2026, 11, 1));
    // 46357 = 01/12/2026 no calendário do Excel
    expect(lerDataAdmissao("46357")).toEqual(new Date(2026, 11, 1));
  });

  it("devolve null para vazio ou texto ilegível", () => {
    expect(lerDataAdmissao("")).toBeNull();
    expect(lerDataAdmissao(null)).toBeNull();
    expect(lerDataAdmissao("ontem")).toBeNull();
  });
});

describe("ehNovoNaEmpresa (menos de 3 meses)", () => {
  it("admitido há poucos dias é novo", () => {
    expect(ehNovoNaEmpresa("01/12/2026", HOJE)).toBe(true);
  });

  it("exatamente 3 meses não é mais novo", () => {
    expect(ehNovoNaEmpresa("24/09/2026", HOJE)).toBe(false);
  });

  it("um dia antes do corte de 3 meses ainda é novo", () => {
    expect(ehNovoNaEmpresa("25/09/2026", HOJE)).toBe(true);
  });

  it("admitido há mais de 3 meses não é novo", () => {
    expect(ehNovoNaEmpresa("10/03/2026", HOJE)).toBe(false);
  });

  it("sem data de admissão não conta como novo", () => {
    expect(ehNovoNaEmpresa("", HOJE)).toBe(false);
    expect(ehNovoNaEmpresa(null, HOJE)).toBe(false);
  });
});

describe("cursoOnboardingConcluido", () => {
  const feitas = new Set(["a1", "a2"]);

  it("concluído quando todas as aulas foram assistidas", () => {
    expect(cursoOnboardingConcluido(["a1", "a2"], feitas, false)).toBe(true);
  });

  it("não concluído com aula faltando", () => {
    expect(cursoOnboardingConcluido(["a1", "a2", "a3"], feitas, false)).toBe(false);
  });

  it("curso sem aulas não conta como concluído, a menos que tenha certificado", () => {
    expect(cursoOnboardingConcluido([], new Set(), false)).toBe(false);
    expect(cursoOnboardingConcluido([], new Set(), true)).toBe(true);
  });
});

describe("pendenciaOnboarding", () => {
  it("aparece para quem é novo, mesmo já tendo concluído", () => {
    expect(pendenciaOnboarding({ novo: true, concluido: true })).toBe(true);
  });

  it("aparece para quem ainda não concluiu, mesmo não sendo novo", () => {
    expect(pendenciaOnboarding({ novo: false, concluido: false })).toBe(true);
  });

  it("some para quem não é novo e já concluiu", () => {
    expect(pendenciaOnboarding({ novo: false, concluido: true })).toBe(false);
  });
});

describe("CURSO_ONBOARDING", () => {
  it("reconhece o título do curso de integração, com ou sem acento", () => {
    expect(
      CURSO_ONBOARDING.test("Politica da Qualidade Orcoma - Simplificando a ISO 9001:2015"),
    ).toBe(true);
    expect(CURSO_ONBOARDING.test("Política da Qualidade Orcoma")).toBe(true);
    expect(CURSO_ONBOARDING.test("Segurança do Trabalho")).toBe(false);
  });
});

describe("TAREFAS_ONBOARDING", () => {
  it("tem os 4 itens fixos, com ids únicos batendo com o check da migração", () => {
    const ids = TAREFAS_ONBOARDING.map((t) => t.id);
    expect(ids).toEqual(["politicas", "reclamacoes", "iso", "gestta"]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
