-- O candidato só entra no processo seletivo depois de concluir o teste DISC.
-- A inscrição continua sendo gravada no envio do formulário; o resultado do DISC é salvo na mesma linha
-- quando o teste termina, e a gestão só enxerga candidatos com disc_concluido_em preenchido (ver a tela de processos).

alter table public.candidaturas add column if not exists disc_codigo text;
alter table public.candidaturas add column if not exists disc_concluido_em timestamptz;

alter table public.candidaturas drop constraint if exists candidaturas_disc_codigo_tamanho;
alter table public.candidaturas
  add constraint candidaturas_disc_codigo_tamanho check (disc_codigo is null or char_length(disc_codigo) <= 20000);

-- Chamada pelo próprio candidato (sem login). Grava o código só uma vez e só para uma inscrição existente.
create or replace function public.registrar_resultado_disc(p_id uuid, p_codigo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_codigo is null or char_length(p_codigo) < 10 or char_length(p_codigo) > 20000 then
    raise exception 'Não foi possível registrar a sua avaliação. Tente novamente.';
  end if;

  update public.candidaturas
  set disc_codigo = p_codigo,
      disc_concluido_em = now()
  where id = p_id
    and disc_concluido_em is null;

  return exists (
    select 1 from public.candidaturas c
    where c.id = p_id and c.disc_concluido_em is not null
  );
end;
$$;

revoke all on function public.registrar_resultado_disc(uuid, text) from public;
grant execute on function public.registrar_resultado_disc(uuid, text) to anon, authenticated;
