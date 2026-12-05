# Portal

- `site/`: o que vai para o Netlify. Base: `portal EP 2.0` de 2026-11-30, com `participantes/index.html` e `mac.js` trazidos da 1.0 (versão de 2026-11-24, mais nova).
- `netlify/`: guarda de login (edge function) e função de alertas do Mutirão. Endereço e chave do banco ficam vazios até o banco único existir.
- `homologacao/`: servidor local (`servidor.py`) para testar antes de publicar.
- Endereços de banco: `site/*/config.js`, `netlify/edge-functions/guarda.ts` e a variável `SUPABASE_URL` do Netlify.
