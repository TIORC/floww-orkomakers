import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

// A tipagem gerada do banco ainda não inclui cargos, cargo_senioridades e setores.
const db = supabase as unknown as SupabaseClient<any>;

export type Senioridade = {
  id: string;
  nivel: string;
  faixaMinima: number;
  salarioBase: number;
  faixaMaxima: number;
};

// Campos do documento "Descrição de Cargos". Listas são um item por linha.
// Linha extra da folha: título na célula da esquerda e conteúdo em uma ou duas colunas (ex.: Formação · Mínimo | Desejável).
export type CampoExtra = {
  titulo: string;
  duasColunas: boolean;
  rotulo1: string;
  conteudo: string;
  rotulo2: string;
  conteudo2: string;
};

export const EXTRA_VAZIO: CampoExtra = {
  titulo: "",
  duasColunas: false,
  rotulo1: "",
  conteudo: "",
  rotulo2: "",
  conteudo2: "",
};

export type DescritivoDetalhes = {
  carreira: string;
  area: string;
  departamento: string;
  subordinacao: string;
  supervisao: string;
  missao: string;
  responsabilidades: string;
  vivencia: string;
  desenvolvimentoInterno: string;
  observaveisSelecao: string;
  observaveisInternamente: string;
  revisao: string;
  // Campos adicionais criados pelo usuário; aparecem na folha depois das responsabilidades.
  extras: CampoExtra[];
};

export type ChaveTexto = Exclude<keyof DescritivoDetalhes, "extras">;

export const DESCRITIVO_VAZIO: DescritivoDetalhes = {
  carreira: "",
  area: "",
  departamento: "",
  subordinacao: "",
  supervisao: "",
  missao: "",
  responsabilidades: "",
  vivencia: "",
  desenvolvimentoInterno: "",
  observaveisSelecao: "",
  observaveisInternamente: "",
  revisao: "",
  extras: [],
};

export type Cargo = {
  id: string;
  nome: string;
  cbo: string;
  setor: string;
  descritivo: string;
  descritivoDetalhes: DescritivoDetalhes;
  senioridades: Senioridade[];
};

function lerDetalhes(bruto: unknown, missaoPadrao: string): DescritivoDetalhes {
  const obj = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const detalhes = { ...DESCRITIVO_VAZIO };
  for (const chave of Object.keys(detalhes) as (keyof DescritivoDetalhes)[]) {
    if (chave === "extras") continue;
    if (typeof obj[chave] === "string") detalhes[chave] = obj[chave] as string;
  }
  detalhes.extras = Array.isArray(obj["extras"])
    ? (obj["extras"] as unknown[])
        .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
        .map((e) => ({
          titulo: String(e["titulo"] ?? ""),
          duasColunas: e["duasColunas"] === true,
          rotulo1: String(e["rotulo1"] ?? ""),
          conteudo: String(e["conteudo"] ?? ""),
          rotulo2: String(e["rotulo2"] ?? ""),
          conteudo2: String(e["conteudo2"] ?? ""),
        }))
    : [];
  // Cargos com descritivo antigo (texto livre) mostram esse texto como missão.
  if (!detalhes.missao) detalhes.missao = missaoPadrao;
  return detalhes;
}

export type DadosCargo = {
  nome: string;
  cbo: string;
  setor: string;
};

export type DadosSenioridade = Omit<Senioridade, "id">;

// Ordem hierárquica dos cargos, do maior para o menor. Quem não se encaixa em nenhum fica no fim, em ordem alfabética.
const HIERARQUIA = ["coordenador", "lider", "analista", "assistente", "auxiliar", "estagi"];

function normalizarParaBusca(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function posicaoHierarquica(nome: string) {
  const normalizado = normalizarParaBusca(nome);
  const indice = HIERARQUIA.findIndex((palavra) => normalizado.includes(palavra));
  return indice === -1 ? HIERARQUIA.length : indice;
}

export function reconhecido(nome: string) {
  return posicaoHierarquica(nome) < HIERARQUIA.length;
}

// Quem pode ver o descritivo de qual cargo: o do próprio nível e os de níveis abaixo dele
// (Analista vê Analista, Assistente, Auxiliar e Estagiário; Assistente não vê o de Analista).
// Se o cargo da pessoa não está na hierarquia, ela vê só o descritivo do cargo com o mesmo nome.
export function podeVerDescritivo(cargoDaPessoa: string, cargoAlvo: string) {
  const pessoa = normalizarParaBusca(cargoDaPessoa).trim();
  const alvo = normalizarParaBusca(cargoAlvo).trim();
  if (!pessoa || !alvo) return false;
  if (pessoa === alvo) return true;
  if (!reconhecido(cargoDaPessoa) || !reconhecido(cargoAlvo)) return false;
  return posicaoHierarquica(cargoAlvo) >= posicaoHierarquica(cargoDaPessoa);
}

function compararHierarquia(a: Cargo, b: Cargo) {
  return (
    posicaoHierarquica(a.nome) - posicaoHierarquica(b.nome) || a.nome.localeCompare(b.nome, "pt-BR")
  );
}

// Cargos ordenados por nível hierárquico (Coordenador > Líder > Analista > Assistente > Auxiliar > Estagiário).
export async function listarCargos(): Promise<Cargo[]> {
  const { data, error } = await db
    .from("cargos")
    .select(
      "id, nome, cbo, setor, descritivo, descritivo_detalhes, cargo_senioridades(id, nivel, faixa_minima, salario_base, faixa_maxima, ordem)",
    )
    .order("nome", { ascending: true });
  if (error) throw error;

  const cargos: Cargo[] = (data ?? []).map((item: Record<string, unknown>) => {
    const senioridades = (item["cargo_senioridades"] as Record<string, unknown>[] | null) ?? [];
    return {
      id: String(item["id"]),
      nome: String(item["nome"] ?? ""),
      cbo: String(item["cbo"] ?? ""),
      setor: String(item["setor"] ?? ""),
      descritivo: String(item["descritivo"] ?? ""),
      descritivoDetalhes: lerDetalhes(
        item["descritivo_detalhes"],
        String(item["descritivo"] ?? ""),
      ),
      senioridades: [...senioridades]
        .sort((a, b) => Number(a["ordem"] ?? 0) - Number(b["ordem"] ?? 0))
        .map((senioridade) => ({
          id: String(senioridade["id"]),
          nivel: String(senioridade["nivel"] ?? ""),
          faixaMinima: Number(senioridade["faixa_minima"] ?? 0),
          salarioBase: Number(senioridade["salario_base"] ?? 0),
          faixaMaxima: Number(senioridade["faixa_maxima"] ?? 0),
        })),
    };
  });
  return cargos.sort(compararHierarquia);
}

// Cria ou atualiza o cargo e substitui as senioridades dele pelas informadas.
export async function salvarCargo(
  id: string | null,
  dados: DadosCargo,
  senioridades: DadosSenioridade[],
) {
  let cargoId = id;
  const registro = {
    nome: dados.nome,
    cbo: dados.cbo,
    setor: dados.setor,
    atualizado_em: new Date().toISOString(),
  };

  if (cargoId) {
    const { error } = await db.from("cargos").update(registro).eq("id", cargoId);
    if (error) throw error;
  } else {
    const { data, error } = await db.from("cargos").insert(registro).select("id").single();
    if (error) throw error;
    cargoId = String(data.id);
  }

  // Substitui as senioridades: remove as antigas e grava as da tela na ordem informada.
  const { error: erroRemover } = await db
    .from("cargo_senioridades")
    .delete()
    .eq("cargo_id", cargoId);
  if (erroRemover) throw erroRemover;

  if (senioridades.length > 0) {
    const { error: erroInserir } = await db.from("cargo_senioridades").insert(
      senioridades.map((senioridade, ordem) => ({
        cargo_id: cargoId,
        nivel: senioridade.nivel,
        faixa_minima: senioridade.faixaMinima,
        salario_base: senioridade.salarioBase,
        faixa_maxima: senioridade.faixaMaxima,
        ordem,
      })),
    );
    if (erroInserir) throw erroInserir;
  }
}

export async function excluirCargo(id: string) {
  const { error } = await db.from("cargos").delete().eq("id", id);
  if (error) throw error;
}

// Renomeia o cargo (só Desenvolvedor do Sistema e Administradores; o banco confere). Os colaboradores do mesmo setor
// que tinham o nome antigo passam a ter o novo, para continuarem vendo o descritivo.
export async function renomearCargo(id: string, nome: string) {
  const { error } = await db.rpc("renomear_cargo", { p_cargo_id: id, p_nome: nome });
  if (error) throw error;
}

export async function listarSetores(): Promise<string[]> {
  const { data, error } = await db
    .from("setores")
    .select("nome")
    .order("nome", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((setor: { nome: string }) => setor.nome);
}

// O cargo tem algum conteúdo de descritivo cadastrado?
export function temDescritivo(cargo: Cargo) {
  const d = cargo.descritivoDetalhes;
  const campos = (Object.keys(d) as (keyof DescritivoDetalhes)[]).filter(
    (k) => k !== "extras" && k !== "revisao",
  );
  return (
    cargo.descritivo.trim() !== "" ||
    d.extras.length > 0 ||
    campos.some((k) => (d[k] as string).trim() !== "")
  );
}

// Exclui o descritivo: limpa o texto e os campos do documento. O cargo e as senioridades continuam.
export async function excluirDescritivoCargo(id: string) {
  const { error } = await db
    .from("cargos")
    .update({ descritivo: "", descritivo_detalhes: {}, atualizado_em: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

// Grava só o descritivo do cargo (tela Descritivo de Cargos). O cadastro de cargos e salários não mexe nele.
// A missão também vai para a coluna "descritivo", usada na busca e na listagem.
export async function salvarDescritivoCargo(id: string, detalhes: DescritivoDetalhes) {
  const limpo = { ...detalhes };
  for (const chave of Object.keys(limpo) as (keyof DescritivoDetalhes)[]) {
    if (chave !== "extras") limpo[chave] = limpo[chave].trim();
  }
  // Campo sem título e sem conteúdo é descartado.
  limpo.extras = detalhes.extras
    .map((e) => ({
      titulo: e.titulo.trim(),
      duasColunas: e.duasColunas,
      rotulo1: e.rotulo1.trim(),
      conteudo: e.conteudo.trim(),
      rotulo2: e.duasColunas ? e.rotulo2.trim() : "",
      conteudo2: e.duasColunas ? e.conteudo2.trim() : "",
    }))
    .filter((e) => e.titulo || e.conteudo || e.conteudo2);
  const { error } = await db
    .from("cargos")
    .update({
      descritivo: limpo.missao.slice(0, 2000),
      descritivo_detalhes: limpo,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}
