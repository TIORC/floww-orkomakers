-- Tarefas de integração (ONBOARDING - Novo Início): progresso e aprendizados de cada pessoa.
-- A lista de tarefas e o conteúdo ficam no código (src/lib/onboarding-novo-inicio.ts e
-- src/components/painel/onboarding-tarefas-conteudo.tsx); aqui só fica o que cada pessoa preencheu.
create table if not exists public.onboarding_tarefas (
  colaborador_email text not null,
  tarefa text not null check (tarefa in ('politicas', 'reclamacoes', 'iso', 'gestta')),
  progresso text not null default 'nao_iniciado'
    check (progresso in ('nao_iniciado', 'em_andamento', 'concluido')),
  aprendizados text not null default '' check (char_length(aprendizados) <= 5000),
  concluida_em timestamptz,
  atualizado_em timestamptz not null default now(),
  primary key (colaborador_email, tarefa),
  constraint onboarding_tarefas_concluida_coerente
    check ((progresso = 'concluido') = (concluida_em is not null))
);

alter table public.onboarding_tarefas enable row level security;

-- Cada pessoa lê e altera só as próprias tarefas.
drop policy if exists "onboarding tarefas: proprio" on public.onboarding_tarefas;
create policy "onboarding tarefas: proprio" on public.onboarding_tarefas for all to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email'))
  with check (lower(colaborador_email) = lower(auth.jwt() ->> 'email'));

grant select, insert, update, delete on public.onboarding_tarefas to authenticated;
