import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserMinus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import type { ColaboradorDiretorio } from "@/lib/colaboradores-diretorio";
import {
  adicionarGestorDeSetor,
  removerGestorDeSetor,
  type GestorDeSetor,
  type Setor,
} from "@/lib/setores";

type Props = {
  setor: Setor;
  gestores: GestorDeSetor[];
  // Todas as pessoas, só para mostrar o nome de quem já é gestor.
  pessoas: ColaboradorDiretorio[];
  // Só quem tem o nível Gestor pode ser incluído.
  candidatosGestores: ColaboradorDiretorio[];
  onFechar: () => void;
};

const CAMPO =
  "h-10 w-full rounded-lg border border-panel-active bg-background px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-brand";

// Gestores de um setor: quem está aqui vê e gere a equipe do setor no PDI, além dos liderados diretos.
export function GestoresDoSetorDialog({ setor, gestores, pessoas, candidatosGestores, onFechar }: Props) {
  const queryClient = useQueryClient();
  const [emailNovo, setEmailNovo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const doSetor = useMemo(() => gestores.filter((g) => g.setorNome === setor.nome), [gestores, setor.nome]);
  const nomePorEmail = useMemo(() => {
    const mapa = new Map<string, string>();
    pessoas.forEach((p) => mapa.set(p.email.trim().toLowerCase(), p.nome));
    return mapa;
  }, [pessoas]);
  const candidatos = useMemo(() => {
    const ja = new Set(doSetor.map((g) => g.gestorEmail.trim().toLowerCase()));
    return candidatosGestores
      .filter((p) => p.email && !ja.has(p.email.trim().toLowerCase()))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [candidatosGestores, doSetor]);

  async function atualizar() {
    await queryClient.invalidateQueries({ queryKey: ["setor-gestores"] });
    await queryClient.invalidateQueries({ queryKey: ["setores-gerenciados"] });
  }

  async function adicionar() {
    if (!emailNovo) return;
    setSalvando(true);
    try {
      await adicionarGestorDeSetor(setor.nome, emailNovo);
      await atualizar();
      setEmailNovo("");
      toast.success("Gestor incluído no setor.");
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível incluir o gestor.");
    } finally {
      setSalvando(false);
    }
  }

  async function remover(email: string) {
    if (!window.confirm(`Remover ${nomePorEmail.get(email.toLowerCase()) ?? email} como gestor de ${setor.nome}?`)) return;
    try {
      await removerGestorDeSetor(setor.nome, email);
      await atualizar();
      toast.success("Gestor removido do setor.");
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível remover o gestor.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gestores-setor-titulo"
        className="relative w-full max-w-lg rounded-2xl border border-panel-active bg-panel p-6 shadow-2xl"
      >
        <button
          type="button"
          aria-label="Fechar"
          onClick={onFechar}
          className="absolute right-4 top-4 rounded-md p-1.5 text-white/80 transition hover:bg-panel-active hover:text-white"
        >
          <X className="size-5" aria-hidden />
        </button>
        <h2 id="gestores-setor-titulo" className="font-display text-xl font-semibold text-white">
          Gestores de {setor.nome}
        </h2>
        <p className="mt-2 text-sm text-white/80">
          Os gestores do setor veem e gerem os PDIs de todos os colaboradores dele, além dos liderados diretos de cada um.
        </p>

        <ul className="mt-5 grid max-h-64 gap-2 overflow-y-auto">
          {doSetor.length === 0 ? (
            <li className="rounded-lg border border-dashed border-panel-active px-4 py-3 text-sm text-white/70">
              Nenhum gestor vinculado a este setor.
            </li>
          ) : (
            doSetor.map((g) => (
              <li
                key={g.gestorEmail}
                className="flex items-center justify-between gap-3 rounded-lg border border-panel-active px-4 py-2.5 text-sm text-white"
              >
                <span className="min-w-0 truncate">{nomePorEmail.get(g.gestorEmail.toLowerCase()) ?? g.gestorEmail}</span>
                <button
                  type="button"
                  aria-label={`Remover ${nomePorEmail.get(g.gestorEmail.toLowerCase()) ?? g.gestorEmail}`}
                  onClick={() => remover(g.gestorEmail)}
                  className="rounded-md p-1.5 text-destructive transition hover:bg-destructive/10"
                >
                  <UserMinus className="size-4" aria-hidden />
                </button>
              </li>
            ))
          )}
        </ul>

        <div className="mt-6 grid gap-2">
          <label htmlFor="novo-gestor-setor" className="text-sm font-semibold text-white">
            Incluir gestor
          </label>
          <div className="flex gap-2">
            <select
              id="novo-gestor-setor"
              value={emailNovo}
              onChange={(evento) => setEmailNovo(evento.target.value)}
              className={CAMPO}
            >
              <option value="">Escolha uma pessoa...</option>
              {candidatos.map((p) => (
                <option key={p.email} value={p.email}>
                  {p.nome}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={adicionar}
              disabled={!emailNovo || salvando}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-slate-900 shadow transition hover:brightness-110 disabled:opacity-60"
            >
              <UserPlus className="size-4" aria-hidden />
              Incluir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
