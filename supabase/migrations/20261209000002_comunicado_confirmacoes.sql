-- Comunicados obrigatórios: quem deve ler e concordar com cada comunicado novo.
-- comunicado_destinatarios é preenchida pelo servidor ao publicar (nunca pela tela).
-- comunicado_confirmacoes guarda o "Li" e o "Estou de Acordo" de cada pessoa.
-- As duas tabelas não têm políticas para usuários: só o servidor (service role) acessa.

create table if not exists public.comunicado_destinatarios (
  comunicado_id uuid not null references public.comunicados(id) on delete cascade,
  email text not null,
  primary key (comunicado_id, email)
);

create index if not exists comunicado_destinatarios_email_idx
  on public.comunicado_destinatarios (email);

create table if not exists public.comunicado_confirmacoes (
  comunicado_id uuid not null references public.comunicados(id) on delete cascade,
  email text not null,
  li_em timestamptz not null default now(),
  de_acordo_em timestamptz not null default now(),
  primary key (comunicado_id, email)
);

alter table public.comunicado_destinatarios enable row level security;
alter table public.comunicado_confirmacoes enable row level security;

revoke all on public.comunicado_destinatarios from anon, authenticated;
revoke all on public.comunicado_confirmacoes from anon, authenticated;
grant all on public.comunicado_destinatarios to service_role;
grant all on public.comunicado_confirmacoes to service_role;
