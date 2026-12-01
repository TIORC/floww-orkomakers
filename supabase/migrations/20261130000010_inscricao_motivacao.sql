-- Pergunta da inscrição: "Por que você está se candidatando a esta vaga?" (obrigatória, até 10.000 caracteres).

alter table public.candidaturas add column if not exists motivacao text;
alter table public.candidaturas drop constraint if exists candidaturas_motivacao_tamanho;
alter table public.candidaturas
  add constraint candidaturas_motivacao_tamanho check (motivacao is null or char_length(motivacao) <= 10000);

-- Troca a assinatura do registro para receber a resposta. Os parâmetros novos ficam no fim, com valor padrão.
drop function if exists public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text);

create or replace function public.registrar_inscricao(
  p_id uuid,
  p_vaga uuid,
  p_nome text,
  p_data_nascimento date,
  p_foto_caminho text,
  p_curriculo_caminho text,
  p_consentimento boolean,
  p_consentimento_versao text default 'lgpd-2026-11',
  p_motivacao text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  if p_consentimento is distinct from true then
    raise exception 'É preciso aceitar o tratamento dos dados.';
  end if;
  if p_consentimento_versao is distinct from 'lgpd-2026-11' then
    raise exception 'O texto de consentimento mudou. Recarregue a página e confirme novamente.';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) < 2 or char_length(p_nome) > 120 then
    raise exception 'Informe seu nome completo.';
  end if;
  if p_data_nascimento is null or p_data_nascimento < date '1900-01-01' or p_data_nascimento > current_date then
    raise exception 'Data de nascimento inválida.';
  end if;
  if not public.vaga_aceita_inscricao(p_vaga) then
    raise exception 'Esta vaga não está recebendo inscrições.';
  end if;
  if p_foto_caminho is null
     or split_part(p_foto_caminho, '/', 1) <> p_vaga::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'fotos-candidatos' and o.name = p_foto_caminho) then
    raise exception 'Envie a sua foto para se inscrever.';
  end if;
  if p_curriculo_caminho is not null
     and (split_part(p_curriculo_caminho, '/', 1) <> p_vaga::text
          or not exists (select 1 from storage.objects o where o.bucket_id = 'curriculos-candidatos' and o.name = p_curriculo_caminho)) then
    raise exception 'O currículo enviado não foi encontrado.';
  end if;
  if char_length(btrim(coalesce(p_motivacao, ''))) < 1 then
    raise exception 'Conte por que você está se candidatando a esta vaga.';
  end if;
  if char_length(p_motivacao) > 10000 then
    raise exception 'A resposta aceita no máximo 10.000 caracteres.';
  end if;

  if not public.consumir_limite_inscricao('registros:' || p_vaga::text, 150, interval '1 day') then
    raise exception 'Esta vaga recebeu muitas inscrições hoje. Tente novamente amanhã.';
  end if;
  if not public.consumir_limite_inscricao('registros:total', 1000, interval '1 day') then
    raise exception 'Muitas inscrições no momento. Tente novamente mais tarde.';
  end if;

  insert into public.candidaturas (id, vaga_id, nome, data_nascimento, foto_caminho, curriculo_caminho, consentimento_lgpd, consentimento_versao, motivacao)
  values (p_id, p_vaga, btrim(p_nome), p_data_nascimento, p_foto_caminho, p_curriculo_caminho, true, p_consentimento_versao, btrim(p_motivacao));
  return p_id;
end;
$$;

revoke all on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text, text) from public;
grant execute on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text, text) to anon, authenticated;
