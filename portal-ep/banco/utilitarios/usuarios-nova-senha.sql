-- Mutirão: gerar nova senha provisória para UMA pessoa (esqueceu a senha, ou a provisória se perdeu).
-- Onde rodar: Supabase > projeto credenciamento-ep > SQL Editor > New query > cole tudo > Run.
-- Troque o e-mail na linha marcada abaixo. A nova senha aparece uma única vez, no resultado.
-- No próximo acesso, o Mutirão obriga a pessoa a criar a própria senha.

drop table if exists pg_temp.mutirao_nova_senha;
create temp table mutirao_nova_senha (email text, senha_provisoria text, situacao text);

do $$
declare
  v_email text := lower(trim('COLOQUE-O-EMAIL-AQUI@example.com'));   -- <<< troque aqui
  v_uid uuid;
  v_senha text := '';
  v_bytes bytea;
  v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  i int;
begin
  perform set_config('search_path', 'public, extensions', true);
  select u.id into v_uid from auth.users u where lower(u.email) = v_email limit 1;
  if v_uid is null then
    insert into mutirao_nova_senha values (v_email, '', 'não existe login com este e-mail');
    return;
  end if;
  v_bytes := gen_random_bytes(12);
  for i in 0..11 loop
    v_senha := v_senha || substr(v_alfabeto, (get_byte(v_bytes, i) % length(v_alfabeto)) + 1, 1);
    if i in (3, 7) then v_senha := v_senha || '-'; end if;
  end loop;
  update auth.users
     set encrypted_password = crypt(v_senha, gen_salt('bf', 10)),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('must_change_password', true),
         updated_at = now()
   where id = v_uid;
  insert into mutirao_nova_senha values (v_email, v_senha, 'senha provisória trocada');
end $$;

select * from mutirao_nova_senha;
