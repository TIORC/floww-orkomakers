import { motion, type TargetAndTransition } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { BookOpen, CalendarDays, MessageSquareText, Search, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { aplicarSomenteAtivos } from "@/lib/desligamento";
import { CarinhaSvg, type TipoCarinha } from "@/components/painel/carinha-svg";
import { getIniciais } from "@/lib/iniciais";
import { DetalhesColaboradorDialog } from "@/components/painel/detalhes-colaborador-dialog";
import { EMOCOES_SENTIMENTO } from "@/components/painel/checkin-sentimento";
import { useUsuarioLogado } from "@/hooks/use-usuario-logado";

// A tipagem gerada do banco ainda não inclui colaboradores_importados.
const db = supabase as unknown as SupabaseClient<any>;

type Liderado = { id: string; nome: string; email: string; fotoUrl: string };

// Liderados: colaboradores ativos do mesmo setor do usuário (menos ele mesmo).
async function listarLiderados(setor: string, emailProprio: string): Promise<Liderado[]> {
  const { data, error } = await aplicarSomenteAtivos(
    db
      .from("colaboradores_importados")
      .select("id, nome, nome_completo, email, foto_url")
      .eq("departamento", setor)
      .order("nome", { ascending: true }),
  );
  if (error) throw error;
  type Linha = {
    id: string;
    nome: string | null;
    nome_completo: string | null;
    email: string | null;
    foto_url: string | null;
  };
  return ((data ?? []) as Linha[])
    .filter((c) => (c.email ?? "").toLowerCase() !== emailProprio.toLowerCase())
    .map((c) => ({
      id: String(c.id),
      nome: c.nome_completo || c.nome || "",
      email: c.email ?? "",
      fotoUrl: c.foto_url ?? "",
    }));
}

// Feedbacks recebidos no mês atual: e-mail do liderado -> data do mais recente.
async function feedbacksDoMes(emails: string[]): Promise<Record<string, string>> {
  if (!emails.length) return {};
  const inicioDoMes = new Date();
  inicioDoMes.setDate(1);
  inicioDoMes.setHours(0, 0, 0, 0);
  const { data, error } = await supabase
    .from("feedbacks")
    .select("destinatario_email, criado_em")
    .in("destinatario_email", emails)
    .gte("criado_em", inicioDoMes.toISOString())
    .order("criado_em", { ascending: false });
  if (error) throw error;
  const mapa: Record<string, string> = {};
  for (const f of data ?? []) {
    const chave = f.destinatario_email.toLowerCase();
    if (!(chave in mapa)) mapa[chave] = f.criado_em;
  }
  return mapa;
}

// Último check-in de humor dos últimos 7 dias: e-mail -> id da emoção. Só a emoção; o motivo não é lido.
async function humorRecente(emails: string[]): Promise<Record<string, string>> {
  if (!emails.length) return {};
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - 6);
  const iso = `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, "0")}-${String(inicio.getDate()).padStart(2, "0")}`;
  const { data, error } = await db
    .from("checkin_sentimento")
    .select("colaborador_email, emocao, data")
    .in("colaborador_email", emails)
    .gte("data", iso)
    .order("data", { ascending: false });
  if (error) throw error;
  const mapa: Record<string, string> = {};
  for (const c of (data ?? []) as { colaborador_email: string; emocao: string }[]) {
    const chave = c.colaborador_email.toLowerCase();
    if (!(chave in mapa)) mapa[chave] = c.emocao;
  }
  return mapa;
}

function CardIndicador({
  icone,
  rotulo,
  valor,
  dica,
}: {
  icone: ReactNode;
  rotulo: string;
  valor: string;
  dica: string;
}) {
  return (
    <div className="rounded-2xl border border-panel-active bg-panel p-4" title={dica}>
      <div className="flex items-center gap-2 text-sm text-white/80">
        <span className="text-brand" aria-hidden>
          {icone}
        </span>
        {rotulo}
      </div>
      <p className="mt-3 font-display text-3xl font-bold text-white">{valor}</p>
    </div>
  );
}

const GRADE = "grid grid-cols-[minmax(240px,2fr)_repeat(5,minmax(110px,1fr))] items-stretch gap-3";

const TONS_CELULA = {
  neutro: "bg-sky-600 text-white shadow-md shadow-sky-900/30",
  ok: "bg-emerald-500 text-white shadow-md shadow-emerald-900/30",
  alerta: "bg-red-500 text-white shadow-md shadow-red-900/30",
  vazio: "bg-slate-600 text-white/90 shadow-md shadow-black/20",
} as const;

// Movimento de cada carinha, de acordo com o clima da célula.
const MOVIMENTO_CARINHA: Record<keyof typeof TONS_CELULA, TargetAndTransition> = {
  neutro: { y: [0, -4, 0] },
  ok: { y: [0, -8, 0], rotate: [0, -12, 12, 0] },
  alerta: { x: [0, -3, 3, -3, 0] },
  vazio: { rotate: [0, -6, 6, 0] },
};

function Celula({
  tom,
  carinha,
  children,
}: {
  tom: keyof typeof TONS_CELULA;
  carinha?: TipoCarinha;
  children: ReactNode;
}) {
  return (
    <motion.div
      whileHover={{ scale: 1.05 }}
      transition={{ type: "spring", stiffness: 400, damping: 20 }}
      className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-3 text-center text-xs font-medium ${TONS_CELULA[tom]}`}
    >
      {carinha ? (
        <motion.span
          className="block size-10"
          animate={MOVIMENTO_CARINHA[tom]}
          transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.2, ease: "easeInOut" }}
        >
          <CarinhaSvg tipo={carinha} className="size-full" />
        </motion.span>
      ) : null}
      {children}
    </motion.div>
  );
}

function FotoLiderado({ nome, fotoUrl }: { nome: string; fotoUrl: string }) {
  return (
    <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-panel-active bg-background text-2xl font-semibold text-brand">
      {fotoUrl ? <img src={fotoUrl} alt="" className="size-full object-cover" /> : getIniciais(nome) || "—"}
    </span>
  );
}

// Visão Gestor da tela inicial: indicadores do time e os liderados do setor.
export function VisaoGestor({ acoes }: { acoes?: ReactNode }) {
  const { data: usuario } = useUsuarioLogado();
  const [busca, setBusca] = useState("");
  const [perfilId, setPerfilId] = useState<string | null>(null);

  const { data: liderados = [], isLoading } = useQuery({
    queryKey: ["visao-gestor-liderados", usuario?.setor, usuario?.email],
    queryFn: () => listarLiderados(usuario!.setor, usuario!.email),
    enabled: Boolean(usuario?.setor),
  });
  const emails = useMemo(() => liderados.map((l) => l.email).filter(Boolean), [liderados]);
  const { data: feedbacks = {} } = useQuery({
    queryKey: ["visao-gestor-feedbacks", emails],
    queryFn: () => feedbacksDoMes(emails),
    enabled: emails.length > 0,
  });
  const { data: humores = {} } = useQuery({
    queryKey: ["visao-gestor-humor", emails],
    queryFn: () => humorRecente(emails),
    enabled: emails.length > 0,
  });

  const comFeedback = liderados.filter((l) => l.email.toLowerCase() in feedbacks).length;
  const coberturaFeedback = liderados.length ? Math.round((comFeedback / liderados.length) * 100) : 0;
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const filtrados = termo ? liderados.filter((l) => l.nome.toLocaleLowerCase("pt-BR").includes(termo)) : liderados;

  return (
    <section aria-label="Visão Gestor" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-xl font-semibold text-muted-foreground">Acompanhe sua equipe!</h2>
        {acoes}
      </div>

      <div className="mt-4 grid gap-4 rounded-2xl bg-panel/40 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <CardIndicador
          icone={<UsersRound className="size-5" />}
          rotulo="Seu time"
          valor={String(liderados.length)}
          dica="Colaboradores ativos do seu setor."
        />
        <CardIndicador
          icone={<MessageSquareText className="size-5" />}
          rotulo="Cobertura de feedbacks"
          valor={`${coberturaFeedback}%`}
          dica="Percentual do time que recebeu ao menos um feedback neste mês."
        />
        <CardIndicador
          icone={<CalendarDays className="size-5" />}
          rotulo="Cobertura de 1:1"
          valor="—"
          dica="Sem dados ainda: as reuniões 1:1 ainda não têm fonte de dados."
        />
        <CardIndicador
          icone={<BookOpen className="size-5" />}
          rotulo="Progresso de PDI"
          valor="—"
          dica="Sem dados ainda: os planos de desenvolvimento ainda não têm fonte de dados."
        />
      </div>

      <label className="relative mt-4 block">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-white/60" aria-hidden />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Busque pelo nome do colaborador"
          aria-label="Buscar colaborador do time"
          className="h-12 w-full rounded-full border border-panel-active bg-panel pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand"
        />
      </label>

      <h3 className="mt-6 text-sm font-semibold text-white">Colaboradores</h3>
      {isLoading ? (
        <p className="mt-3 text-sm text-white/70">Carregando seu time...</p>
      ) : filtrados.length === 0 ? (
        <p className="mt-3 text-sm text-white/70">
          {liderados.length ? "Nenhum colaborador encontrado." : "Nenhum colaborador no seu setor."}
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <div className="min-w-[900px]">
            <div className={`${GRADE} border-b border-panel-active pb-3 text-sm font-semibold text-white`}>
              <span>Colaborador</span>
              {["Humor", "Feedback", "1:1", "Objetivos", "PDI"].map((coluna) => (
                <span key={coluna} className="text-center">
                  {coluna}
                </span>
              ))}
            </div>
            <ul className="mt-3 flex flex-col gap-3">
              {filtrados.map((l, indice) => {
                const emocao = EMOCOES_SENTIMENTO.find((e) => e.id === humores[l.email.toLowerCase()]);
                const feedbackEm = feedbacks[l.email.toLowerCase()];
                return (
                  <motion.li
                    key={l.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(indice, 10) * 0.06, duration: 0.35 }}
                    className={`${GRADE} rounded-2xl border border-panel-active bg-panel p-4`}
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <button
                        type="button"
                        onClick={() => setPerfilId(l.id)}
                        aria-label={`Ver perfil de ${l.nome}`}
                        className="group flex min-w-0 items-center gap-4 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <FotoLiderado nome={l.nome} fotoUrl={l.fotoUrl} />
                        <span className="min-w-0 text-sm font-semibold text-white group-hover:text-brand group-hover:underline">
                          {l.nome}
                        </span>
                      </button>
                    </div>
                    {emocao ? (
                      <Celula tom="neutro">
                        <motion.img src={emocao.imagem} alt="" className="size-12 object-contain" animate={MOVIMENTO_CARINHA.neutro} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.2 }} />
                        <span>{emocao.rotulo}</span>
                      </Celula>
                    ) : (
                      <Celula tom="vazio" carinha="neutra">Sem check-in</Celula>
                    )}
                    {feedbackEm ? (
                      <Celula tom="ok" carinha="festa">Recebido em {new Date(feedbackEm).toLocaleDateString("pt-BR")}</Celula>
                    ) : (
                      <Celula tom="alerta" carinha="preocupada">Sem feedback no mês</Celula>
                    )}
                    <Celula tom="vazio" carinha="timida">Em breve</Celula>
                    <Celula tom="vazio" carinha="timida">Em breve</Celula>
                    <Celula tom="vazio" carinha="timida">Em breve</Celula>
                  </motion.li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      <DetalhesColaboradorDialog
        identificador={perfilId ? { id: perfilId } : null}
        podeGerenciar={false}
        podeDesligar={false}
        resumido
        onFechar={() => setPerfilId(null)}
      />
    </section>
  );
}
