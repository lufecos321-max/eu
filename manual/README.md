# Manual do Usuário — Rastreador OneBlock 4G

Versão modernizada do manual do rastreador GPS/GPRS/4G/LTE OneBlock 4G. Todo o
conteúdo do manual original foi preservado; o que mudou foi a diagramação,
a tipografia e as ilustrações.

## Arquivos

| Arquivo | Descrição |
|---|---|
| `index.html` | Documento completo (15 páginas A4) |
| `styles.css` | Folha de estilo para tela e impressão |
| `Manual_Rastreador_4G_OneBlock_Modernizado.pdf` | PDF pronto para distribuição |

## Estrutura

Capa · Sumário · 1 Aparência · 2 Características · 3 Conexão de fio ·
4 Instalação do produto (4.1 a 4.5) · 5 Solução de problemas ·
6 Especificações técnicas · 7 Configurações via SMS (7.1 a 7.4) · Contracapa

## Regerar o PDF

O documento é impresso em A4 sem margens de navegador (as margens ficam no CSS):

```bash
google-chrome --headless=new --no-sandbox --disable-gpu \
  --no-pdf-header-footer --virtual-time-budget=6000 \
  --print-to-pdf=Manual_Rastreador_4G_OneBlock_Modernizado.pdf \
  file://$PWD/index.html
```

Também é possível abrir `index.html` no navegador e usar *Imprimir → Salvar como
PDF*, mantendo o tamanho A4 e as margens em "nenhuma".

## Edição

Cada página é uma `<section class="page">`. Componentes disponíveis:

- `.section-title` — cabeçalho numerado de capítulo
- `.callout` com os modificadores `info`, `tip`, `warn` e `danger`
- `.steps` — lista numerada de procedimentos (`.brand` e `.accent` mudam a cor)
- `.cmd` / `.cmd-group` — blocos de comandos SMS
- `.trouble` — cartão de diagnóstico com descrição e solução
- `table.data` — tabelas de dados

As ilustrações são SVG inline dentro do HTML: dimensões do equipamento,
diagrama elétrico de instalação e compartimento do cartão SIM.

As fontes usadas são Inter (texto) e JetBrains Mono (comandos), com fallback
para as fontes do sistema caso não estejam instaladas.
