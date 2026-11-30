-- Logs do Sistema (Departamento Desenvolvimento): registra o que foi adicionado, alterado e deletado nas tabelas do
-- sistema, e junta os logins e outras ações de conta que o Supabase Auth já guarda. Só o Desenvolvedor do Sistema
-- (conta TI Maracas) vê a lista. Leituras (abrir uma tela, ver um dado) não entram: o banco não enxerga leitura.

create table if not exists public.atividade_log (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  -- E-mail de quem fez a ação. Vazio quando foi o sistema (job automático, sem sessão do usuário).
  usuario_email text not null default '',
  -- Frase pronta para a tela: "Importou 75 planilhas de banco de horas".
  acao text not null,
  tabela text not null default '',
  quantidade integer not null default 0
);

create index if not exists atividade_log_criado_em_idx on public.atividade_log (criado_em desc);

-- Sem políticas: ninguém lê nem escreve direto. Só as funções abaixo (que rodam como dono) mexem nela.
alter table public.atividade_log enable row level security;

-- Singular e plural de cada tabela, para a frase ("1 planilha", "75 planilhas").
create or replace function public.nomes_da_tabela_para_log(p_tabela text)
returns text[]
language sql
immutable
as $$
  select case p_tabela
    when 'banco_horas_espelhos' then array['planilha de banco de horas', 'planilhas de banco de horas']
    when 'banco_horas_dias' then array['dia de banco de horas', 'dias de banco de horas']
    when 'colaboradores_importados' then array['colaborador', 'colaboradores']
    when 'avisos' then array['aviso', 'avisos']
    when 'comunicados' then array['comunicado', 'comunicados']
    when 'feedbacks' then array['feedback', 'feedbacks']
    when 'feriados_cadastrados' then array['feriado', 'feriados']
    when 'ferias_programadas' then array['programação de férias', 'programações de férias']
    when 'notificacoes' then array['notificação', 'notificações']
    when 'ponto_batidas' then array['batida de ponto', 'batidas de ponto']
    when 'ponto_solicitacoes' then array['solicitação de ponto', 'solicitações de ponto']
    when 'setores' then array['setor', 'setores']
    when 'user_roles' then array['papel de acesso', 'papéis de acesso']
    when 'vagas' then array['vaga', 'vagas']
    when 'cargos' then array['cargo', 'cargos']
    when 'email_envios' then array['e-mail enviado', 'e-mails enviados']
    when 'reconhecimentos' then array['reconhecimento', 'reconhecimentos']
    when 'respostas_pesquisa' then array['resposta de pesquisa', 'respostas de pesquisa']
    when 'agenda_eventos' then array['evento da agenda', 'eventos da agenda']
    else array[replace(p_tabela, '_', ' '), replace(p_tabela, '_', ' ')]
  end;
$$;

-- Gatilhos por comando (não por linha): um comando que mexe em 75 linhas vira UMA entrada "... 75 ...".
create or replace function public.registrar_atividade_insercao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  qtd integer;
  nomes text[] := public.nomes_da_tabela_para_log(TG_TABLE_NAME);
  verbo text := case when TG_TABLE_NAME = 'banco_horas_espelhos' then 'Importou' else 'Adicionou' end;
begin
  select count(*) into qtd from novos;
  if qtd = 0 then return null; end if;
  insert into public.atividade_log (usuario_email, acao, tabela, quantidade)
  values (
    lower(coalesce(auth.jwt() ->> 'email', '')),
    verbo || ' ' || qtd || ' ' || case when qtd = 1 then nomes[1] else nomes[2] end,
    TG_TABLE_NAME,
    qtd
  );
  return null;
end;
$$;

create or replace function public.registrar_atividade_atualizacao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  qtd integer;
  nomes text[] := public.nomes_da_tabela_para_log(TG_TABLE_NAME);
begin
  select count(*) into qtd from novos;
  if qtd = 0 then return null; end if;
  insert into public.atividade_log (usuario_email, acao, tabela, quantidade)
  values (
    lower(coalesce(auth.jwt() ->> 'email', '')),
    'Alterou ' || qtd || ' ' || case when qtd = 1 then nomes[1] else nomes[2] end,
    TG_TABLE_NAME,
    qtd
  );
  return null;
end;
$$;

create or replace function public.registrar_atividade_exclusao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  qtd integer;
  nomes text[] := public.nomes_da_tabela_para_log(TG_TABLE_NAME);
begin
  select count(*) into qtd from antigos;
  if qtd = 0 then return null; end if;
  insert into public.atividade_log (usuario_email, acao, tabela, quantidade)
  values (
    lower(coalesce(auth.jwt() ->> 'email', '')),
    'Deletou ' || qtd || ' ' || case when qtd = 1 then nomes[1] else nomes[2] end,
    TG_TABLE_NAME,
    qtd
  );
  return null;
end;
$$;

revoke all on function public.registrar_atividade_insercao() from public;
revoke all on function public.registrar_atividade_atualizacao() from public;
revoke all on function public.registrar_atividade_exclusao() from public;

-- Liga os gatilhos em todas as tabelas de public (menos a própria atividade_log). Tabelas criadas depois precisam
-- de nova chamada: select public.ativar_registro_de_atividades();
create or replace function public.ativar_registro_de_atividades()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  t text;
  ligadas integer := 0;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'atividade_log'
  loop
    execute format('drop trigger if exists atividade_insercao on public.%I', t);
    execute format('drop trigger if exists atividade_atualizacao on public.%I', t);
    execute format('drop trigger if exists atividade_exclusao on public.%I', t);
    execute format(
      'create trigger atividade_insercao after insert on public.%I '
      'referencing new table as novos for each statement execute function public.registrar_atividade_insercao()', t);
    execute format(
      'create trigger atividade_atualizacao after update on public.%I '
      'referencing old table as antigos new table as novos for each statement execute function public.registrar_atividade_atualizacao()', t);
    execute format(
      'create trigger atividade_exclusao after delete on public.%I '
      'referencing old table as antigos for each statement execute function public.registrar_atividade_exclusao()', t);
    ligadas := ligadas + 1;
  end loop;
  return ligadas;
end;
$$;

revoke all on function public.ativar_registro_de_atividades() from public;

select public.ativar_registro_de_atividades();

-- Quem pode ver os logs: só a conta TI Maracas (Desenvolvedor do Sistema). Mesma regra em src/hooks/use-usuario-logado.ts.
create or replace function public.pode_ver_logs_sistema()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'timaracas@orcoma.com.br';
$$;

-- Lista as ações mais recentes: as do banco de dados e os logins/ações de conta. Os tokens de renovação de sessão
-- (que acontecem o tempo todo) ficam de fora, senão a lista vira só isso.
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
    select a.criado_em as quando, a.usuario_email as email, a.acao as frase, 'Banco de dados'::text as fonte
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

revoke all on function public.pode_ver_logs_sistema() from public;
grant execute on function public.pode_ver_logs_sistema() to authenticated;
revoke all on function public.listar_logs_sistema(integer) from public;
grant execute on function public.listar_logs_sistema(integer) to authenticated;
