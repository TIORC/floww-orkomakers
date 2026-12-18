-- Envio de capas direto do navegador (sem chave de servidor): só quem gere a Academy grava no bucket.
-- A leitura continua pública pela URL do bucket.
drop policy if exists "academy capas: enviar" on storage.objects;
create policy "academy capas: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-capas' and public.pode_gerir_academy());

drop policy if exists "academy capas: apagar" on storage.objects;
create policy "academy capas: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'academy-capas' and public.pode_gerir_academy());
