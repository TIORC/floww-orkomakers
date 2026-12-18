-- Card "Acessos diários" do painel: quantas vezes a pessoa entrou no sistema hoje, comparado com a média da empresa.
-- Usa o log de entradas que já existe (atividade_log, ação "Entrou no sistema"), sem tabela nova.
-- "Hoje" segue o horário de Brasília. A média considera só quem entrou ao menos uma vez hoje.

create or replace function public.acessos_diarios_comparativo()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inicio timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_meus integer;
  v_media numeric;
  v_percentual integer;
  v_comparativo text;
begin
  if v_email = '' then
    return json_build_object('erro', 'Sem sessão');
  end if;

  select count(*) into v_meus
  from public.atividade_log
  where acao = 'Entrou no sistema' and usuario_email = v_email and criado_em >= v_inicio;

  select avg(qtd) into v_media
  from (
    select count(*) as qtd
    from public.atividade_log
    where acao = 'Entrou no sistema' and usuario_email <> '' and criado_em >= v_inicio
    group by usuario_email
  ) por_pessoa;

  if v_media is null or v_media = 0 then
    v_percentual := 0;
    v_comparativo := 'Média da empresa indisponível';
  else
    v_percentual := round(((v_meus - v_media) / v_media) * 100);
    v_comparativo := case
      when v_percentual > 0 then v_percentual || '% acima da média da empresa'
      when v_percentual < 0 then abs(v_percentual) || '% abaixo da média da empresa'
      else 'Na média da empresa'
    end;
  end if;

  return json_build_object(
    'meus_acessos', v_meus,
    'media_empresa', round(coalesce(v_media, 0), 1),
    'percentual', v_percentual,
    'comparativo', v_comparativo
  );
end;
$$;

revoke all on function public.acessos_diarios_comparativo() from public;
grant execute on function public.acessos_diarios_comparativo() to authenticated;
