import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, X } from "lucide-react";

import { PainelSidebar } from "@/components/painel/painel-sidebar";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { PublicarComunicadoDialog } from "@/components/painel/publicar-comunicado-dialog";
import { podeComunicarTime, podeVerMenuRH, useUsuarioLogado } from "@/hooks/use-usuario-logado";
import { sanitizarComunicadoHtml } from "@/lib/sanitizar-comunicado";
import { listarSituacaoLeitura } from "@/lib/comunicados-obrigatorios.functions";

export const Route = createFileRoute("/comunicados")({
  head: () => ({
    meta: [{ title: "Comunicados — Orcoma Orkomakers" }],
  }),
  component: ComunicadosPage,
});

const ABAS = [
  { id: "destaque", rotulo: "Em Destaque" },
  { id: "geral", rotulo: "Geral" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

type Autor = { nome: string; fotoUrl: string | null };
type SituacaoLeitura = "lido" | "pendente";
type Comunicado = {
  id: string;
  titulo: string;
  mensagem: string;
  mensagem_html: string | null;
  destaque: boolean;
  publicado_em: string;
  autor_email: string | null;
  autor: Autor | null;
};

// Lista os comunicados e junta nome e foto de quem publicou (pelo e-mail do autor).
async function listarComunicados(): Promise<Comunicado[]> {
  const { data, error } = await supabase
    .from("comunicados")
    .select("id, titulo, mensagem, mensagem_html, destaque, publicado_em, autor_email")
    .order("publicado_em", { ascending: false });
  if (error) throw error;
  const lista = data ?? [];

  const emails = [
    ...new Set(lista.map((c) => c.autor_email).filter((e): e is string => Boolean(e))),
  ];
  const autores: Record<string, Autor> = {};
  if (emails.length > 0) {
    const { data: pessoas } = await supabase
      .from("colaboradores_importados")
      .select("email, nome, nome_completo, foto_url")
      .in("email", emails);
    for (const p of pessoas ?? []) {
      if (!p.email) continue;
      autores[p.email.trim().toLowerCase()] = {
        nome: p.nome || p.nome_completo || p.email,
        fotoUrl: p.foto_url || null,
      };
    }
  }
  return lista.map((c) => ({
    ...c,
    autor: c.autor_email ? (autores[c.autor_email] ?? null) : null,
  }));
}

function AutorComunicado({ autor }: { autor: Autor }) {
  return (
    <div className="flex items-center gap-3">
      <div className="size-9 shrink-0 overflow-hidden rounded-full border border-brand/50 bg-panel">
        <img
          src={autor.fotoUrl ?? "/images/avatar-padrao-leao.png"}
          alt={`Foto de ${autor.nome}`}
          className="size-full object-cover"
        />
      </div>
      <p className="text-sm text-white">{autor.nome}</p>
    </div>
  );
}

function PilulaLeitura({ situacao }: { situacao: SituacaoLeitura | undefined }) {
  if (!situacao) return <span className="text-white/50">—</span>;
  return (
    <span
      className={cn(
        "inline-block rounded-full border px-3 py-0.5 text-xs font-semibold",
        situacao === "lido"
          ? "border-brand/40 bg-brand/20 text-brand"
          : "border-white/30 bg-white/5 text-white/80",
      )}
    >
      {situacao === "lido" ? "Lido" : "Pendente"}
    </span>
  );
}

function EmptyComunicados({ destaque }: { destaque: boolean }) {
  return (
    <div className="flex min-h-[24rem] flex-col items-center justify-center px-6 py-12 text-center">
      <img
        src="/images/comunicados-vazio.png"
        alt=""
        aria-hidden
        className="mb-6 h-56 w-auto object-contain sm:h-64"
      />
      <h2 className="font-display text-lg font-semibold text-white">
        {destaque ? "Nenhum comunicado em destaque" : "Ainda não há comunicados"}
      </h2>
      <p className="mt-2 max-w-md text-sm text-white/80">
        {destaque
          ? "Quando houver uma informação importante em destaque, ela aparecerá aqui."
          : "Este espaço reúne novidades e informações compartilhadas pela sua empresa."}
      </p>
    </div>
  );
}

// Abre o comunicado inteiro. Fecha com Esc, com o X ou clicando fora.
function LerComunicado({ comunicado, onFechar }: { comunicado: Comunicado; onFechar: () => void }) {
  useEffect(() => {
    const aoApertar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
    };
    window.addEventListener("keydown", aoApertar);
    return () => window.removeEventListener("keydown", aoApertar);
  }, [onFechar]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ler-comunicado-titulo"
        className="flex h-[85vh] max-h-[90vh] w-full max-w-[1100px] flex-col rounded-2xl border border-brand/40 bg-panel shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-brand/30 px-6 py-4">
          <div>
            <p className="text-xs text-white/70">
              {new Date(comunicado.publicado_em).toLocaleString("pt-BR")}
            </p>
            <h2
              id="ler-comunicado-titulo"
              className="mt-1 font-display text-xl font-semibold text-white"
            >
              {comunicado.titulo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="grid size-8 shrink-0 place-items-center rounded-md text-white/80 hover:bg-brand/10 hover:text-white"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {comunicado.autor ? (
            <div className="mb-4">
              <AutorComunicado autor={comunicado.autor} />
            </div>
          ) : null}
          {comunicado.mensagem_html ? (
            <div
              className="text-sm text-white/90 [&_a]:text-brand [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-brand [&_blockquote]:pl-3 [&_blockquote]:italic [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
              dangerouslySetInnerHTML={{
                __html: sanitizarComunicadoHtml(comunicado.mensagem_html),
              }}
            />
          ) : (
            <p className="whitespace-pre-line text-sm text-white/90">{comunicado.mensagem}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ComunicadosPage() {
  // Sem escolha do usuário, abre em "Em Destaque" só se houver destaque; senão, abre em "Geral".
  const [abaEscolhida, setAba] = useState<Aba | null>(null);
  const [aberto, setAberto] = useState(false);
  const { data: usuario, isPending: carregandoUsuario } = useUsuarioLogado();
  // Só Administradores e Desenvolvedor do Sistema publicam "Novo Comunicado Geral" (empresa, departamento ou unidade).
  const gestorComunicados = podeVerMenuRH(usuario);
  const rotuloBotao = gestorComunicados ? "Novo Comunicado Geral" : "Publicar comunicado";
  const [abertoTime, setAbertoTime] = useState(false);
  const comunicaTime = podeComunicarTime(usuario);

  const [busca, setBusca] = useState("");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [filtroLeitura, setFiltroLeitura] = useState<"todos" | SituacaoLeitura>("todos");
  const [lendo, setLendo] = useState<Comunicado | null>(null);

  const { data: todos = [], isPending: carregandoComunicados } = useQuery({
    queryKey: ["comunicados"],
    queryFn: listarComunicados,
  });
  const obterSituacao = useServerFn(listarSituacaoLeitura);
  const { data: leitura = {} } = useQuery<Record<string, SituacaoLeitura>>({
    queryKey: ["comunicados-leitura"],
    queryFn: () => obterSituacao() as Promise<Record<string, SituacaoLeitura>>,
  });

  const aba: Aba = abaEscolhida ?? (todos.some((c) => c.destaque) ? "destaque" : "geral");
  const termo = busca.trim().toLowerCase();
  const lista = todos
    .filter((c) => aba !== "destaque" || c.destaque)
    .filter((c) => !termo || c.titulo.toLowerCase().includes(termo))
    .filter((c) => filtroLeitura === "todos" || leitura[c.id] === filtroLeitura);
  const semFiltros = !termo && filtroLeitura === "todos";

  return (
    <div className="flex min-h-screen w-full bg-background">
      <PainelSidebar />
      <main className="min-w-0 flex-1 px-4 pb-10 pt-24 sm:px-6 lg:px-10">
        <section className="min-h-[34rem] rounded-2xl border border-brand/40 bg-panel p-6 sm:p-8">
          <PublicarComunicadoDialog
            aberto={aberto}
            onFechar={() => setAberto(false)}
            titulo={rotuloBotao}
          />
          {comunicaTime ? (
            <PublicarComunicadoDialog
              aberto={abertoTime}
              onFechar={() => setAbertoTime(false)}
              titulo="Comunicar Meu Time"
              modo="time"
            />
          ) : null}
          {lendo ? <LerComunicado comunicado={lendo} onFechar={() => setLendo(null)} /> : null}

          <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-semibold text-white">Comunicados</h1>
              <p className="mt-2 max-w-2xl text-sm text-white/80">
                Melhore a comunicação na sua empresa com novidades e informações compartilhadas em
                um só lugar.
              </p>
            </div>
            <div className="flex min-h-9 flex-wrap items-center gap-3">
              {carregandoUsuario ? null : (
                <>
                  {comunicaTime ? (
                    <button
                      type="button"
                      onClick={() => setAbertoTime(true)}
                      className="rounded-lg border border-brand px-4 py-2 text-sm font-semibold text-brand shadow hover:bg-brand/10"
                    >
                      Comunicar Meu Time
                    </button>
                  ) : null}
                  {gestorComunicados ? (
                    <button
                      type="button"
                      onClick={() => setAberto(true)}
                      className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow hover:brightness-110"
                    >
                      {rotuloBotao}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </header>

          <div role="tablist" className="flex gap-2 border-b border-brand/30">
            {ABAS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={aba === item.id}
                onClick={() => setAba(item.id)}
                className={cn(
                  "-mb-px rounded-t-md border border-b-0 px-4 py-3 text-sm font-semibold transition",
                  aba === item.id
                    ? "border-brand bg-brand/10 text-brand"
                    : "border-transparent text-white/80 hover:text-white",
                )}
              >
                {item.rotulo}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <label className="relative min-w-[16rem] flex-1">
              <span className="sr-only">Buscar pelo assunto</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-brand"
                aria-hidden
              />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Busque pelo assunto"
                className="h-11 w-full rounded-lg border border-brand/40 bg-background pl-10 pr-3 text-sm text-white placeholder:text-white/50 outline-none focus:border-brand"
              />
            </label>
            <button
              type="button"
              onClick={() => setFiltrosAbertos((v) => !v)}
              aria-expanded={filtrosAbertos}
              className={cn(
                "h-11 rounded-lg border px-4 text-sm font-semibold text-brand hover:bg-brand/10",
                filtrosAbertos ? "border-brand bg-brand/10" : "border-brand/40",
              )}
            >
              Filtros
            </button>
            {filtrosAbertos ? (
              <label className="flex items-center gap-2 text-sm text-white/80">
                Leitura
                <select
                  value={filtroLeitura}
                  onChange={(e) => setFiltroLeitura(e.target.value as "todos" | SituacaoLeitura)}
                  className="h-11 rounded-lg border border-brand/40 bg-background px-3 text-sm text-white outline-none focus:border-brand"
                >
                  <option value="todos">Todos</option>
                  <option value="lido">Lido</option>
                  <option value="pendente">Pendente</option>
                </select>
              </label>
            ) : null}
          </div>

          {carregandoComunicados ? (
            <p className="mt-10 text-center text-sm text-white/70">Carregando comunicados...</p>
          ) : todos.length === 0 || (lista.length === 0 && semFiltros) ? (
            <EmptyComunicados destaque={aba === "destaque" && todos.length > 0} />
          ) : lista.length === 0 ? (
            <p className="mt-10 text-center text-sm text-white/70">
              Nenhum comunicado encontrado com esses filtros.
            </p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-brand/50 text-white">
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Assunto
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Publicação
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Autor
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Leitura
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((c) => (
                    <tr key={c.id} className="border-b border-brand/20 transition hover:bg-brand/5">
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => setLendo(c)}
                          className="text-left text-brand underline underline-offset-4 hover:text-brand"
                        >
                          {c.titulo}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-white/80">
                        {new Date(c.publicado_em).toLocaleDateString("pt-BR")}
                      </td>
                      <td className="px-3 py-3">
                        {c.autor ? (
                          <AutorComunicado autor={c.autor} />
                        ) : (
                          <span className="text-white/50">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <PilulaLeitura situacao={leitura[c.id]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
