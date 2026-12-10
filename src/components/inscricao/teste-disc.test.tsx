import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import TesteDisc from "./teste-disc";
import { RelatorioDisc } from "@/components/disc/relatorio-disc";
import { codificarDoc } from "@/lib/disc/disc-codigo";
import { T2, computeReport, decodeCode, type DocDisc, type Fator } from "@/lib/disc/disc-core";

// Percorre o formulário inteiro do candidato: intro → listas → ordenação → final → código.
describe("Teste DISC do candidato", () => {
  it("gera um código que o RH consegue ler de volta com o nome e as respostas do candidato", async () => {
    const salvos: string[] = [];
    render(<TesteDisc nomeCandidato="Maria Teste" salvarResultado={async (c) => { salvos.push(c); }} />);

    expect(screen.getByLabelText("Nome completo")).toHaveValue("Maria Teste");
    expect(screen.queryByLabelText("Empresa")).toBeNull();
    expect(screen.queryByLabelText("Cargo")).toBeNull();
    expect(screen.queryByLabelText("Setor")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));

    // Etapa 1: marca 6 palavras e avança
    const lista1 = within(screen.getByRole("group", { name: "Eu sou…" }));
    lista1.getAllByRole("button").slice(0, 6).forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    // Etapa 2: marca 5 palavras e avança
    const lista2 = within(screen.getByRole("group", { name: "O meu ambiente de trabalho espera que eu seja…" }));
    lista2.getAllByRole("button").slice(0, 5).forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    // Ordenação: 10 perguntas, 4 grupos cada, sempre tocando de cima para baixo
    for (let p = 0; p < T2.length; p++) {
      const cartoes = screen
        .getAllByRole("button")
        .filter((b) => b.hasAttribute("aria-pressed") && !b.textContent?.includes("Refazer"));
      expect(cartoes).toHaveLength(4);
      cartoes.forEach((c) => fireEvent.click(c));
      const avancar = screen.getByRole("button", { name: /Próxima pergunta|Concluir a ordenação/ });
      expect(avancar).not.toBeDisabled();
      fireEvent.click(avancar);
    }

    // Final: nível de talento e área
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "TI" } });
    fireEvent.click(screen.getByRole("button", { name: "Concluir avaliação" }));

    await waitFor(() => expect(salvos).toHaveLength(1));
    const codigo = salvos[0] ?? "";
    expect(codigo.length).toBeGreaterThan(50);
    expect(await screen.findByText("Validade das respostas")).toBeInTheDocument();
    const doc = decodeCode(codigo);
    expect(doc.nome).toBe("Maria Teste");
    expect(doc.p1.sel).toHaveLength(6);
    expect(doc.p2.sel).toHaveLength(5);
    expect(doc.t2).toHaveLength(T2.length);
    expect(doc.talentos).toBe(5);
    expect(doc.areaDesejada).toBe("TI");
    const X = computeReport(doc);
    expect(X.finalPct.D + X.finalPct.I + X.finalPct.S + X.finalPct.C).toBe(100);
  });

  it("não deixa avançar a etapa 1 com menos de 5 palavras", () => {
    render(<TesteDisc nomeCandidato="Ana Teste" salvarResultado={async () => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    const lista1 = within(screen.getByRole("group", { name: "Eu sou…" }));
    lista1.getAllByRole("button").slice(0, 4).forEach((b) => fireEvent.click(b));
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
  });
});

describe("Teste DISC: salvamento obrigatório", () => {
  it("não mostra o código se o salvamento falhar, e deixa tentar de novo", async () => {
    render(<TesteDisc nomeCandidato="Lia Teste" salvarResultado={async () => { throw new Error("Sem conexão."); }} />);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    within(screen.getByRole("group", { name: "Eu sou…" })).getAllByRole("button").slice(0, 5).forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    within(screen.getByRole("group", { name: "O meu ambiente de trabalho espera que eu seja…" })).getAllByRole("button").slice(0, 5).forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    for (let p = 0; p < T2.length; p++) {
      screen.getAllByRole("button").filter((b) => b.hasAttribute("aria-pressed") && !b.textContent?.includes("Refazer")).forEach((c) => fireEvent.click(c));
      fireEvent.click(screen.getByRole("button", { name: /Próxima pergunta|Concluir a ordenação/ }));
    }
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "TI" } });
    fireEvent.click(screen.getByRole("button", { name: "Concluir avaliação" }));
    expect(await screen.findByText("Sem conexão.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Concluir avaliação" })).not.toBeDisabled();
  });
});

describe("Teste DISC: ordenação", () => {
  it("o segundo toque num grupo já marcado tira o número dele", () => {
    render(<TesteDisc nomeCandidato="Rui Teste" salvarResultado={async () => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    within(screen.getByRole("group", { name: "Eu sou…" })).getAllByRole("button").slice(0, 5).forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    within(screen.getByRole("group", { name: "O meu ambiente de trabalho espera que eu seja…" })).getAllByRole("button").slice(0, 5).forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const cartoes = () =>
      screen.getAllByRole("button").filter((b) => b.hasAttribute("aria-pressed") && !b.textContent?.includes("Refazer"));
    const primeiro = cartoes()[0]!;
    fireEvent.click(primeiro);
    expect(primeiro).toHaveAttribute("aria-pressed", "true");
    expect(primeiro).toHaveTextContent("4");
    fireEvent.click(primeiro);
    expect(primeiro).toHaveAttribute("aria-pressed", "false");
    expect(primeiro).not.toHaveTextContent("4");
  });
});

describe("Resultado mostrado ao candidato", () => {
  it("não mostra o que o ambiente de trabalho pede", () => {
    const ordem: Fator[] = ["I", "C", "D", "S"];
    const doc: DocDisc = {
      nome: "Ana Teste",
      cargo: "",
      setor: "Processo seletivo",
      empresa: "",
      attempts: 1,
      finishedAt: new Date().toISOString(),
      p1: { sel: ["Sociável", "Alegre", "Extrovertido", "Expressivo", "Entusiasmado", "Comunicativo"], ms: 90000, firstMs: 3000, unmarks: 0 },
      p2: { sel: ["Organizado", "Detalhista", "Analítico", "Preciso", "Cauteloso"], ms: 80000, firstMs: 3000, unmarks: 0 },
      t2: Array.from({ length: 10 }, (_, i) => ({ row: i, seq: ordem, ms: 9000 })),
      focus: { blurs: 0, awayMs: 0 },
      totalMs: 200000,
      talentos: 4,
      areaDesejada: "Ainda não sei",
    };
    const lido = decodeCode(codificarDoc(doc));
    render(<RelatorioDisc doc={lido} visaoCandidato />);
    expect(screen.queryByText("Adaptação ao ambiente")).toBeNull();
    expect(screen.queryByText("Perfil exigido pelo ambiente")).toBeNull();
    expect(screen.queryByText("Comparativo entre os dois testes")).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/O ambiente de trabalho pede/);
    expect(document.body.textContent).not.toMatch(/Ambiente \d+%/);
  });
});

describe("Relatório DISC para o RH", () => {
  it("mostra o nome do perfil calculado pelo núcleo a partir do código", () => {
    const ordem: Fator[] = ["D", "I", "S", "C"];
    const doc: DocDisc = {
      nome: "Carlos Teste",
      cargo: "Analista",
      setor: "Fiscal",
      attempts: 1,
      finishedAt: new Date().toISOString(),
      p1: { sel: ["Determinado", "Competitivo", "Ousado", "Direto", "Decidido", "Calmo"], ms: 150000, firstMs: 4000, unmarks: 0 },
      p2: { sel: ["Organizado", "Detalhista", "Analítico", "Preciso", "Cauteloso"], ms: 120000, firstMs: 3000, unmarks: 0 },
      t2: Array.from({ length: 10 }, (_, i) => ({ row: i, seq: ordem, ms: 9000 })),
      focus: { blurs: 0, awayMs: 0 },
      totalMs: 300000,
      talentos: 4,
      areaDesejada: "TI",
    };
    const lido = decodeCode(codificarDoc(doc));
    render(<RelatorioDisc doc={lido} />);
    const esperado = computeReport(lido).prof.nome;
    expect(screen.getByRole("heading", { level: 1, name: esperado })).toBeInTheDocument();
    expect(screen.getByText("Validade das respostas")).toBeInTheDocument();
  });
});
