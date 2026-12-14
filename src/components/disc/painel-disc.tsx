import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { BadgePerfil, CORES_3D_DISC } from "@/components/disc/badge-perfil-disc";
import { PERFIS_DISC, type PerfilDisc } from "@/components/processos-seletivos/perfis-disc";
import type { ColaboradorDisc } from "@/lib/disc-colaboradores";

const COR_SEM_PERFIL = "#64748b";

// O texto do tooltip precisa ser branco também nos itens e no título, senão o recharts o deixa escuro.
const ESTILO_TOOLTIP = {
  background: "#0b1220",
  border: "1px solid #1e293b",
  borderRadius: 8,
  fontSize: 13,
};
const ESTILO_TEXTO_TOOLTIP = { color: "#ffffff" };

type Contagem = Record<PerfilDisc | "nao", number>;

function contar(lista: ColaboradorDisc[]): Contagem {
  const c: Contagem = { Comunicador: 0, Executor: 0, Analista: 0, Planejador: 0, nao: 0 };
  for (const p of lista) c[p.perfil ?? "nao"] += 1;
  return c;
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

// Painel do relatório: distribuição na organização, por setor e por pessoa.
export function PainelDisc({ colaboradores }: { colaboradores: ColaboradorDisc[] }) {
  const [setorPessoa, setSetorPessoa] = useState("");
  const [buscaPessoa, setBuscaPessoa] = useState("");
  const [pessoaId, setPessoaId] = useState("");

  const total = useMemo(() => contar(colaboradores), [colaboradores]);

  const dadosOrganizacao = useMemo(
    () =>
      [
        ...PERFIS_DISC.map((p) => ({ nome: p.valor as string, valor: total[p.valor], cor: CORES_3D_DISC[p.valor].base })),
        { nome: "Sem perfil", valor: total.nao, cor: COR_SEM_PERFIL },
      ].filter((d) => d.valor > 0),
    [total],
  );

  const dadosSetores = useMemo(() => {
    const mapa = new Map<string, ColaboradorDisc[]>();
    for (const c of colaboradores) mapa.set(c.setor, [...(mapa.get(c.setor) ?? []), c]);
    return [...mapa.entries()]
      .map(([setor, lista]) => ({ setor, ...contar(lista), n: lista.length }))
      .sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR"));
  }, [colaboradores]);

  const setores = useMemo(() => dadosSetores.map((s) => s.setor), [dadosSetores]);

  const pessoas = useMemo(() => {
    const termo = buscaPessoa.trim().toLowerCase();
    return colaboradores.filter(
      (c) =>
        (!setorPessoa || c.setor === setorPessoa) && (!termo || c.nome.toLowerCase().includes(termo)),
    );
  }, [colaboradores, setorPessoa, buscaPessoa]);

  const pessoa = pessoas.find((c) => c.id === pessoaId) ?? null;
  const totalGeral = colaboradores.length || 1;

  return (
    <section className="rounded-2xl border border-panel-active bg-panel p-6 sm:p-8">
      <h2 className="font-display text-2xl font-semibold text-white">Perfil DISC da equipe</h2>
      <p className="mt-1 text-sm text-white/80">
        Distribuição dos colaboradores ativos na organização, por setor e individualmente.
      </p>

      {/* Organização */}
      <h3 className="mt-8 font-display text-lg font-semibold text-white">Organização</h3>
      <div className="mt-4 grid gap-6 rounded-xl border border-panel-active p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={dadosOrganizacao}
                dataKey="valor"
                nameKey="nome"
                innerRadius={62}
                outerRadius={100}
                paddingAngle={2}
                stroke="none"
              >
                {dadosOrganizacao.map((d) => (
                  <Cell key={d.nome} fill={d.cor} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={ESTILO_TOOLTIP}
                labelStyle={ESTILO_TEXTO_TOOLTIP}
                itemStyle={ESTILO_TEXTO_TOOLTIP}
                formatter={(valor) => `${valor} colaboradores`}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="grid gap-3">
          {dadosOrganizacao.map((d) => (
            <li key={d.nome} className="flex items-center gap-3 text-sm text-white">
              <span className="size-3 shrink-0 rounded-full" style={{ background: d.cor }} />
              <span className="flex-1">{d.nome}</span>
              <span className="tabular-nums font-semibold">{d.valor}</span>
              <span className="w-14 text-right tabular-nums text-white/70">
                {Math.round((d.valor / totalGeral) * 100)}%
              </span>
            </li>
          ))}
          <li className="text-xs text-white/60">{colaboradores.length} colaboradores ativos no total</li>
        </ul>
      </div>

      {/* Setores */}
      <h3 className="mt-8 font-display text-lg font-semibold text-white">Por setor</h3>
      <div className="mt-4 rounded-xl border border-panel-active p-4">
        {dadosSetores.length === 0 ? (
          <p className="py-6 text-center text-sm text-white/70">Nenhum colaborador encontrado.</p>
        ) : (
          <div style={{ height: Math.max(220, dadosSetores.length * 44 + 60) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dadosSetores} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
                <CartesianGrid horizontal={false} stroke="rgba(255,255,255,0.08)" />
                <XAxis type="number" allowDecimals={false} tick={{ fill: "#cbd5e1", fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="setor"
                  width={220}
                  tick={{ fill: "#e2e8f0", fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={ESTILO_TOOLTIP}
                  labelStyle={ESTILO_TEXTO_TOOLTIP}
                  itemStyle={ESTILO_TEXTO_TOOLTIP}
                  cursor={{ fill: "rgba(255,255,255,0.05)" }}
                />
                <Legend wrapperStyle={{ color: "#e2e8f0", fontSize: 12 }} />
                {PERFIS_DISC.map((p) => (
                  <Bar key={p.valor} dataKey={p.valor} name={p.valor} stackId="setor" fill={CORES_3D_DISC[p.valor].base} />
                ))}
                <Bar dataKey="nao" name="Sem perfil" stackId="setor" fill={COR_SEM_PERFIL} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {setores.length > 0 ? <p className="mt-2 text-xs text-white/60">{setores.length} setores</p> : null}
      </div>

      {/* Individual */}
      <h3 className="mt-8 font-display text-lg font-semibold text-white">Por colaborador</h3>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <select
          value={setorPessoa}
          onChange={(e) => {
            setSetorPessoa(e.target.value);
            setPessoaId("");
          }}
          aria-label="Filtrar colaborador por setor"
          className="h-11 rounded-lg border border-panel-active bg-background px-3 text-sm text-white"
        >
          <option value="">Todos os setores</option>
          {setores.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <label className="relative block w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/60" aria-hidden />
          <input
            type="search"
            value={buscaPessoa}
            onChange={(e) => {
              setBuscaPessoa(e.target.value);
              setPessoaId("");
            }}
            placeholder="Buscar pelo nome..."
            aria-label="Buscar colaborador pelo nome"
            className="h-11 w-full rounded-lg border border-panel-active bg-background pl-10 pr-3 text-sm text-white outline-none placeholder:text-white/50 focus-visible:ring-2 focus-visible:ring-brand"
          />
        </label>
        <select
          value={pessoa ? pessoa.id : ""}
          onChange={(e) => setPessoaId(e.target.value)}
          aria-label="Escolher colaborador"
          className="h-11 min-w-0 flex-1 rounded-lg border border-panel-active bg-background px-3 text-sm text-white sm:max-w-md"
        >
          <option value="">Selecione um colaborador ({pessoas.length})</option>
          {pessoas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      {pessoa ? (
        <div className="mt-4 flex flex-col items-center gap-6 rounded-xl border border-panel-active p-6 sm:flex-row">
          {pessoa.foto ? (
            <img src={pessoa.foto} alt={pessoa.nome} className="h-56 w-44 shrink-0 rounded-xl object-cover" />
          ) : (
            <div className="flex h-56 w-44 shrink-0 items-center justify-center rounded-xl bg-panel-active text-5xl font-semibold text-white">
              {iniciais(pessoa.nome)}
            </div>
          )}
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="text-2xl font-semibold text-white">{pessoa.nome}</p>
            <p className="mt-1 text-white/70">{[pessoa.cargo, pessoa.setor].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex shrink-0 items-start gap-6">
            {pessoa.perfil ? (
              <BadgePerfil perfil={pessoa.perfil} rotulo="Mais forte" />
            ) : (
              <p className="text-sm text-white/70">Perfil DISC ainda não definido</p>
            )}
            {pessoa.perfilSecundario ? (
              <BadgePerfil perfil={pessoa.perfilSecundario} rotulo="Secundário" />
            ) : null}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-white/70">Escolha um colaborador para ver a foto e o perfil DISC.</p>
      )}
    </section>
  );
}
