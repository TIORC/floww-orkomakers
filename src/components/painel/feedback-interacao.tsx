import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SmilePlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

// As tabelas de respostas e reações ainda não constam na tipagem gerada do banco.
const db = supabase as unknown as SupabaseClient<any>;

const EMOJIS = ["👍", "❤️", "👏", "🎉", "🙏", "💪"];

type Resposta = { id: string; autor_email: string; mensagem: string; criado_em: string };
type Reacao = { id: string; autor_id: string; emoji: string };

// Reações em emoji e respostas de um feedback. Quem enviou ou recebeu vê e reage; só quem recebeu responde.
export function FeedbackInteracao({
  feedbackId,
  meuId,
  meuEmail,
  nomeDe,
  podeResponder,
}: {
  feedbackId: string;
  meuId: string;
  meuEmail: string;
  nomeDe: (email: string) => string;
  // Só quem recebeu o feedback pode respondê-lo.
  podeResponder: boolean;
}) {
  const queryClient = useQueryClient();
  const [texto, setTexto] = useState("");
  const [seletorAberto, setSeletorAberto] = useState(false);

  const { data: reacoes = [] } = useQuery({
    queryKey: ["feedback-reacoes", feedbackId],
    queryFn: async () => {
      const { data, error } = await db
        .from("feedback_reacoes")
        .select("id, autor_id, emoji")
        .eq("feedback_id", feedbackId);
      if (error) throw error;
      return (data ?? []) as Reacao[];
    },
  });
  const { data: respostas = [] } = useQuery({
    queryKey: ["feedback-respostas", feedbackId],
    queryFn: async () => {
      const { data, error } = await db
        .from("feedback_respostas")
        .select("id, autor_email, mensagem, criado_em")
        .eq("feedback_id", feedbackId)
        .order("criado_em", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Resposta[];
    },
  });

  const alternarReacao = useMutation({
    mutationFn: async (emoji: string) => {
      const minha = reacoes.find((r) => r.autor_id === meuId && r.emoji === emoji);
      const { error } = minha
        ? await db.from("feedback_reacoes").delete().eq("id", minha.id)
        : await db.from("feedback_reacoes").insert({ feedback_id: feedbackId, emoji });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["feedback-reacoes", feedbackId] }),
    onError: () => toast.error("Não foi possível reagir."),
  });

  const responder = useMutation({
    mutationFn: async (mensagem: string) => {
      const { error } = await db
        .from("feedback_respostas")
        .insert({ feedback_id: feedbackId, autor_email: meuEmail, mensagem });
      if (error) throw error;
    },
    onSuccess: () => {
      setTexto("");
      return queryClient.invalidateQueries({ queryKey: ["feedback-respostas", feedbackId] });
    },
    onError: () => toast.error("Não foi possível enviar a resposta."),
  });

  // Emojis com a contagem e se a pessoa logada já reagiu.
  const agrupadas = Array.from(
    reacoes.reduce(
      (mapa, r) => mapa.set(r.emoji, [...(mapa.get(r.emoji) ?? []), r]),
      new Map<string, Reacao[]>(),
    ),
  );

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const mensagem = texto.trim();
    if (mensagem) responder.mutate(mensagem);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {agrupadas.map(([emoji, lista]) => {
          const minha = lista.some((r) => r.autor_id === meuId);
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => alternarReacao.mutate(emoji)}
              aria-pressed={minha}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm transition",
                minha
                  ? "border-brand bg-brand/20 text-white"
                  : "border-panel-active text-white/90 hover:bg-panel-active/60",
              )}
            >
              <span>{emoji}</span>
              <span className="text-xs font-semibold">{lista.length}</span>
            </button>
          );
        })}
        <div className="relative">
          <button
            type="button"
            aria-label="Reagir com emoji"
            aria-expanded={seletorAberto}
            onClick={() => setSeletorAberto((a) => !a)}
            className="inline-flex size-8 items-center justify-center rounded-full border border-panel-active text-white/80 transition hover:bg-panel-active/60"
          >
            <SmilePlus className="size-4" aria-hidden />
          </button>
          {seletorAberto ? (
            <div className="absolute left-0 top-10 z-10 flex gap-1 rounded-xl border border-panel-active bg-panel p-2 shadow-xl">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    alternarReacao.mutate(emoji);
                    setSeletorAberto(false);
                  }}
                  className="rounded-md px-1.5 py-1 text-lg transition hover:bg-panel-active"
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {respostas.length > 0 ? (
        <ul className="space-y-2">
          {respostas.map((r) => (
            <li
              key={r.id}
              className={cn(
                "max-w-[85%] rounded-xl px-3 py-2 text-sm text-white",
                r.autor_email.toLowerCase() === meuEmail.toLowerCase()
                  ? "ml-auto bg-brand/25"
                  : "bg-panel-active",
              )}
            >
              <p className="text-xs font-semibold text-white/70">
                {nomeDe(r.autor_email)} ·{" "}
                {new Date(r.criado_em).toLocaleString("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </p>
              <p className="whitespace-pre-wrap break-words">{r.mensagem}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {podeResponder ? (
        <form onSubmit={enviar} className="space-y-2">
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="Responder feedback"
            aria-label="Responder feedback"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={responder.isPending || !texto.trim()}
              className="bg-brand text-slate-900 hover:bg-brand/90"
            >
              {responder.isPending ? "Enviando..." : "Enviar"}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
