-- Código do DISC de cada pessoa, para o relatório de RH calcular o perfil secundário.
-- Usa a mesma regra de acesso do menu de RH (eh_rh_ou_administracao). Quem não tem acesso recebe erro.
-- Prioridade igual à de meu_resultado_disc: primeiro o teste do menu, depois o da inscrição (mesmo e-mail).

create or replace function public.codigos_disc_equipe()
returns table (email text, codigo text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.eh_rh_ou_administracao() then
    raise exception 'Sem permissão para ver os resultados da equipe.' using errcode = '42501';
  end if;

  return query
  select distinct on (x.email) x.email, x.codigo
  from (
    select lower(r.email) as email, r.codigo, r.concluido_em as quando, 1 as ordem
    from public.disc_resultados_colaboradores r
    union all
    select lower(c.email), c.disc_codigo, c.disc_concluido_em, 2
    from public.candidaturas c
    where c.email is not null
      and c.disc_codigo is not null
      and c.disc_concluido_em is not null
  ) x
  order by x.email, x.ordem, x.quando desc;
end;
$$;

revoke all on function public.codigos_disc_equipe() from public, anon;
grant execute on function public.codigos_disc_equipe() to authenticated;
