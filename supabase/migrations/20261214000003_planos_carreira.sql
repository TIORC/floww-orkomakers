-- Plano de carreira em Y (galho especialista, galho generalista e base comum).
-- Leitura e escrita só para administradores e Desenvolvedor do Sistema (eh_rh_ou_administracao).

create table if not exists public.planos_carreira (
  id text primary key,
  linhas jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);

alter table public.planos_carreira enable row level security;

grant select, insert, update on public.planos_carreira to authenticated;

drop policy if exists "planos_carreira: leitura" on public.planos_carreira;
drop policy if exists "planos_carreira: gestao grava" on public.planos_carreira;
create policy "planos_carreira: gestao"
  on public.planos_carreira for all
  to authenticated
  using (public.eh_rh_ou_administracao())
  with check (public.eh_rh_ou_administracao());

insert into public.planos_carreira (id, linhas)
values (
  'y',
  '{"especialista":["Conselheiro","Mestre / Doutor","Especialista","Consultor"],"generalista":["Presidente","Diretor","Gerente","Coordenador / Supervisor"],"base":["Analista","Auxiliar","Estagiário","Assistente","Operador","Trainee","Aprendiz"]}'::jsonb
)
on conflict (id) do nothing;
