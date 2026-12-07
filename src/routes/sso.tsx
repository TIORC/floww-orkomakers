import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { registrarAtividadeConta } from "@/lib/logs-do-sistema";
import { entrarPeloRadar } from "@/lib/radar-sso.functions";

export const Route = createFileRoute("/sso")({
  head: () => ({
    meta: [
      { title: "Entrando — Orcoma Orkomakers" },
      { name: "description", content: "Entrada automática pelo portal Radar 360 da Orcoma." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SsoPage,
});

const MENSAGEM_ERRO = "Não foi possível entrar pelo Radar. Entre com seu e-mail e senha.";

function SsoPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const entrar = useServerFn(entrarPeloRadar);
  const iniciado = useRef(false);

  useEffect(() => {
    // O token só vale uma vez: nunca processar duas vezes.
    if (iniciado.current) return;
    iniciado.current = true;

    const doHash = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
    const token = doHash || new URLSearchParams(window.location.search).get("token");
    // Tira o token do endereço antes de qualquer outra coisa, para não ficar no histórico.
    window.history.replaceState(null, "", "/sso");

    if (!token) {
      navigate({ to: "/login", replace: true });
      return;
    }

    (async () => {
      try {
        const resultado = await entrar({ data: { token } });
        if (!resultado.ok) throw new Error(resultado.motivo);
        const { error } = await supabase.auth.verifyOtp({ token_hash: resultado.tokenHash, type: "magiclink" });
        if (error) throw error;
        await registrarAtividadeConta("Entrou no sistema");
        await queryClient.invalidateQueries({ queryKey: ["usuario-logado"] });
        navigate({ to: "/", replace: true });
      } catch {
        toast.error(MENSAGEM_ERRO);
        navigate({ to: "/login", replace: true });
      }
    })();
  }, [entrar, navigate, queryClient]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background">
      <p className="text-sm text-white/80" role="status">
        Entrando...
      </p>
    </main>
  );
}
