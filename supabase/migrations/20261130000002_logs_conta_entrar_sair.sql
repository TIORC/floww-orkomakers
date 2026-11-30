-- Logs do Sistema: entrar e sair do sistema. O registro de autenticação do Supabase deste projeto está vazio, então
-- o próprio app avisa o banco quando alguém entra ou sai. A função só aceita essas duas frases e sempre usa o
-- e-mail da sessão, então ninguém registra ação em nome de outra pessoa.

create or replace function public.registrar_atividade_conta(p_acao text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if email = '' then return; end if;
  if p_acao not in ('Entrou no sistema', 'Saiu do sistema') then
    raise exception 'Ação de conta não reconhecida.' using errcode = '22023';
  end if;
  insert into public.atividade_log (usuario_email, acao, tabela, quantidade)
  values (email, p_acao, '', 0);
end;
$$;

revoke all on function public.registrar_atividade_conta(text) from public;
grant execute on function public.registrar_atividade_conta(text) to authenticated;

-- Mesma listagem de antes, com a origem "Conta" para entrar/sair (tabela vazia) e "Banco de dados" para o resto.
create or replace function public.listar_logs_sistema(p_limite integer default 200)
returns table (
  data_evento timestamptz,
  quem text,
  descricao text,
  origem text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.pode_ver_logs_sistema() then
    raise exception 'Só o Desenvolvedor do Sistema pode ver os logs.' using errcode = '42501';
  end if;

  return query
  with eventos as (
    select
      a.criado_em as quando,
      a.usuario_email as email,
      a.acao as frase,
      case when a.tabela = '' then 'Conta' else 'Banco de dados' end::text as fonte
    from public.atividade_log a
    union all
    select
      l.created_at,
      coalesce(l.payload ->> 'actor_username', ''),
      case l.payload ->> 'action'
        when 'login' then 'Entrou no sistema'
        when 'logout' then 'Saiu do sistema'
        when 'user_signedup' then 'Criou a conta'
        when 'user_updated_password' then 'Alterou a senha'
        when 'user_modified' then 'Alterou os dados da conta'
        when 'user_recovery_requested' then 'Pediu recuperação de senha'
        when 'user_confirmation_requested' then 'Pediu confirmação de e-mail'
        else null
      end,
      'Conta'::text
    from auth.audit_log_entries l
  )
  select
    e.quando,
    coalesce(
      (select coalesce(c.nome_completo, c.nome) from public.colaboradores_importados c
        where lower(c.email) = lower(e.email) limit 1),
      case when e.email = '' then 'Sistema (automático)' else e.email end
    ),
    e.frase,
    e.fonte
  from eventos e
  where e.frase is not null
  order by e.quando desc
  limit greatest(p_limite, 1);
end;
$$;
