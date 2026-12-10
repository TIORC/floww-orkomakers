-- Perfil mais forte e perfil secundário do teste DISC feito pelo próprio colaborador.
-- A gravação também atualiza perfil_disc do colaborador (o mesmo campo usado na Pesquisa DISC).

alter table public.disc_resultados_colaboradores
  add column if not exists perfil_principal text,
  add column if not exists perfil_secundario text;

alter table public.disc_resultados_colaboradores drop constraint if exists disc_resultados_perfil_principal_valido;
alter table public.disc_resultados_colaboradores
  add constraint disc_resultados_perfil_principal_valido
  check (perfil_principal is null or perfil_principal in ('Comunicador', 'Executor', 'Analista', 'Planejador'));

alter table public.disc_resultados_colaboradores drop constraint if exists disc_resultados_perfil_secundario_valido;
alter table public.disc_resultados_colaboradores
  add constraint disc_resultados_perfil_secundario_valido
  check (perfil_secundario is null or perfil_secundario in ('Comunicador', 'Executor', 'Analista', 'Planejador'));

drop function if exists public.registrar_meu_resultado_disc(text);

create or replace function public.registrar_meu_resultado_disc(
  p_codigo text,
  p_perfil_principal text,
  p_perfil_secundario text
)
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

  insert into public.disc_resultados_colaboradores (email, codigo, perfil_principal, perfil_secundario)
  values (v_email, p_codigo, p_perfil_principal, p_perfil_secundario)
  on conflict (email) do nothing;

  if not found then
    return false;
  end if;

  update public.colaboradores_importados
  set perfil_disc = p_perfil_principal
  where lower(email) = v_email;

  return true;
end;
$$;

revoke all on function public.registrar_meu_resultado_disc(text, text, text) from public;
grant execute on function public.registrar_meu_resultado_disc(text, text, text) to authenticated;
