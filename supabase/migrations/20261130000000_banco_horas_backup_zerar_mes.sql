-- Banco de Horas: "Zerar mês" e o backup são só para a TI Maracas, a Yasmin e a Cléo. A regra fica no banco, pelo
-- e-mail da conta da sessão, e precisa bater com EMAILS_PODE_ZERAR_BANCO em src/hooks/use-usuario-logado.ts.

create or replace function public.pode_zerar_banco_de_horas()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'timaracas@orcoma.com.br',
    'yasmin.pires@orcoma.com.br',
    'cleo@orcoma.com.br'
  );
$$;

-- Zera o mês de referência: os colaboradores continuam no mês (assim ele segue na lista), mas todas as horas, o saldo
-- anterior (fixado em zero, para o mês seguinte também começar em zero), a pagar/descontar, a compensar e as observações
-- voltam a zero, e os dias do PDF são apagados. Devolve quantos espelhos foram zerados.
-- Roda como dono da função para passar por cima da RLS, por isso confere a permissão antes de qualquer coisa.
create or replace function public.zerar_mes_banco_de_horas(p_mes date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  zerados integer;
  inicio_mes date := date_trunc('month', p_mes)::date;
begin
  if not public.pode_zerar_banco_de_horas() then
    raise exception 'Só a TI Maracas, a Yasmin e a Cléo podem zerar o mês do banco de horas.' using errcode = '42501';
  end if;

  delete from public.banco_horas_dias
  where espelho_id in (
    select id from public.banco_horas_espelhos where mes_referencia = inicio_mes
  );

  update public.banco_horas_espelhos
  set horas_extras_min = 0,
      horas_faltas_min = 0,
      horas_trabalhadas_min = 0,
      saldo_anterior_min = 0,
      horas_pagar_desc_min = 0,
      horas_compensar_min = 0,
      observacao = ''
  where mes_referencia = inicio_mes;
  get diagnostics zerados = row_count;
  return zerados;
end;
$$;

revoke all on function public.pode_zerar_banco_de_horas() from public;
grant execute on function public.pode_zerar_banco_de_horas() to authenticated;

revoke all on function public.zerar_mes_banco_de_horas(date) from public;
grant execute on function public.zerar_mes_banco_de_horas(date) to authenticated;
