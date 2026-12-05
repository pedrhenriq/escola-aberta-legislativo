-- Mutirão: cadastro dos 17 usuários da equipe.
-- Onde rodar: Supabase > projeto credenciamento-ep > SQL Editor > New query > cole tudo > Run.
--
-- O que este script faz, para cada pessoa da lista abaixo:
--   1. libera o e-mail no Mutirão (tabela mutirao_members);
--   2. cria o login, se ainda não existir, com uma senha provisória sorteada aqui mesmo;
--   3. marca que a senha precisa ser trocada no primeiro acesso;
--   4. cria o perfil com o nome certo, para a pessoa já poder receber tarefas antes de entrar.
--
-- Quem já tem login (por exemplo, quem usa o credenciamento) NÃO tem a senha alterada.
-- Pode rodar mais de uma vez: quem já existe é mantido.
--
-- ATENÇÃO: as senhas provisórias aparecem UMA ÚNICA VEZ, na tabela de resultado, ao final.
-- Copie o resultado (botão Export/Copy) antes de fechar a aba. Elas não ficam guardadas em lugar nenhum.

drop table if exists pg_temp.mutirao_novos;
create temp table mutirao_novos (nome text, email text, senha_provisoria text, situacao text);

do $$
declare
  r record;
  v_uid uuid;
  v_senha text;
  v_bytes bytea;
  v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  i int;
begin
  -- crypt, gen_salt e gen_random_bytes vêm da extensão pgcrypto (no Supabase, no esquema "extensions")
  perform set_config('search_path', 'public, extensions', true);

  for r in
    select * from (values
      ('Admin Exemplo',               'admin.exemplo@example.com'),
      ('João Exemplo',                        'joao.exemplo@example.com'),
      ('Maria Exemplo',                'maria.exemplo@example.com'),
      ('Ana Exemplo',                      'ana.exemplo@example.com'),
      ('Carlos Exemplo',                      'carlos.exemplo@example.com'),
      ('Lucia Exemplo', 'lucia.exemplo@example.com'),
      ('Diego Exemplo',                       'diego.exemplo@example.com'),
      ('Marcos Exemplo',                'marcos.exemplo@example.com'),
      ('Sandra Exemplo',                'sandra.exemplo@example.com'),
      ('Rita Exemplo',                     'rita.exemplo@example.com'),
      ('Paulo Exemplo',                 'paulo.exemplo@example.com'),
      ('Bruno Exemplo',       'bruno.exemplo@example.com'),
      ('Tiago Exemplo',                      'tiago.exemplo@example.com'),
      ('Alicia Exemplo',                       'alicia.exemplo@example.com'),
      ('Helena Exemplo',           'helena.exemplo@example.com'),
      ('Vera Exemplo',                'vera.exemplo@example.com'),  -- conferir o e-mail no cadastro de exemplo
      ('Heitor Exemplo',     'heitor.exemplo@example.com')
    ) as t(nome, email)
  loop
    r.email := lower(trim(r.email));

    -- 1. libera o e-mail (não mexe em quem é administrador)
    insert into public.mutirao_members (email, name) values (r.email, r.nome)
      on conflict (email) do update set name = excluded.name;

    -- 2. login
    select u.id into v_uid from auth.users u where lower(u.email) = r.email limit 1;

    if v_uid is not null then
      insert into mutirao_novos values (r.nome, r.email, '(mantida a senha atual)', 'já tinha login');
    else
      -- senha provisória: 12 caracteres em três blocos, sem letras e números que se confundem
      v_bytes := gen_random_bytes(12);
      v_senha := '';
      for i in 0..11 loop
        v_senha := v_senha || substr(v_alfabeto, (get_byte(v_bytes, i) % length(v_alfabeto)) + 1, 1);
        if i in (3, 7) then v_senha := v_senha || '-'; end if;
      end loop;

      v_uid := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new
      ) values (
        '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', r.email,
        crypt(v_senha, gen_salt('bf', 10)), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('nome', r.nome, 'must_change_password', true),
        now(), now(), '', '', '', ''
      );
      insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      values (
        gen_random_uuid(), v_uid, v_uid::text, 'email',
        jsonb_build_object('sub', v_uid::text, 'email', r.email, 'email_verified', true, 'phone_verified', false),
        now(), now(), now()
      );
      insert into mutirao_novos values (r.nome, r.email, v_senha, 'login criado');
    end if;

    -- 4. perfil com o nome certo (se a pessoa já ajustou o próprio nome, fica como está)
    insert into public.mutirao_profiles (id, email, name) values (v_uid, r.email, r.nome)
      on conflict (id) do update set name = excluded.name
      where public.mutirao_profiles.name is null
         or public.mutirao_profiles.name = split_part(public.mutirao_profiles.email, '@', 1);
  end loop;
end $$;

-- Resultado: copie esta tabela antes de fechar. É a única vez que as senhas aparecem.
select nome, email, senha_provisoria, situacao from mutirao_novos order by situacao desc, nome;
