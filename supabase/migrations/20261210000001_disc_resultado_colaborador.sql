-- Teste DISC feito pelo próprio colaborador (menu "Teste DISC").
-- Uma pessoa faz o teste uma única vez. A identificação é sempre o e-mail da sessão (auth.jwt()),
-- nunca um parâmetro enviado pelo navegador. A tabela não tem acesso direto: só as funções abaixo leem e gravam.

create table if not exists public.disc_resultados_colaboradores (
  email text primary key,
  codigo text not null,
  concluido_em timestamptz not null default now(),
  constraint disc_resultados_colaboradores_codigo_tamanho check (char_length(codigo) between 10 and 20000),
  constraint disc_resultados_colaboradores_email_minusculo check (email = lower(email))
);

alter table public.disc_resultados_colaboradores enable row level security;
revoke all on public.disc_resultados_colaboradores from public, anon, authenticated;

-- Resultado do DISC de quem está logado: primeiro o do próprio menu, depois o da inscrição (mesmo e-mail).
create or replace function public.meu_resultado_disc()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_codigo text;
begin
  if v_email = '' then
    return null;
  end if;

  select r.codigo
    into v_codigo
  from public.disc_resultados_colaboradores r
  where r.email = v_email;

  if v_codigo is null then
    select c.disc_codigo
      into v_codigo
    from public.candidaturas c
    where lower(c.email) = v_email
      and c.disc_concluido_em is not null
      and c.disc_codigo is not null
    order by c.disc_concluido_em desc
    limit 1;
  end if;

  return v_codigo;
end;
$$;

-- Grava o resultado do teste feito no menu. Se a pessoa já tem resultado (aqui ou na inscrição), não grava nada e devolve false.
create or replace function public.registrar_meu_resultado_disc(p_codigo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if v_email = '' then
    raise exception 'Sessão sem e-mail.' using errcode = '42501';
  end if;

  if public.meu_resultado_disc() is not null then
    return false;
  end if;

  insert into public.disc_resultados_colaboradores (email, codigo)
  values (v_email, p_codigo)
  on conflict (email) do nothing;

  return found;
end;
$$;

revoke all on function public.meu_resultado_disc() from public;
grant execute on function public.meu_resultado_disc() to authenticated;

revoke all on function public.registrar_meu_resultado_disc(text) from public;
grant execute on function public.registrar_meu_resultado_disc(text) to authenticated;
