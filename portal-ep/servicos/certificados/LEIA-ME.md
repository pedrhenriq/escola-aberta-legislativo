# Envio dos certificados por e-mail

Cada certificado emitido no portal (Participantes › Certificados) entra sozinho numa fila (`cert_envios`, migração `banco/017_cert_envio.sql`).
A ep-micro roda `enviar.py` a cada 15 min: manda a cada pessoa um e-mail com o link do próprio certificado, pelo **Brevo** (plano gratuito, 300 e-mails por dia).
O script usa no máximo 290 por 24 h; o que passar fica na fila e sai nos dias seguintes (370 inscritos ≈ 2 dias).
No portal, cada certificado mostra "✉ enviado", "na fila" ou "falhou" (com "reenviar"). O botão "Enviar por e-mail" põe na fila os emitidos antes do 017 ou que falharam.
Revogar um certificado antes do envio cancela o e-mail.

Ligado em 2026-12-04 (ver `infra/ORACLE.md`). Atenção: a chave do Brevo certa é a de **API** (`xkeysib-`), não a de SMTP (`xsmtpsib-`).

## Ligar (uma vez)

1. **(responsável)** Criar conta gratuita em brevo.com com o e-mail da Escola.
2. **(responsável)** Brevo › Senders, Domains & Dedicated IPs › Senders › Add a sender: `certificadosep@saopaulo.sp.leg.br` (chega um código nessa caixa).
   Para não cair no spam, o ideal é autenticar o domínio (Domains › Authenticate): pede registros DNS que só a TI da Câmara pode criar. Sem isso funciona, mas teste primeiro com Gmail e Outlook.
3. **(responsável)** Brevo › SMTP & API › API Keys › Generate: copiar a chave (`xkeysib-...`).
4. Rodar a migração `017_cert_envio.sql` no SQL Editor do ERP EP.
5. Na ep-micro (Cloud Shell → `ssh -i ~/.ssh/ep_vps ubuntu@203.0.113.10`):
   ```sh
   mkdir -p ~/ep/certificados   # e copiar para lá servicos/certificados/enviar.py (o Claude faz pelo Cloud Shell)
   cat >> ~/ep/.env   # colar as linhas abaixo e Ctrl+D
   BREVO_API_KEY=xkeysib-...
   CERT_REMETENTE=certificadosep@saopaulo.sp.leg.br
   python3 ~/ep/certificados/enviar.py --teste SEU_EMAIL   # e-mail de exemplo; não mexe na fila
   (crontab -l; echo '*/15 * * * * python3 $HOME/ep/certificados/enviar.py >> $HOME/ep/logs/certificados.log 2>&1') | crontab -
   ```
   `SUPABASE_SERVICE_KEY` já está no `~/ep/.env` da ep-micro.

## Ver e consertar

- Log: `tail ~/ep/logs/certificados.log` na ep-micro.
- Fila no banco: `select estado, count(*) from cert_envios group by 1;`
- Erro de um endereço (3 tentativas) fica "falhou" no portal; corrija o e-mail na inscrição, revogue e emita de novo.
- Brevo fora do ar ou limite do dia: o script para e tenta na rodada seguinte, sem gastar tentativas.

## Sem o envio ligado

Baixar o CSV na tela do certificado ou mandar um comunicado pelo Sympla com o endereço `.../certificado/` (a API do Sympla só lê).
