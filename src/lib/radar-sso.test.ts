import { describe, expect, it, vi } from "vitest";

import { consumirTokenRadar, resolverLoginRadar } from "./radar-sso.server";

const resposta = (status: number, corpo: unknown) =>
  (async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;

describe("entrada pelo Radar", () => {
  it("aceita só resposta 200 com valid true e normaliza o e-mail", async () => {
    expect(await consumirTokenRadar("t", resposta(200, { valid: true, claims: { email: "  Ana@Orcoma.com.br " } }))).toBe(
      "ana@orcoma.com.br",
    );
    expect(await consumirTokenRadar("t", resposta(200, { valid: false, claims: { email: "ana@orcoma.com.br" } }))).toBeNull();
    expect(await consumirTokenRadar("t", resposta(401, { valid: true, claims: { email: "ana@orcoma.com.br" } }))).toBeNull();
  });

  it("token inválido não consulta contas nem gera código", async () => {
    const existeConta = vi.fn(async () => true);
    const gerarCodigo = vi.fn(async () => "hash");
    const r = await resolverLoginRadar("t", { consumirToken: async () => null, existeConta, gerarCodigo });
    expect(r).toEqual({ ok: false, motivo: "invalido" });
    expect(existeConta).not.toHaveBeenCalled();
    expect(gerarCodigo).not.toHaveBeenCalled();
  });

  it("pessoa sem conta é recusada e nenhuma conta é criada", async () => {
    const gerarCodigo = vi.fn(async () => "hash");
    const r = await resolverLoginRadar("t", {
      consumirToken: async () => "novo@orcoma.com.br",
      existeConta: async () => false,
      gerarCodigo,
    });
    expect(r).toEqual({ ok: false, motivo: "sem_cadastro" });
    expect(gerarCodigo).not.toHaveBeenCalled();
  });

  it("pessoa com conta recebe o código de entrada", async () => {
    const r = await resolverLoginRadar("t", {
      consumirToken: async () => "ana@orcoma.com.br",
      existeConta: async () => true,
      gerarCodigo: async () => "hash",
    });
    expect(r).toEqual({ ok: true, tokenHash: "hash" });
  });
});
