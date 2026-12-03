-- Unifica "Departamento TI" em "Departamento TI/Desenvolvimento".
-- Não apaga cargos: se o mesmo cargo já existe nos dois setores, o do "Departamento TI" fica como está
-- (e o setor antigo também), para ser resolvido manualmente.
insert into public.setores (nome, sigla)
select 'Departamento TI/Desenvolvimento', 'TI'
where exists (select 1 from public.setores where nome = 'Departamento TI')
on conflict (nome) do nothing;

update public.cargos c
set setor = 'Departamento TI/Desenvolvimento'
where c.setor = 'Departamento TI'
  and not exists (
    select 1 from public.cargos d
    where d.setor = 'Departamento TI/Desenvolvimento' and lower(d.nome) = lower(c.nome)
  );

delete from public.setores s
where s.nome = 'Departamento TI'
  and not exists (select 1 from public.cargos c where c.setor = 'Departamento TI');
