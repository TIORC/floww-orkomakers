import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const listar = vi.fn();
const confirmar = vi.fn();

vi.mock("@tanstack/react-start", () => ({
  useServerFn: (fn: unknown) => (fn === "listar" ? listar : confirmar),
}));
vi.mock("@/lib/comunicados-obrigatorios.functions", () => ({
  listarComunicadosObrigatorios: "listar",
  confirmarComunicadoObrigatorio: "confirmar",
}));

import { ComunicadoObrigatorioPopup } from "./comunicado-obrigatorio";

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ComunicadoObrigatorioPopup />
    </QueryClientProvider>,
  );
}

const comunicado = {
  id: "11111111-1111-4111-8111-111111111111",
  titulo: "Novo horário",
  mensagem: "A partir de amanhã o expediente muda.",
  mensagem_html: null,
  publicado_em: "2026-12-09T12:00:00Z",
};

describe("ComunicadoObrigatorioPopup", () => {
  beforeEach(() => {
    cleanup();
    listar.mockReset();
    confirmar.mockReset();
  });

  it("não aparece quando não há comunicado pendente", async () => {
    listar.mockResolvedValue([]);
    renderizar();
    await waitFor(() => expect(listar).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("não tem botão de fechar e só libera o botão com Li e Estou de Acordo marcados", async () => {
    listar.mockResolvedValue([comunicado]);
    confirmar.mockResolvedValue({ ok: true });
    renderizar();

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /fechar|close/i })).toBeNull();

    const botao = screen.getByRole("button", { name: "Confirmar leitura e continuar" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText("Li o comunicado"));
    expect(botao.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText("Estou de Acordo"));
    expect(botao.disabled).toBe(false);

    fireEvent.click(botao);
    await waitFor(() =>
      expect(confirmar).toHaveBeenCalledWith({ data: { comunicadoId: comunicado.id } }),
    );
  });
});
