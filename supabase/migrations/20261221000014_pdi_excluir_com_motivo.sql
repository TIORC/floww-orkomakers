-- Gestor exclui o PDI de um liderado direto e informa o motivo. O registro fica em pdi_exclusoes para o colaborador ver.
-- O PDI em si some (com blocos e tarefas, pelo cascade de pdi_objetivos); só o título, a categoria e o motivo são guardados.

create table if not exists public.pdi_exclusoes (
  id uuid primary key default gen_random_uuid(),
  colaborador_email text not null,
  gestor_email text not null,
  plano_titulo text not null default '',
  plano_tipo text,
  plano_categoria text,
  motivo text not null check (char_length(btrim(motivo)) between 3 and 1000),
  excluido_em timestamptz not null default now()
);

create index if not exists pdi_exclusoes_colaborador_idx on public.pdi_exclusoes (lower(colaborador_email), excluido_em desc);

alter table public.pdi_exclusoes enable row level security;

-- Lê: o próprio colaborador e o gestor direto dele. Escrita só pela função abaixo.
drop policy if exists "pdi exclusoes: colaborador e gestor leem" on public.pdi_exclusoes;
create policy "pdi exclusoes: colaborador e gestor leem"
  on public.pdi_exclusoes
  for select
  to authenticated
  using (
    lower(colaborador_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or exists (
      select 1
      from public.colaboradores_importados c
      where lower(c.email) = lower(pdi_exclusoes.colaborador_email)
        and lower(c.gestor_direto_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

grant select on public.pdi_exclusoes to authenticated;

create or replace function public.excluir_pdi_liderado(p_plano_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gestor text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_plano public.planos_desenvolvimento%rowtype;
  v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if v_gestor = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if char_length(v_motivo) < 3 then
    raise exception 'Informe o motivo da exclusão para o colaborador.' using errcode = '22023';
  end if;
  if char_length(v_motivo) > 1000 then
    raise exception 'O motivo pode ter no máximo 1000 caracteres.' using errcode = '22023';
  end if;

  select * into v_plano from public.planos_desenvolvimento where id = p_plano_id;
  if not found then raise exception 'PDI não encontrado.' using errcode = 'P0002'; end if;

  if not exists (
    select 1 from public.colaboradores_importados c
    where lower(c.email) = lower(v_plano.colaborador_email) and lower(c.gestor_direto_email) = v_gestor
  ) then
    raise exception 'Este colaborador não está na sua equipe.' using errcode = '42501';
  end if;

  insert into public.pdi_exclusoes (colaborador_email, gestor_email, plano_titulo, plano_tipo, plano_categoria, motivo)
  values (v_plano.colaborador_email, v_gestor, coalesce(v_plano.titulo, ''), v_plano.tipo, v_plano.categoria, v_motivo);

  delete from public.planos_desenvolvimento where id = p_plano_id;
end;
$$;

revoke all on function public.excluir_pdi_liderado(uuid, text) from public, anon;
grant execute on function public.excluir_pdi_liderado(uuid, text) to authenticated;
