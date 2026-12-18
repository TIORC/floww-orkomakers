-- Plano de Desenvolvimento Individual (PDI): planos da pessoa e seus objetivos.
-- Cada pessoa vê e gerencia só os próprios planos.

create table if not exists public.planos_desenvolvimento (
  id uuid primary key default gen_random_uuid(),
  colaborador_email text not null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  prazo date,
  criado_em timestamptz not null default now(),
  finalizado_em timestamptz
);
create index if not exists planos_desenvolvimento_email_idx on public.planos_desenvolvimento (lower(colaborador_email));

create table if not exists public.pdi_objetivos (
  id uuid primary key default gen_random_uuid(),
  plano_id uuid not null references public.planos_desenvolvimento(id) on delete cascade,
  descricao text not null check (char_length(btrim(descricao)) between 1 and 300),
  prazo date,
  concluido boolean not null default false,
  concluido_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists pdi_objetivos_plano_idx on public.pdi_objetivos (plano_id);

alter table public.planos_desenvolvimento enable row level security;
alter table public.pdi_objetivos enable row level security;

drop policy if exists "pdi planos: dono" on public.planos_desenvolvimento;
create policy "pdi planos: dono" on public.planos_desenvolvimento for all to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email'))
  with check (lower(colaborador_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "pdi objetivos: dono" on public.pdi_objetivos;
create policy "pdi objetivos: dono" on public.pdi_objetivos for all to authenticated
  using (exists (
    select 1 from public.planos_desenvolvimento p
    where p.id = plano_id and lower(p.colaborador_email) = lower(auth.jwt() ->> 'email')
  ))
  with check (exists (
    select 1 from public.planos_desenvolvimento p
    where p.id = plano_id and lower(p.colaborador_email) = lower(auth.jwt() ->> 'email')
  ));

grant select, insert, update, delete on public.planos_desenvolvimento to authenticated;
grant select, insert, update, delete on public.pdi_objetivos to authenticated;
