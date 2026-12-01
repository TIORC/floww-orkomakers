-- Foto da inscrição: só JPG, até 7 MB (7 * 1024 * 1024 = 7340032 bytes).

update storage.buckets
set file_size_limit = 7340032,
    allowed_mime_types = array['image/jpeg']
where id = 'fotos-candidatos';

-- Upload anônimo de foto só aceita extensão .jpg. Mantém as demais regras da migração 0008.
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
  if p_bucket = 'fotos-candidatos' and p_nome !~ '\.jpg$' then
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
