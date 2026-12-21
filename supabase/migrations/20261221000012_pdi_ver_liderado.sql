-- O gestor lê os PDIs (com blocos e tarefas) de um liderado direto. Quem não é da equipe recebe erro.
create or replace function public.pdi_planos_liderado(p_colaborador_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_gestor text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_resultado jsonb;
begin
  if v_gestor = '' then raise exception 'Sem sessão.' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.colaboradores_importados c
    where lower(c.email) = lower(p_colaborador_email) and lower(c.gestor_direto_email) = v_gestor
  ) then
    raise exception 'Este colaborador não está na sua equipe.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(x.plano order by x.criado_em desc), '[]'::jsonb) into v_resultado
  from (
    select p.criado_em, jsonb_build_object(
      'id', p.id,
      'titulo', p.titulo,
      'tipo', p.tipo,
      'categoria', p.categoria,
      'prazo', p.prazo,
      'data_inicio', p.data_inicio,
      'tempo_quantidade', p.tempo_quantidade,
      'tempo_unidade', p.tempo_unidade,
      'finalizado', p.finalizado_em is not null,
      'objetivos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', o.id,
          'descricao', o.descricao,
          'bloco', o.bloco,
          'bloco_descricao', o.bloco_descricao,
          'tipo_tarefa', o.tipo_tarefa,
          'detalhe', o.detalhe,
          'concluido', o.concluido
        ) order by o.criado_em)
        from public.pdi_objetivos o where o.plano_id = p.id
      ), '[]'::jsonb)
    ) as plano
    from public.planos_desenvolvimento p
    where lower(p.colaborador_email) = lower(p_colaborador_email)
  ) x;

  return v_resultado;
end;
$$;
revoke all on function public.pdi_planos_liderado(text) from public, anon;
grant execute on function public.pdi_planos_liderado(text) to authenticated;
