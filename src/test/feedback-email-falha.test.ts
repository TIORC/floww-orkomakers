import { describe, expect, it, vi } from "vitest";

// Simula o ambiente sem a chave do servidor: o cliente administrativo falha ao ser usado.
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: new Proxy(
    {},
    {
      get() {
        throw new Error("Missing Supabase environment variable(s): SUPABASE_SERVICE_ROLE_KEY.");
      },
    },
  ),
}));

import { enviarERegistrar, enviarSemInterromper } from "@/lib/emails.server";

const envio = {
  evento: "feedback_criado",
  referencia: "fb-1",
  destinatario: "pessoa@orcoma.com.br",
  assunto: "Você recebeu um novo feedback",
  html: "<p>oi</p>",
};

describe("e-mail de feedback sem a chave do servidor", () => {
  it("o envio normal falha", async () => {
    await expect(enviarERegistrar(envio)).rejects.toThrow("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("o feedback salvo não é interrompido: o e-mail volta como erro", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(enviarSemInterromper(envio)).resolves.toBe("erro");
  });
});
