-- Inscrição em vagas sem a chave de servidor: o servidor usa só a chave pública, e o banco libera apenas o necessário.
-- Escopo: somente o fluxo de inscrição (Recrutamento e Seleção). Nada de avisos, perfil ou outras tabelas.

-- 1) A vaga aceita inscrição? (ativa, com inscrições abertas e não confidencial)
create or replace function public.vaga_aceita_inscricao(p_vaga uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.vagas v
    where v.id = p_vaga
      and v.status = 'ativa'
      and v.inscricoes_abertas = true
      and coalesce((v.detalhes->>'confidencial')::boolean, false) = false
  );
$$;

-- 2) Dados públicos da vaga para a página de inscrição. Só campos do formulário público; sem DISC,
--    salário, prioridade, centro de custo, observações nem e-mail do gestor.
create or replace function public.inscricao_vaga_publica(p_vaga uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.vaga_aceita_inscricao(p_vaga) then
    return null;
  end if;
  return (
    select jsonb_build_object(
      'id', v.id,
      'titulo', v.titulo,
      'setor', v.setor,
      'local', coalesce(v.detalhes->>'local', ''),
      'modalidade', coalesce(v.detalhes->>'modalidade', ''),
      'contrato', coalesce(v.detalhes->>'contrato', ''),
      'jornada', coalesce(v.detalhes->>'jornada', ''),
      'responsabilidades', coalesce(v.detalhes->>'atividades', ''),
      'escolaridade', coalesce(v.detalhes->>'escolaridade', ''),
      'experiencia', coalesce(v.detalhes->>'experiencia', ''),
      'hardSkills', coalesce(v.detalhes->'hardSkills', '[]'::jsonb),
      'softSkills', coalesce(v.detalhes->'habilidades', '[]'::jsonb),
      'requisitosObrigatorios', coalesce(v.detalhes->>'obrigatorios', ''),
      'requisitosDesejaveis', coalesce(v.detalhes->>'desejaveis', '')
    )
    from public.vagas v
    where v.id = p_vaga
  );
end;
$$;

-- 3) Um caminho de upload só vale para inscrição de vaga aceita, com a pasta da vaga e extensão certa.
create or replace function public.caminho_inscricao_valido(p_bucket text, p_nome text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_vaga uuid;
begin
  if p_nome !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z]+$' then
    return false;
  end if;
  if p_bucket = 'fotos-candidatos' and p_nome !~ '\.(jpg|png|webp)$' then
    return false;
  end if;
  if p_bucket = 'curriculos-candidatos' and p_nome !~ '\.(pdf|doc|docx)$' then
    return false;
  end if;
  if p_bucket not in ('fotos-candidatos', 'curriculos-candidatos') then
    return false;
  end if;
  v_vaga := split_part(p_nome, '/', 1)::uuid;
  return public.vaga_aceita_inscricao(v_vaga);
end;
$$;

-- 4) Registra a inscrição depois que os arquivos já foram enviados. Confere se os arquivos existem e são da mesma vaga.
create or replace function public.registrar_inscricao(
  p_id uuid,
  p_vaga uuid,
  p_nome text,
  p_data_nascimento date,
  p_foto_caminho text,
  p_curriculo_caminho text,
  p_consentimento boolean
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

  insert into public.candidaturas (id, vaga_id, nome, data_nascimento, foto_caminho, curriculo_caminho, consentimento_lgpd)
  values (p_id, p_vaga, btrim(p_nome), p_data_nascimento, p_foto_caminho, p_curriculo_caminho, true);
  return p_id;
end;
$$;

-- Permissões: o site (anon e usuários logados) só chama estas funções.
revoke all on function public.vaga_aceita_inscricao(uuid) from public;
revoke all on function public.inscricao_vaga_publica(uuid) from public;
revoke all on function public.caminho_inscricao_valido(text, text) from public;
revoke all on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean) from public;
grant execute on function public.vaga_aceita_inscricao(uuid) to anon, authenticated;
grant execute on function public.inscricao_vaga_publica(uuid) to anon, authenticated;
grant execute on function public.caminho_inscricao_valido(text, text) to anon, authenticated;
grant execute on function public.registrar_inscricao(uuid, uuid, text, date, text, text, boolean) to anon, authenticated;

-- 5) Limites dos buckets: tamanho e tipo de arquivo.
update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'fotos-candidatos';

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
where id = 'curriculos-candidatos';

-- 6) Upload anônimo só dentro dos caminhos válidos de inscrição. Leitura dos arquivos só para a gestão.
drop policy if exists "inscricao: enviar arquivos" on storage.objects;
create policy "inscricao: enviar arquivos"
  on storage.objects for insert
  to anon, authenticated
  with check (public.caminho_inscricao_valido(bucket_id, name));

drop policy if exists "inscricao: gestao le arquivos" on storage.objects;
create policy "inscricao: gestao le arquivos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('fotos-candidatos', 'curriculos-candidatos')
    and public.seguranca_tem_papel(array['desenvolvedor', 'administrador', 'gestor'])
  );
