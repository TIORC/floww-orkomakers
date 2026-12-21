-- Categoria do PDI (Individuais, Trilhas, Onboardings). Planos antigos entram como Individuais.
alter table public.planos_desenvolvimento
  add column if not exists categoria text not null default 'Individuais';
alter table public.planos_desenvolvimento drop constraint if exists planos_desenvolvimento_categoria_check;
alter table public.planos_desenvolvimento add constraint planos_desenvolvimento_categoria_check
  check (categoria in ('Individuais', 'Trilhas', 'Onboardings'));

-- Contagem da equipe agora separa também por categoria.
drop function if exists public.pdi_situacao_equipe();
create function public.pdi_situacao_equipe()
returns table (colaborador_email text, categoria text, situacao text, quantidade integer)
language sql
stable
security definer
set search_path = public
as $$
  with equipe as (
    select distinct lower(c.email) as email
    from public.colaboradores_importados c
    where lower(c.gestor_direto_email) = lower(auth.jwt() ->> 'email')
      and coalesce(c.email, '') <> ''
  ),
  planos as (
    select lower(p.colaborador_email) as email, p.categoria,
      case
        when p.finalizado_em is not null then 'concluido'
        when p.prazo is not null and p.prazo < current_date then 'pendencia'
        else 'em_desenvolvimento'
      end as situacao
    from public.planos_desenvolvimento p
    join equipe e on e.email = lower(p.colaborador_email)
  )
  select email, categoria, situacao, count(*)::integer
  from planos
  group by email, categoria, situacao;
$$;
revoke all on function public.pdi_situacao_equipe() from public, anon;
grant execute on function public.pdi_situacao_equipe() to authenticated;

-- Criação pelo gestor recebe a categoria.
drop function if exists public.criar_pdi_para_liderado(text, text, text, date, jsonb);
create function public.criar_pdi_para_liderado(
  p_colaborador_email text,
  p_tipo text,
  p_titulo text,
  p_prazo date,
  p_objetivos jsonb,
  p_categoria text default 'Individuais'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gestor text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_id uuid;
  o jsonb;
begin
  if v_gestor = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.colaboradores_importados c
    where lower(c.email) = lower(p_colaborador_email) and lower(c.gestor_direto_email) = v_gestor
  ) then
    raise exception 'Este colaborador não está na sua equipe.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_titulo, ''))) = 0 then
    raise exception 'Informe o título do plano.' using errcode = '22023';
  end if;

  insert into public.planos_desenvolvimento (colaborador_email, tipo, titulo, prazo, categoria)
  values (lower(p_colaborador_email), p_tipo, btrim(p_titulo), p_prazo, p_categoria)
  returning id into v_id;

  for o in select * from jsonb_array_elements(coalesce(p_objetivos, '[]'::jsonb)) loop
    insert into public.pdi_objetivos (plano_id, descricao, prazo, bloco)
    values (v_id, btrim(o ->> 'descricao'), nullif(o ->> 'prazo', '')::date, nullif(btrim(coalesce(o ->> 'bloco', '')), ''));
  end loop;

  return v_id;
end;
$$;
revoke all on function public.criar_pdi_para_liderado(text, text, text, date, jsonb, text) from public, anon;
grant execute on function public.criar_pdi_para_liderado(text, text, text, date, jsonb, text) to authenticated;
