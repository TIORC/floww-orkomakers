-- Só o Desenvolvedor do Sistema pode excluir inscrições de candidatos (e os arquivos de foto e currículo).
-- Usa o mesmo papel protegido da leitura da gestão (seguranca_tem_papel).

grant delete on public.candidaturas to authenticated;

drop policy if exists "candidaturas: desenvolvedor exclui" on public.candidaturas;
create policy "candidaturas: desenvolvedor exclui"
  on public.candidaturas for delete
  to authenticated
  using (public.seguranca_tem_papel(array['desenvolvedor']));

drop policy if exists "inscricao: desenvolvedor exclui arquivos" on storage.objects;
create policy "inscricao: desenvolvedor exclui arquivos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('fotos-candidatos', 'curriculos-candidatos')
    and public.seguranca_tem_papel(array['desenvolvedor'])
  );
