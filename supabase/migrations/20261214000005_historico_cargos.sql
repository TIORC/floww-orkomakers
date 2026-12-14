-- Histórico de cargos da pessoa (linha do tempo da carreira).
-- Um registro inicial por colaborador (cargo atual, desde a admissão) e um novo a cada mudança de cargo,
-- cargo visível, departamento ou nível de acesso. Gravado por gatilho: quem edita o cadastro não precisa lembrar.
-- Não existe histórico anterior a esta migração: o que já mudou antes não está no sistema.

create table if not exists public.colaborador_historico_cargos (
  id uuid primary key default gen_random_uuid(),
  colaborador_email text not null,
  cargo text not null default '',
  cargo_visivel text not null default '',
  departamento text not null default '',
  -- Nível de acesso naquele período (ex.: 'gestor'). Usado para destacar o cartão de quem virou gestor.
  nivel_acesso text not null default '',
  inicio date not null,
  origem text not null default 'alteracao' check (origem in ('inicial', 'alteracao')),
  registrado_em timestamptz not null default now()
);

create index if not exists colaborador_historico_cargos_email_idx
  on public.colaborador_historico_cargos (lower(colaborador_email), inicio);

alter table public.colaborador_historico_cargos enable row level security;

-- Cada pessoa vê a própria carreira; RH/administração vê de todos.
drop policy if exists "historico cargos: ver" on public.colaborador_historico_cargos;
create policy "historico cargos: ver"
  on public.colaborador_historico_cargos for select to authenticated
  using (
    lower(colaborador_email) = lower(auth.jwt() ->> 'email')
    or public.eh_rh_ou_administracao()
  );

-- Escrita só pelo gatilho (dono da função). Ninguém insere, altera ou apaga direto.
grant select on public.colaborador_historico_cargos to authenticated;

-- Converte DD/MM/AAAA (como vem da planilha) em data. Texto inválido vira nulo, sem erro.
create or replace function public.data_br_para_data(p text)
returns date
language plpgsql
immutable
as $$
begin
  if p ~ '^\d{2}/\d{2}/\d{4}$' then
    return to_date(p, 'DD/MM/YYYY');
  end if;
  return null;
exception when others then
  return null;
end;
$$;

create or replace function public.registrar_historico_cargo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.cargo, '') = '' and coalesce(new.cargo_visivel, '') = '' then
    return null;
  end if;

  if tg_op = 'INSERT' then
    insert into public.colaborador_historico_cargos
      (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, inicio, origem)
    values (
      new.email,
      coalesce(new.cargo, ''),
      coalesce(new.cargo_visivel, ''),
      coalesce(new.departamento, ''),
      coalesce(new.nivel_acesso, ''),
      coalesce(public.data_br_para_data(new.data_admissao), current_date),
      'inicial'
    );
  else
    insert into public.colaborador_historico_cargos
      (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, inicio, origem)
    values (
      new.email,
      coalesce(new.cargo, ''),
      coalesce(new.cargo_visivel, ''),
      coalesce(new.departamento, ''),
      coalesce(new.nivel_acesso, ''),
      current_date,
      'alteracao'
    );
  end if;
  return null;
end;
$$;

revoke all on function public.registrar_historico_cargo() from public;

drop trigger if exists historico_cargo_insercao on public.colaboradores_importados;
create trigger historico_cargo_insercao
  after insert on public.colaboradores_importados
  for each row execute function public.registrar_historico_cargo();

drop trigger if exists historico_cargo_alteracao on public.colaboradores_importados;
create trigger historico_cargo_alteracao
  after update on public.colaboradores_importados
  for each row
  when (
    old.cargo is distinct from new.cargo
    or old.cargo_visivel is distinct from new.cargo_visivel
    or old.departamento is distinct from new.departamento
    or old.nivel_acesso is distinct from new.nivel_acesso
  )
  execute function public.registrar_historico_cargo();

-- Registro inicial para quem já existe e ainda não tem histórico: cargo atual, desde a admissão.
insert into public.colaborador_historico_cargos
  (colaborador_email, cargo, cargo_visivel, departamento, nivel_acesso, inicio, origem)
select
  c.email,
  coalesce(c.cargo, ''),
  coalesce(c.cargo_visivel, ''),
  coalesce(c.departamento, ''),
  coalesce(c.nivel_acesso, ''),
  coalesce(public.data_br_para_data(c.data_admissao), current_date),
  'inicial'
from public.colaboradores_importados c
where (coalesce(c.cargo, '') <> '' or coalesce(c.cargo_visivel, '') <> '')
  and not exists (
    select 1 from public.colaborador_historico_cargos h
    where lower(h.colaborador_email) = lower(c.email)
  );
