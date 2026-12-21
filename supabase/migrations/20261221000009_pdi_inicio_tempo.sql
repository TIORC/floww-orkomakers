-- Data de início e tempo estimado de conclusão do plano (o prazo final é calculado a partir deles).
alter table public.planos_desenvolvimento
  add column if not exists data_inicio date,
  add column if not exists tempo_quantidade integer,
  add column if not exists tempo_unidade text;
alter table public.planos_desenvolvimento drop constraint if exists planos_desenvolvimento_tempo_unidade_check;
alter table public.planos_desenvolvimento add constraint planos_desenvolvimento_tempo_unidade_check
  check (tempo_unidade is null or tempo_unidade in ('Dias', 'Semanas', 'Meses'));

drop function if exists public.criar_pdi_para_liderado(text, text, text, date, jsonb, text);
create function public.criar_pdi_para_liderado(
  p_colaborador_email text,
  p_tipo text,
  p_titulo text,
  p_prazo date,
  p_objetivos jsonb,
  p_categoria text default 'Individuais',
  p_data_inicio date default null,
  p_tempo_quantidade integer default null,
  p_tempo_unidade text default null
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

  insert into public.planos_desenvolvimento
    (colaborador_email, tipo, titulo, prazo, categoria, data_inicio, tempo_quantidade, tempo_unidade)
  values
    (lower(p_colaborador_email), p_tipo, btrim(p_titulo), p_prazo, p_categoria, p_data_inicio, p_tempo_quantidade, p_tempo_unidade)
  returning id into v_id;

  for o in select * from jsonb_array_elements(coalesce(p_objetivos, '[]'::jsonb)) loop
    insert into public.pdi_objetivos (plano_id, descricao, prazo, bloco)
    values (v_id, btrim(o ->> 'descricao'), nullif(o ->> 'prazo', '')::date, nullif(btrim(coalesce(o ->> 'bloco', '')), ''));
  end loop;

  return v_id;
end;
$$;
revoke all on function public.criar_pdi_para_liderado(text, text, text, date, jsonb, text, date, integer, text) from public, anon;
grant execute on function public.criar_pdi_para_liderado(text, text, text, date, jsonb, text, date, integer, text) to authenticated;
