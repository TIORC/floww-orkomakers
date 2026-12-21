-- Marca um curso como concluído (todas as aulas e quiz aprovado) para quem foi admitido antes de uma data,
-- permitindo emitir o certificado. Repetir é seguro: só insere o que falta.
create or replace function public.academy_liberar_curso_para_admitidos(p_curso_id uuid, p_antes date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
begin
  create temp table _elegiveis on commit drop as
    select distinct lower(email) as email
    from public.colaboradores_importados
    where coalesce(email, '') <> ''
      and public.data_br_para_data(data_admissao) is not null
      and public.data_br_para_data(data_admissao) < p_antes;

  select count(*) into v_total from _elegiveis;

  insert into public.academy_progresso (aula_id, colaborador_email)
  select a.id, e.email
  from public.academy_aulas a cross join _elegiveis e
  where a.curso_id = p_curso_id
  on conflict do nothing;

  if exists (select 1 from public.academy_perguntas where curso_id = p_curso_id) then
    insert into public.academy_tentativas (curso_id, colaborador_email, acertos, total, aprovado)
    select p_curso_id, e.email,
           (select count(*) from public.academy_perguntas where curso_id = p_curso_id),
           (select count(*) from public.academy_perguntas where curso_id = p_curso_id),
           true
    from _elegiveis e
    where not exists (
      select 1 from public.academy_tentativas t
      where t.curso_id = p_curso_id and lower(t.colaborador_email) = e.email and t.aprovado
    );
  end if;
  return v_total;
end;
$$;
revoke all on function public.academy_liberar_curso_para_admitidos(uuid, date) from public, anon, authenticated;

-- Política da Qualidade Orcoma: quem entrou antes de 01/12/2026 já consta como concluído.
do $$
declare v_curso record;
begin
  for v_curso in select id from public.academy_cursos where titulo ~* 'pol[ií]tica da qualidade' loop
    perform public.academy_liberar_curso_para_admitidos(v_curso.id, date '2026-12-01');
  end loop;
end $$;
