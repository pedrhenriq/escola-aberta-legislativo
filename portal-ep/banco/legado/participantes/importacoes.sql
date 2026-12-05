-- Balde privado para as planilhas enviadas pelo portal de participantes (22/11/2026).
-- Só membros do Mutirão enviam; o motor (chave secreta) lê, importa e apaga o arquivo em seguida.
insert into storage.buckets(id, name, public, file_size_limit)
values ('importacoes', 'importacoes', false, 62914560)
on conflict (id) do update set public = false, file_size_limit = 62914560;
drop policy if exists "importacoes_envio_equipe" on storage.objects;
create policy "importacoes_envio_equipe" on storage.objects for insert to authenticated
  with check (bucket_id = 'importacoes' and (select mutirao_is_member()));
-- A fila do portal só aceita rotas desta lista (a mesma de ROTAS_DA_FILA em ponte/nuvem.py).
alter table part_edicoes drop constraint if exists part_edicoes_rota_ok;
alter table part_edicoes add constraint part_edicoes_rota_ok check (rota = any (array[
 '/api/notas','/api/notas/apagar','/api/atividade/criar','/api/atividade/marcacoes','/api/atividade/temas',
 '/api/atividade/tipo','/api/atividade/freq','/api/atividade/imagem','/api/atividade/certificados',
 '/api/encontros/criar','/api/encontros/gerar','/api/encontros/apagar','/api/participante/adicionar',
 '/api/sincronizar','/api/nuvem/sincronizar',
 '/api/pessoas/unir','/api/pessoas/separar','/api/pessoas/nao-unir','/api/limpeza/refazer',
 '/api/imagens/buscar','/api/limpeza/ler','/api/importacoes/ler','/api/importar/arquivo']::text[]));
