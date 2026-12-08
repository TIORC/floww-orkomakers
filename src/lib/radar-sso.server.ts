// Entrada automática vinda do portal Radar 360. O token nunca é gravado em log.
const URL_RADAR = "https://mgcvpmlmstmzqktvvrzz.supabase.co/functions/v1/system-token-consume";
const SISTEMA = "floww-orcomakers";

export type ResultadoSso =
  | { ok: true; tokenHash: string }
  | { ok: false; motivo: "invalido" | "sem_cadastro" | "erro" };

export type DependenciasSso = {
  // Valida o token no Radar e devolve o e-mail (minúsculo, sem espaços), ou null se o token não vale.
  consumirToken: (token: string) => Promise<string | null>;
  // Diz se já existe conta com este e-mail neste sistema.
  existeConta: (email: string) => Promise<boolean>;
  // Gera o código de entrada (sem enviar e-mail) para uma conta que já existe.
  gerarCodigo: (email: string) => Promise<string | null>;
};

export async function consumirTokenRadar(token: string, buscar: typeof fetch = fetch): Promise<string | null> {
  let resposta: Response;
  try {
    resposta = await buscar(URL_RADAR, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ system: SISTEMA, token }),
    });
  } catch {
    return null;
  }
  if (resposta.status !== 200) return null;
  const corpo = (await resposta.json().catch(() => null)) as {
    valid?: unknown;
    claims?: { email?: unknown };
  } | null;
  if (!corpo || corpo.valid !== true) return null;
  const email = typeof corpo.claims?.email === "string" ? corpo.claims.email.trim().toLowerCase() : "";
  return email || null;
}

// A checagem de conta vem ANTES de gerar o código: gerar o código para um e-mail sem conta criaria a conta.
export async function resolverLoginRadar(token: string, deps: DependenciasSso): Promise<ResultadoSso> {
  const email = await deps.consumirToken(token);
  if (!email) return { ok: false, motivo: "invalido" };
  if (!(await deps.existeConta(email))) return { ok: false, motivo: "sem_cadastro" };
  const tokenHash = await deps.gerarCodigo(email);
  if (!tokenHash) return { ok: false, motivo: "erro" };
  return { ok: true, tokenHash };
}
