import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { listarColaboradoresDoSetor, listarTodosColaboradores } from "@/lib/colaboradores-diretorio";
import type { Mencao } from "@/lib/reconhecimentos";

// A tipagem gerada do banco ainda não inclui notificacoes.
const db = supabase as unknown as SupabaseClient<any>;

export type TipoPublicacao = "celebracao" | "reconhecimento" | "promocao";

const OBJETO: Record<TipoPublicacao, string> = {
  celebracao: "uma celebração",
  reconhecimento: "um reconhecimento",
  promocao: "um anúncio de promoção",
};

const TAMANHO_LOTE = 500;

// Avisa no sininho quem foi marcado. Pessoa marcada recebe o aviso direto; quem está num @setor recebe
// "para o setor X"; @todos recebe "para todos". Quem publicou não recebe. Cada pessoa recebe só um aviso.
export async function notificarMencoes({
  autorEmail,
  autorNome,
  autorFoto,
  tipo,
  mencoes,
}: {
  autorEmail: string;
  autorNome: string;
  autorFoto: string | null;
  tipo: TipoPublicacao;
  mencoes: Mencao[];
}) {
  const eu = autorEmail.trim().toLowerCase();
  const destinatarios = new Map<string, string>();
  const objeto = OBJETO[tipo];
  // Promoção tem a mesma mensagem para pessoa, setor e todos.
  const textoPromocao = `${autorNome} lhe enviou uma promoção! Parabéns e continue seu excelente trabalho`;

  // Pessoas marcadas diretamente têm prioridade sobre o aviso de setor ou de todos.
  for (const mencao of mencoes) {
    if (mencao.tipo !== "pessoa") continue;
    const email = mencao.valor.trim().toLowerCase();
    if (!email || email === eu) continue;
    destinatarios.set(
      email,
      tipo === "promocao" ? textoPromocao : `${autorNome} te enviou ${objeto}!`,
    );
  }

  for (const mencao of mencoes) {
    if (mencao.tipo === "setor") {
      const membros = await listarColaboradoresDoSetor([mencao.valor]);
      for (const membro of membros) {
        const email = membro.email.trim().toLowerCase();
        if (email && email !== eu && !destinatarios.has(email)) {
          destinatarios.set(
            email,
            tipo === "promocao" ? textoPromocao : `${autorNome} enviou ${objeto} para o setor ${mencao.rotulo}!`,
          );
        }
      }
    }
    if (mencao.tipo === "todos") {
      const pessoas = await listarTodosColaboradores();
      for (const pessoa of pessoas) {
        const email = pessoa.email.trim().toLowerCase();
        if (email && email !== eu && !destinatarios.has(email)) {
          destinatarios.set(email, tipo === "promocao" ? textoPromocao : `${autorNome} enviou ${objeto} para todos!`);
        }
      }
    }
  }

  const linhas = [...destinatarios.entries()].map(([email, texto]) => ({
    destinatario_email: email,
    tipo,
    texto,
    ator_nome: autorNome,
    ator_foto_url: autorFoto,
  }));

  for (let inicio = 0; inicio < linhas.length; inicio += TAMANHO_LOTE) {
    const { error } = await db.from("notificacoes").insert(linhas.slice(inicio, inicio + TAMANHO_LOTE));
    if (error) throw error;
  }
}
