import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  redirect,
  useLocation,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { PerfilFlutuante } from "@/components/perfil-flutuante";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

// Páginas que funcionam sem sessão. A de definir senha precisa da sessão criada pelo link do e-mail.
// A inscrição em vaga (/inscricao/<id>) é aberta a candidatos, que não têm login.
// /sso recebe quem vem do Radar 360 ainda sem sessão.
const ROTAS_PUBLICAS = ["/login", "/definir-senha", "/sso"];

// Links de redefinição de senha e de primeiro acesso entregam a sessão no endereço (#...type=recovery). Se o Supabase
// mandar para outra página (endereço não liberado na configuração de Auth), a pessoa entraria logada sem criar senha.
const ehLinkDeDefinirSenha = (hash: string) => /[#&]type=(recovery|invite)(&|$)/.test(hash);

const ehRotaPublica = (caminho: string) => ROTAS_PUBLICAS.includes(caminho) || caminho.startsWith("/inscricao/");

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Lovable App" },
      { name: "description", content: "Lovable Generated Project" },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "Lovable App" },
      { property: "og:description", content: "Lovable Generated Project" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "shortcut icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  // Sem sessão, qualquer página (inclusive o painel em "/") volta para o login, menos as rotas públicas.
  // Checado só no navegador: no servidor a sessão não está disponível.
  beforeLoad: async ({ location }) => {
    if (
      typeof window !== "undefined" &&
      location.pathname !== "/definir-senha" &&
      ehLinkDeDefinirSenha(window.location.hash)
    ) {
      // Envia para a tela de definir senha levando os dados do link, antes de qualquer outra coisa.
      window.location.replace(`/definir-senha${window.location.search}${window.location.hash}`);
      return;
    }
    if (typeof window === "undefined" || ehRotaPublica(location.pathname)) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", replace: true });
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const location = useLocation();
  const navigate = useNavigate();
  const naLogin = location.pathname === "/login";
  const naRotaPublica = ehRotaPublica(location.pathname);
  const [verificado, setVerificado] = useState(false);

  // Sem sessão, o sistema sempre começa pela tela de login, exceto nas rotas públicas (ex.: definir senha pelo link do e-mail).
  useEffect(() => {
    let ativo = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return;
      if (!data.session && !naRotaPublica) navigate({ to: "/login", replace: true });
      setVerificado(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (!sessao && evento === "SIGNED_OUT") navigate({ to: "/login", replace: true });
      // Sessão criada por link de redefinição: a senha precisa ser definida antes de usar o sistema.
      if (evento === "PASSWORD_RECOVERY" && window.location.pathname !== "/definir-senha") {
        navigate({ to: "/definir-senha", replace: true });
      }
    });
    return () => {
      ativo = false;
      sub.subscription.unsubscribe();
    };
  }, [naRotaPublica, navigate]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      {!naRotaPublica && verificado && <PerfilFlutuante />}
      {naLogin || verificado ? <Outlet /> : <div className="min-h-screen bg-background" />}
      {/* Mensagens de sucesso e erro (toast) em todas as telas. */}
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  );
}
