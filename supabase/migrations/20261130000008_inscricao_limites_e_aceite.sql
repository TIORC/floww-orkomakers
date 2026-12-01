-- Proteção da inscrição contra abuso e aceite da LGPD com evidência.
-- 1) Limites de envio por vaga e no total, em janela de 24 horas.
-- 2) Aceite gravado com data (no banco) e com a versão do texto que a pessoa aceitou.

-- Aceite com evidência
alter table public.candidaturas add column if not exists consentimento_em timestamptz not null default now();
alter table public.candidaturas add column if not exists consentimento_versao text not null default 'lgpd-2026-11';

-- Contador de uso por chave e janela de tempo. Só as funções do banco mexem nele.
create table if not exists public.inscricoes_limite_uso (
  chave text primary key,
  janela_inicio timestamptz not null default now(),
  total integer not null default 0
);
alter table public.inscricoes_limite_uso enable row level security;
revoke all on public.inscricoes_limite_uso from anon, authenticated;

-- Conta um uso. Devolve true enquanto estiver dentro do limite da janela.
create or replace function public.consumir_limite_inscricao(p_chave text, p_max integer, p_janela interval)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  insert into public.inscricoes_limite_uso as l (chave, janela_inicio, total)
  values (p_chave, now(), 1)
  on conflict (chave) do update set
    janela_inicio = case when l.janela_inicio < now() - p_janela then now() else l.janela_inicio end,
    total = case when l.janela_inicio < now() - p_janela then 1 else l.total + 1 end
  returning total into v_total;
  return v_total <= p_max;
end;
$$;
revoke all on function public.consumir_limite_inscricao(text, integer, interval) from public;

-- Upload: só caminho de vaga aceita, com extensão certa, e dentro dos limites (por vaga e total).
-- Volátil de propósito: conta cada upload aceito.
create or replace function public.caminho_inscricao_valido(p_bucket text, p_nome text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vaga uuid;
begin
  if p_bucket not in ('fotos-candidatos', 'curriculos-candidatos') then
    return false;
  end if;
  if p_nome !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z]+$' then
    return false;
  end if;
  if p_bucket = 'fotos-candidatos' and p_nome !~ '\.(jpg|png|webp)$' then
    return false;
  end if;
  if p_bucket = 'curriculos-candidatos' and p_nome !~ '\.(pdf|doc|docx)$' then
    return false;
  end if;
  v_vaga := split_part(p_nome, '/', 1)::uuid;
  if not public.vaga_aceita_inscricao(v_vaga) then
    return false;
  end if;
  return public.consumir_limite_inscricao('uploads:' || v_vaga::text, 400, interval '1 day')
     and public.consumir_limite_inscricao('uploads:total', 4000, interval '1 day');
end;
$$;

-- Registro: troca a assinatura para receber a versão do aceite (com valor padrão, então chamadas antigas continuam valendo).
drop function if exists public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean);

create or replace function public.registrar_inscricao(
  p_id uuid,
  p_vaga uuid,
  p_nome text,
  p_data_nascimento date,
  p_foto_caminho text,
  p_curriculo_caminho text,
  p_consentimento boolean,
  p_consentimento_versao text default 'lgpd-2026-11'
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

  if not public.consumir_limite_inscricao('registros:' || p_vaga::text, 150, interval '1 day') then
    raise exception 'Esta vaga recebeu muitas inscrições hoje. Tente novamente amanhã.';
  end if;
  if not public.consumir_limite_inscricao('registros:total', 1000, interval '1 day') then
    raise exception 'Muitas inscrições no momento. Tente novamente mais tarde.';
  end if;

  insert into public.candidaturas (id, vaga_id, nome, data_nascimento, foto_caminho, curriculo_caminho, consentimento_lgpd, consentimento_versao)
  values (p_id, p_vaga, btrim(p_nome), p_data_nascimento, p_foto_caminho, p_curriculo_caminho, true, p_consentimento_versao);
  return p_id;
end;
$$;

revoke all on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text) from public;
grant execute on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean, text) to anon, authenticated;
