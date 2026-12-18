-- Orcoins (gamificação): extrato de moedas + chave liga/desliga.
-- NASCE DESLIGADO: enquanto orcoins_config.ativo for false, nenhuma moeda é concedida e todos os saldos ficam em 0.
-- Para ligar:  update public.orcoins_config set ativo = true;

create table if not exists public.orcoins_config (
  id boolean primary key default true check (id),
  ativo boolean not null default false
);
insert into public.orcoins_config (id, ativo) values (true, false) on conflict (id) do nothing;

create table if not exists public.orcoins_lancamentos (
  id uuid primary key default gen_random_uuid(),
  colaborador_email text not null,
  acao text not null,
  pontos integer not null,
  -- Garante que a mesma ação não pague duas vezes (ex.: 'acesso_diario:email:2026-12-18', 'feedback:<id>').
  chave text not null unique,
  criado_em timestamptz not null default now()
);
create index if not exists orcoins_lancamentos_email_idx on public.orcoins_lancamentos (lower(colaborador_email));

alter table public.orcoins_config enable row level security;
alter table public.orcoins_lancamentos enable row level security;

-- Cada pessoa lê só o próprio extrato. Ninguém escreve direto: só as funções abaixo.
drop policy if exists "orcoins: ver o proprio extrato" on public.orcoins_lancamentos;
create policy "orcoins: ver o proprio extrato" on public.orcoins_lancamentos for select to authenticated
  using (lower(colaborador_email) = lower(auth.jwt() ->> 'email'));
grant select on public.orcoins_lancamentos to authenticated;

-- Concede moedas (uma vez por chave). Não faz nada com o sistema desligado. Só o servidor chama.
create or replace function public.orcoins_conceder(p_email text, p_acao text, p_pontos integer, p_chave text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_linhas integer;
begin
  if not coalesce((select ativo from public.orcoins_config where id), false) then
    return false;
  end if;
  if coalesce(p_email, '') = '' or p_pontos <= 0 then
    return false;
  end if;
  insert into public.orcoins_lancamentos (colaborador_email, acao, pontos, chave)
  values (lower(p_email), p_acao, p_pontos, p_chave)
  on conflict (chave) do nothing;
  get diagnostics v_linhas = row_count;
  return v_linhas > 0;
end;
$$;
revoke all on function public.orcoins_conceder(text, text, integer, text) from public, authenticated;
grant execute on function public.orcoins_conceder(text, text, integer, text) to service_role;

-- Acesso diário: 100 Orcoins na primeira entrada do dia (horário de Brasília). Chamada pela própria pessoa ao entrar.
create or replace function public.orcoins_registrar_acesso_diario()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_dia text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
begin
  if v_email = '' then return false; end if;
  return public.orcoins_conceder(v_email, 'Acesso diário à plataforma', 100, 'acesso_diario:' || v_email || ':' || v_dia);
end;
$$;
revoke all on function public.orcoins_registrar_acesso_diario() from public;
grant execute on function public.orcoins_registrar_acesso_diario() to authenticated;

-- Saldo da pessoa logada.
create or replace function public.orcoins_meu_saldo()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(pontos), 0)::bigint
  from public.orcoins_lancamentos
  where lower(colaborador_email) = lower(auth.jwt() ->> 'email');
$$;
revoke all on function public.orcoins_meu_saldo() from public;
grant execute on function public.orcoins_meu_saldo() to authenticated;
