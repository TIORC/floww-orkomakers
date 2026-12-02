-- Endereço do candidato: rua e número, bairro, cidade e CEP (guardado só com dígitos).

alter table public.candidaturas add column if not exists endereco text;
alter table public.candidaturas add column if not exists bairro text;
alter table public.candidaturas add column if not exists cidade text;
alter table public.candidaturas add column if not exists cep text;

-- Troca a assinatura do registro. Os novos parâmetros ficam no fim, com valor padrão.
drop function if exists public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text, text, boolean, text, text, boolean, text, text, text, text, text);

create or replace function public.registrar_inscricao(
  p_id uuid,
  p_vaga uuid,
  p_nome text,
  p_data_nascimento date,
  p_foto_caminho text,
  p_curriculo_caminho text,
  p_consentimento boolean,
  p_consentimento_versao text default 'lgpd-2026-11',
  p_motivacao text default null,
  p_experiencia_na_area boolean default null,
  p_tempo_experiencia text default null,
  p_descricao_experiencia text default null,
  p_autoriza_armazenamento boolean default false,
  p_perfil_disc text default null,
  p_telefone text default null,
  p_email text default null,
  p_soft_skills text default null,
  p_hard_skills text default null,
  p_endereco text default null,
  p_bairro text default null,
  p_cidade text default null,
  p_cep text default null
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
  if p_experiencia_na_area is null then
    raise exception 'Informe se você tem experiência na área.';
  end if;
  if p_experiencia_na_area and char_length(btrim(coalesce(p_tempo_experiencia, ''))) < 1 then
    raise exception 'Informe há quanto tempo você tem essa experiência.';
  end if;
  if char_length(coalesce(p_descricao_experiencia, '')) > 10000 then
    raise exception 'A descrição da experiência aceita no máximo 10.000 caracteres.';
  end if;
  if p_telefone is not null and (regexp_replace(p_telefone, '\D', '', 'g') !~ '^\d{10,11}$') then
    raise exception 'Informe um telefone válido com DDD.';
  end if;
  if p_email is not null and (char_length(p_email) > 254 or btrim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Informe um e-mail válido.';
  end if;
  if char_length(coalesce(p_soft_skills, '')) > 2000 or char_length(coalesce(p_hard_skills, '')) > 2000 then
    raise exception 'Soft skills e hard skills aceitam no máximo 2.000 caracteres cada.';
  end if;
  if char_length(coalesce(p_endereco, '')) > 300 then
    raise exception 'O endereço aceita no máximo 300 caracteres.';
  end if;
  if char_length(coalesce(p_bairro, '')) > 100 or char_length(coalesce(p_cidade, '')) > 100 then
    raise exception 'Bairro e cidade aceitam no máximo 100 caracteres.';
  end if;
  if p_cep is not null and regexp_replace(p_cep, '\D', '', 'g') !~ '^\d{8}$' then
    raise exception 'Informe um CEP válido com 8 dígitos.';
  end if;
  if p_perfil_disc is not null and p_perfil_disc not in ('Analista', 'Planejador', 'Comunicador', 'Executor') then
    raise exception 'Perfil DISC inválido.';
  end if;

  if not public.consumir_limite_inscricao('registros:' || p_vaga::text, 150, interval '1 day') then
    raise exception 'Esta vaga recebeu muitas inscrições hoje. Tente novamente amanhã.';
  end if;
  if not public.consumir_limite_inscricao('registros:total', 1000, interval '1 day') then
    raise exception 'Muitas inscrições no momento. Tente novamente mais tarde.';
  end if;

  insert into public.candidaturas (
    id, vaga_id, nome, data_nascimento, foto_caminho, curriculo_caminho, consentimento_lgpd, consentimento_versao,
    motivacao, experiencia_na_area, tempo_experiencia, descricao_experiencia, autoriza_armazenamento, perfil_disc, telefone, email, soft_skills, hard_skills, endereco, bairro, cidade, cep
  )
  values (
    p_id, p_vaga, btrim(p_nome), p_data_nascimento, p_foto_caminho, p_curriculo_caminho, true, p_consentimento_versao,
    btrim(p_motivacao), p_experiencia_na_area,
    case when p_experiencia_na_area then btrim(p_tempo_experiencia) else null end,
    nullif(btrim(coalesce(p_descricao_experiencia, '')), ''),
    coalesce(p_autoriza_armazenamento, false),
    p_perfil_disc,
    coalesce(regexp_replace(p_telefone, '\D', '', 'g'), ''),
    lower(btrim(p_email)),
    nullif(btrim(coalesce(p_soft_skills, '')), ''),
    nullif(btrim(coalesce(p_hard_skills, '')), ''),
    nullif(btrim(coalesce(p_endereco, '')), ''),
    nullif(btrim(coalesce(p_bairro, '')), ''),
    nullif(btrim(coalesce(p_cidade, '')), ''),
    nullif(regexp_replace(coalesce(p_cep, ''), '\D', '', 'g'), '')
  );
  return p_id;
end;
$$;

revoke all on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text, text, boolean, text, text, boolean, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text, text, boolean, text, text, boolean, text, text, text, text, text, text, text, text, text) to anon, authenticated;
