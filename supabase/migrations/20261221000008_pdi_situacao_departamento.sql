-- A contagem da equipe passa a trazer também o departamento de cada colaborador (para o gráfico por departamento).
drop function if exists public.pdi_situacao_equipe();
create function public.pdi_situacao_equipe()
returns table (colaborador_email text, departamento text, categoria text, situacao text, quantidade integer)
language sql
stable
security definer
set search_path = public
as $$
  with equipe as (
    select distinct on (lower(c.email)) lower(c.email) as email, coalesce(c.departamento, '') as departamento
    from public.colaboradores_importados c
    where lower(c.gestor_direto_email) = lower(auth.jwt() ->> 'email')
      and coalesce(c.email, '') <> ''
    order by lower(c.email)
  ),
  planos as (
    select e.email, e.departamento, p.categoria,
      case
        when p.finalizado_em is not null then 'concluido'
        when p.prazo is not null and p.prazo < current_date then 'pendencia'
        else 'em_desenvolvimento'
      end as situacao
    from public.planos_desenvolvimento p
    join equipe e on e.email = lower(p.colaborador_email)
  )
  select email, departamento, categoria, situacao, count(*)::integer
  from planos
  group by email, departamento, categoria, situacao;
$$;
revoke all on function public.pdi_situacao_equipe() from public, anon;
grant execute on function public.pdi_situacao_equipe() to authenticated;
