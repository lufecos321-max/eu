# Bot de cobrança no WhatsApp + Asaas

O mesmo fluxo do serviço de R$ 39,90: o bot **entra no Asaas**, pega quem **está para vencer ou já atrasou** e **manda a cobrança no WhatsApp automaticamente**, com o link de pagamento (PIX/boleto) da fatura.

Não há mensalidade deste painel. Você só paga, se usar o envio oficial:

- **Asaas**: a API da sua conta (já inclusa no que você usa hoje)
- **WhatsApp Cloud API**: cerca de **R$ 0,03** por lembrete de utilidade entregue no Brasil, cobrado pela Meta. Sem taxa mensal da API.

## Como funciona

1. Todo dia às **9h** (horário de Brasília) o bot consulta a API do Asaas.
2. Traz cobranças `PENDING` que vencem nos próximos X dias (padrão: 3) e as `OVERDUE`.
3. Lê o **celular** do cliente no Asaas.
4. Envia o WhatsApp com valor, vencimento e **link da fatura**.
5. Se o Asaas avisar que pagou (`PAYMENT_RECEIVED` / `PAYMENT_CONFIRMED`), o lembrete para.

Também dá para clicar em **Sincronizar e enviar** no painel a qualquer momento.

## O que você precisa

### 1. Chave do Asaas

1. Entre em [asaas.com](https://www.asaas.com) → **Integrações** → **API**.
2. Gere a chave no **sandbox** primeiro, depois na produção.
3. Cole em `ASAAS_API_KEY`. **Não apague o `$` do começo da chave.**
4. Confira se cada cliente tem **celular** cadastrado. Sem celular, o WhatsApp não sai.

No `.env`:

```env
ASAAS_ENV=sandbox
ASAAS_API_KEY=$aact_...
```

Produção:

```env
ASAAS_ENV=production
```

### 2. Número no WhatsApp Cloud API (oficial)

A Cloud API usa **o seu número**, mas esse número **não pode continuar no aplicativo do WhatsApp**. É a regra da Meta, não deste bot.

Caminho mais estável para quem já usa o chip no celular: coloque um **segundo número** (chip só da empresa) na API e mantenha o pessoal no app.

1. Acesse [developers.facebook.com](https://developers.facebook.com), crie um app com produto **WhatsApp**.
2. Em **WhatsApp → Configuração da API**, copie o **token** e o **Phone number ID**.
3. Crie um modelo de **utilidade** chamado `lembrete_cobranca`, idioma `pt_BR`:

```text
Olá {{1}}!

Sua cobrança no valor de R$ {{2}} vence em {{3}}.
{{4}}

Pague pelo link:
{{5}}

Se já pagou, ignore esta mensagem.
```

Variáveis: nome, valor, vencimento, descrição, link do Asaas.

### 3. Webhook do Asaas (para parar quando pagar)

URL pública do seu servidor:

```text
https://SEU-DOMINIO/webhook/asaas
```

Eventos: `PAYMENT_CREATED`, `PAYMENT_UPDATED`, `PAYMENT_OVERDUE`, `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`.

Se definir `ASAAS_WEBHOOK_TOKEN`, cadastre o mesmo valor no Asaas. O bot espera o header `asaas-access-token`.

## Como rodar

```bash
cp .env.example .env
npm install
npm test
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000) e entre com `DASHBOARD_TOKEN`.

Sem `ASAAS_API_KEY`, o painel sobe em **modo demonstração** (dois clientes de exemplo, envio só simulado).

### Docker

```bash
docker compose up --build
```

## Regras padrão de envio

| Quando | Mensagem |
| --- | --- |
| 3 dias antes do vencimento | aviso |
| No dia do vencimento | aviso |
| A cada 3 dias de atraso | cobrança |
| Asaas marca como recebido | para de enviar |

Tudo isso é editável no painel.

## Por que não usar o “WhatsApp Web” barato

Esses serviços de R$ 39,90 em geral conectam o **seu WhatsApp pessoal por QR Code** (API não oficial). Isso fere as regras da Meta e o número pode ser **banido**, principalmente em cobrança em massa.

Este projeto usa só a **Cloud API oficial** + a **API oficial do Asaas**.

## Arquivos importantes

- `src/asaas.ts` — cliente da API Asaas
- `src/sync.ts` — puxa vencendo/atrasadas
- `src/scheduler.ts` — cron das 9h e sincronização
- `src/whatsapp.ts` — envio oficial
- `src/public/` — painel
