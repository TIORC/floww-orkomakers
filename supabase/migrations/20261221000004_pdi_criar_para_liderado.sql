-- O gestor cria PDI para um liderado direto. Confere na hora que a pessoa é da equipe do gestor logado.
create or replace function public.criar_pdi_para_liderado(
  p_colaborador_email text,
  p_titulo text,
  p_prazo date,
  p_objetivos jsonb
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

  insert into public.planos_desenvolvimento (colaborador_email, titulo, prazo)
  values (lower(p_colaborador_email), btrim(p_titulo), p_prazo)
  returning id into v_id;

  for o in select * from jsonb_array_elements(coalesce(p_objetivos, '[]'::jsonb)) loop
    insert into public.pdi_objetivos (plano_id, descricao, prazo)
    values (v_id, btrim(o ->> 'descricao'), nullif(o ->> 'prazo', '')::date);
  end loop;

  return v_id;
end;
$$;
revoke all on function public.criar_pdi_para_liderado(text, text, date, jsonb) from public, anon;
grant execute on function public.criar_pdi_para_liderado(text, text, date, jsonb) to authenticated;
