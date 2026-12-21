-- Situação dos PDIs da equipe do gestor logado (liderados diretos). O gestor não lê os planos alheios;
-- recebe só a contagem por situação de cada liderado.
-- Concluído: plano finalizado. Pendência: prazo vencido sem finalizar. Em desenvolvimento: os demais ativos.
drop function if exists public.pdi_situacao_equipe();
create function public.pdi_situacao_equipe()
returns table (colaborador_email text, situacao text, quantidade integer)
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
    select lower(p.colaborador_email) as email,
      case
        when p.finalizado_em is not null then 'concluido'
        when p.prazo is not null and p.prazo < current_date then 'pendencia'
        else 'em_desenvolvimento'
      end as situacao
    from public.planos_desenvolvimento p
    join equipe e on e.email = lower(p.colaborador_email)
  )
  select email, situacao, count(*)::integer
  from planos
  group by email, situacao;
$$;
revoke all on function public.pdi_situacao_equipe() from public, anon;
grant execute on function public.pdi_situacao_equipe() to authenticated;
