import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { LayoutAcesso } from "@/components/login/layout-acesso";
import { TelaCarregamento } from "@/components/login/tela-carregamento";
import { emailPermitido, MENSAGEM_DOMINIO_EMAIL } from "@/lib/dominios-email";
import { registrarAtividadeConta } from "@/lib/logs-do-sistema";
import { registrarAcessoDiarioOrcoins } from "@/lib/orcoins";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Entrar — Orcoma Orkomakers" }],
  }),
  component: LoginPage,
});

const TEMPO_MINIMO_CARREGAMENTO_MS = 5000;

const CAMPO =
  "w-full rounded-xl border border-panel-active bg-background px-4 py-3 text-sm text-white outline-none placeholder:text-white/50 transition focus:border-brand focus:ring-2 focus:ring-brand/30";

function LoginPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [entrando, setEntrando] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const [criarConta, setCriarConta] = useState(false);

  // Mostra a tela de carregamento por no mínimo 5 s, enquanto o usuário e o painel são preparados.
  async function abrirPainel() {
    setEntrando(true);
    await Promise.all([
      new Promise((resolver) => setTimeout(resolver, TEMPO_MINIMO_CARREGAMENTO_MS)),
      // Descarta o usuário em cache (buscado antes do login), para o perfil mostrar quem entrou.
      queryClient.invalidateQueries({ queryKey: ["usuario-logado"] }),
      router.preloadRoute({ to: "/" }).catch(() => undefined),
    ]);
    navigate({ to: "/" });
  }

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCarregando(true);
    setMensagem(null);
    if (criarConta) {
      if (!emailPermitido(email)) {
        setCarregando(false);
        setMensagem(MENSAGEM_DOMINIO_EMAIL);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password: senha,
        options: { emailRedirectTo: window.location.origin },
      });
      setCarregando(false);
      if (error) {
        setMensagem(
          error.message.includes("registered")
            ? "Este e-mail já tem conta."
            : "Não foi possível criar a conta. Use uma senha com pelo menos 6 caracteres.",
        );
        return;
      }
      if (!data.session) {
        setMensagem("Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.");
        setCriarConta(false);
        return;
      }
      await abrirPainel();
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setCarregando(false);
    if (error) {
      setMensagem("E-mail ou senha inválidos.");
      return;
    }
    await registrarAtividadeConta("Entrou no sistema");
    await registrarAcessoDiarioOrcoins();
    await abrirPainel();
  }

  async function esqueciSenha() {
    if (!email) {
      setMensagem("Informe seu e-mail para redefinir a senha.");
      return;
    }
    setCarregando(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/definir-senha`,
    });
    setCarregando(false);
    setMensagem(
      error
        ? "Não foi possível enviar o e-mail de redefinição."
        : "Enviamos um link de redefinição para o seu e-mail.",
    );
  }

  return (
    <LayoutAcesso>
      {entrando ? <TelaCarregamento /> : null}
      <section className="w-full max-w-md rounded-2xl border border-panel-active bg-panel p-8 shadow-2xl sm:p-10">
        <div className="text-center">
          <img
            src="/images/logo-orcoma-floww.png"
            alt="Orcoma Floww"
            className="mx-auto h-20 w-auto object-contain"
          />
        </div>

        <form onSubmit={entrar} className="mt-8">
          <h1 className="font-display text-2xl font-semibold text-white">
            {criarConta ? "Criar sua conta" : "Entrar na sua conta"}
          </h1>
          <p className="mt-2 text-sm text-white/80">
            Use suas credenciais corporativas para acessar o painel.
          </p>

          <label htmlFor="email" className="mt-8 block text-sm font-medium text-white">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            placeholder="nome@empresa.com.br"
            className={`${CAMPO} mt-2`}
          />

          <label htmlFor="senha" className="mt-6 block text-sm font-medium text-white">
            Senha
          </label>
          <div className="relative mt-2">
            <input
              id="senha"
              type={mostrarSenha ? "text" : "password"}
              required
              autoComplete={criarConta ? "new-password" : "current-password"}
              value={senha}
              onChange={(evento) => setSenha(evento.target.value)}
              placeholder="••••••••"
              className={`${CAMPO} pr-12`}
            />
            <button
              type="button"
              onClick={() => setMostrarSenha((atual) => !atual)}
              aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
              aria-pressed={mostrarSenha}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-white/70 transition hover:text-brand"
            >
              {mostrarSenha ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>

          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={esqueciSenha}
              className="text-sm font-medium text-brand transition hover:brightness-110"
            >
              Esqueci a minha senha
            </button>
          </div>

          {mensagem ? (
            <p className="mt-5 rounded-xl bg-brand/10 px-4 py-3 text-sm font-medium text-brand">
              {mensagem}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={carregando}
            className="mt-7 w-full rounded-xl bg-brand px-5 py-3.5 text-sm font-semibold tracking-wide text-slate-900 shadow transition hover:brightness-110 disabled:opacity-60"
          >
            {carregando ? "Aguarde..." : criarConta ? "Criar conta" : "Entrar"}
          </button>

          <button
            type="button"
            onClick={() => {
              setCriarConta((v) => !v);
              setMensagem(null);
            }}
            className="mt-5 w-full text-center text-sm font-medium text-brand underline-offset-4 hover:underline"
          >
            {criarConta ? "Já tenho conta — entrar" : "Não tem conta? Criar conta"}
          </button>

          <p className="mt-6 text-center text-xs text-white/60">Acesso restrito a colaboradores</p>
        </form>
      </section>
    </LayoutAcesso>
  );
}
