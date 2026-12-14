-- Controle de férias: direitos ajustados por ciclo, gozos (usufrutos) e alertas configuráveis.
-- Ciclos (aquisitivo e concessivo) não são tabela: são calculados a partir da admissão.
-- Leitura: RH/administração vê tudo; gestor vê só a equipe em que é gestor direto.
-- Escrita: só RH/administração. Gozos não são apagados: são cancelados, com motivo.

create extension if not exists btree_gist;

-- Dias de direito de um ciclo, quando diferente de 30 (faltas, art. 130) ou ajustado com justificativa.
create table if not exists public.ferias_direitos (
  colaborador_email text not null,
  ciclo_inicio date not null,
  dias_direito integer not null default 30 check (dias_direito between 0 and 30),
  motivo_ajuste text not null default '',
  ajustado_por text not null default '',
  ajustado_em timestamptz not null default now(),
  primary key (colaborador_email, ciclo_inicio)
);

-- Cada período de gozo, vinculado ao ciclo aquisitivo que ele usa.
create table if not exists public.ferias_usufrutos (
  id uuid primary key default gen_random_uuid(),
  colaborador_email text not null,
  ciclo_inicio date not null,
  inicio date not null,
  fim date not null,
  dias integer generated always as ((fim - inicio) + 1) stored,
  status text not null default 'programada' check (status in ('programada', 'gozada', 'cancelada')),
  substitui_id uuid references public.ferias_usufrutos (id) on delete set null,
  motivo_cancelamento text not null default '',
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  cancelado_por text,
  cancelado_em timestamptz,
  constraint ferias_usufrutos_periodo_valido check (fim >= inicio),
  -- Nenhum período (fora os cancelados) pode se sobrepor a outro do mesmo colaborador.
  constraint ferias_usufrutos_sem_sobreposicao exclude using gist (
    lower(colaborador_email) with =,
    daterange(inicio, fim, '[]') with &&
  ) where (status <> 'cancelada')
);

create index if not exists ferias_usufrutos_colaborador_idx
  on public.ferias_usufrutos (colaborador_email, ciclo_inicio);

-- Intervalos de alerta (dias antes do fim do concessivo / da aquisição do próximo período). Editável pelo RH.
create table if not exists public.ferias_alertas_config (
  id text primary key,
  dias integer[] not null default '{90,60,30,15}',
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null default ''
);

insert into public.ferias_alertas_config (id, dias)
values ('padrao', '{90,60,30,15}')
on conflict (id) do nothing;

-- Quem pode ver as férias de um colaborador: RH/administração, ou o gestor direto dele.
create or replace function public.pode_ver_ferias_de(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.eh_rh_ou_administracao()
    or exists (
      select 1
      from public.colaboradores_importados c
      where lower(c.email) = lower(p_email)
        and lower(c.gestor_direto_email) = lower(auth.jwt() ->> 'email')
    );
$$;

revoke execute on function public.pode_ver_ferias_de(text) from public, anon;
grant execute on function public.pode_ver_ferias_de(text) to authenticated;

alter table public.ferias_direitos enable row level security;
alter table public.ferias_usufrutos enable row level security;
alter table public.ferias_alertas_config enable row level security;

drop policy if exists "ferias direitos: ver" on public.ferias_direitos;
create policy "ferias direitos: ver"
  on public.ferias_direitos for select to authenticated
  using (public.pode_ver_ferias_de(colaborador_email));

drop policy if exists "ferias direitos: gerir" on public.ferias_direitos;
create policy "ferias direitos: gerir"
  on public.ferias_direitos for all to authenticated
  using (public.eh_rh_ou_administracao())
  with check (public.eh_rh_ou_administracao());

drop policy if exists "ferias usufrutos: ver" on public.ferias_usufrutos;
create policy "ferias usufrutos: ver"
  on public.ferias_usufrutos for select to authenticated
  using (public.pode_ver_ferias_de(colaborador_email));

drop policy if exists "ferias usufrutos: gerir" on public.ferias_usufrutos;
create policy "ferias usufrutos: gerir"
  on public.ferias_usufrutos for all to authenticated
  using (public.eh_rh_ou_administracao())
  with check (public.eh_rh_ou_administracao());

drop policy if exists "ferias alertas: ler" on public.ferias_alertas_config;
create policy "ferias alertas: ler"
  on public.ferias_alertas_config for select to authenticated
  using (true);

drop policy if exists "ferias alertas: gerir" on public.ferias_alertas_config;
create policy "ferias alertas: gerir"
  on public.ferias_alertas_config for all to authenticated
  using (public.eh_rh_ou_administracao())
  with check (public.eh_rh_ou_administracao());

-- Sem delete em gozos: correção é cancelar (status 'cancelada') e registrar de novo.
grant select, insert, update on public.ferias_usufrutos to authenticated;
grant select, insert, update, delete on public.ferias_direitos to authenticated;
grant select, insert, update on public.ferias_alertas_config to authenticated;
