# LeadFlow Integration

> Case técnico de automação de leads com Google Apps Script, Google Sheets, Notion, Telegram e Kommo CRM.

<p align="center">
  <img src="https://img.shields.io/badge/Google%20Apps%20Script-Automation-4285F4?style=for-the-badge&logo=googleappsscript&logoColor=white" alt="Google Apps Script" />
  <img src="https://img.shields.io/badge/Google%20Sheets-Data%20Source-34A853?style=for-the-badge&logo=googlesheets&logoColor=white" alt="Google Sheets" />
  <img src="https://img.shields.io/badge/Notion-API-000000?style=for-the-badge&logo=notion&logoColor=white" alt="Notion API" />
  <img src="https://img.shields.io/badge/Telegram-Bot%20API-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram Bot API" />
</p>

<p align="center">
  <strong>Uma integração orientada a eventos para reduzir tarefas manuais e manter os leads organizados.</strong>
</p>

---

## Visão geral

Este projeto documenta uma automação desenvolvida e implantada anteriormente em Google Apps Script. A solução conectava uma planilha Google e eventos recebidos do Kommo CRM a uma base no Notion, além de enviar notificações pelo Telegram.

O código original foi recuperado e reorganizado em uma versão demonstrativa sanitizada. Identificadores corporativos, nomes de campos específicos, URLs privadas, tokens, IDs de chat e dados de contatos foram removidos. As configurações passaram a ser fornecidas por propriedades do projeto.

**Importante:** esta é uma reconstrução segura da lógica implementada, não uma cópia byte a byte da implantação antiga. A operação original não está atualmente confirmada, pois dependia de uma planilha corporativa à qual não há mais acesso.

## Arquitetura

### Fluxo A. Sincronização programada ou manual da planilha

~~~mermaid
flowchart TD
    A["Google Sheets"] --> B["Apps Script"]
    B --> C["Lê abas configuradas"]
    C --> D["Normaliza campos do lead"]
    D --> E["Consulta registros existentes no Notion"]
    E --> F{"Já existe?"}
    F -->|Sim| G["Ignora registro"]
    F -->|Não| H["Cria página no Notion"]
    H --> I["Notifica Telegram"]
    G --> J["Encerra"]
    I --> J
~~~

### Fluxo B. Evento recebido do Kommo

~~~mermaid
flowchart TD
    A["Kommo CRM"] --> B["Evento de lead"]
    B --> C["Webhook HTTP"]
    C --> D["Apps Script: doPost(e)"]
    D --> E["Extrai ID, nome e telefone"]
    E --> F["Verifica duplicidade"]
    F --> G{"Já existe?"}
    G -->|Sim| H["Ignora"]
    G -->|Não| I["Cria registro no Notion"]
    I --> J["Envia notificação Telegram"]
~~~

## Responsabilidade de cada componente

| Componente | Responsabilidade |
|---|---|
| Google Sheets | Fonte tabular de registros recebidos |
| Google Apps Script | Orquestra leitura, validação e chamadas HTTP |
| Notion API | Consulta e criação de páginas na base |
| Kommo CRM | Origem de eventos de novos leads |
| Webhook | Dispara o processamento a partir do evento do CRM |
| Telegram Bot API | Entrega notificações à equipe |

## Lógica implementada

1. **Leitura:** o Apps Script abre a planilha configurada e percorre as abas selecionadas.
2. **Mapeamento:** cada linha é convertida em propriedades compatíveis com o banco do Notion.
3. **Deduplicação:** o script consulta os registros existentes e compara identificadores do lead e, como alternativa, telefone associado ao funil.
4. **Criação:** somente registros não encontrados são enviados à API do Notion.
5. **Notificação:** após a criação bem-sucedida, uma mensagem é enviada ao Telegram.
6. **Webhook:** o endpoint `doPost(e)` recebe eventos do Kommo, extrai os dados disponíveis e aplica uma verificação de duplicidade antes de criar o registro.
7. **Diagnóstico:** funções auxiliares registram resultados de chamadas e permitem inspecionar o último evento recebido.

## Organização do código

~~~text
leadflow-integration/
├── README.md
├── Code.gs
└── appsscript.json
~~~

O arquivo `Code.gs` contém a implementação demonstrativa, com funções separadas para sincronização, transformação de dados, consulta ao Notion, criação de páginas, webhook e notificações.

## Configuração segura

O projeto não inclui credenciais. Configure as seguintes propriedades em **Apps Script → Configurações do projeto → Propriedades do script**:

| Propriedade | Finalidade |
|---|---|
| `SOURCE_SPREADSHEET_ID` | ID da planilha autorizada |
| `NOTION_TOKEN` | Token de integração do Notion |
| `NOTION_DATABASE_ID` | ID da base de destino |
| `TELEGRAM_BOT_TOKEN` | Token do bot Telegram |
| `TELEGRAM_CHAT_ID` | Chat que receberá as notificações |

Não reutilize credenciais da implantação antiga. Gere credenciais novas e conceda apenas as permissões necessárias. Nunca publique valores dessas propriedades.

## Como adaptar

1. Crie um projeto em [Google Apps Script](https://script.google.com/).
2. Adicione o conteúdo de `Code.gs`.
3. Configure as propriedades do script descritas acima.
4. Ajuste os nomes das abas e o mapeamento das colunas para sua própria planilha.
5. Ajuste os nomes e tipos das propriedades para corresponder ao seu banco do Notion.
6. Execute primeiro uma sincronização em uma planilha de teste, com dados fictícios.
7. Para receber eventos, implante como Web App e configure o webhook no CRM de teste.

O escopo OAuth necessário inclui acesso à planilha e requisições externas. O manifesto apresenta os escopos mínimos usados pelo exemplo.

## Segurança e privacidade

- Nenhum token ou segredo é versionado.
- Nenhuma planilha corporativa ou identificador privado é publicado.
- Não utilize dados reais de clientes nos testes.
- O endpoint de webhook deve ser protegido e validado antes de uso em produção. A versão demonstrativa reproduz o formato de evento esperado, mas não implementa autenticação criptográfica do remetente.
- Para uma implantação real, recomenda-se adicionar validação de origem, controle de replay, logs sem dados pessoais e tratamento de falhas com retentativas controladas.

## Status e escopo

**Status: documentação e código demonstrativo sanitizado.**

A implantação histórica foi marcada como publicada no Apps Script, mas sua operação atual não foi validada. A planilha corporativa de origem não está mais acessível e, portanto, não é possível confirmar a continuidade do recebimento de leads.

Este repositório registra a experiência de desenvolvimento e a arquitetura da integração. Não representa um serviço ativo, nem uma integração pronta para conectar a contas de terceiros sem configuração e testes.

## Competências demonstradas

- Google Apps Script e JavaScript.
- Google Sheets e processamento de dados tabulares.
- Integração com APIs REST.
- Webhooks e processamento de eventos.
- Integração com CRM.
- Deduplicação e consistência de registros.
- Notificações automatizadas com Telegram.
- Diagnóstico e tratamento de respostas HTTP.

---

<p align="center">
  <strong>LeadFlow Integration</strong><br />
  Automação de processos, integração de sistemas e organização de dados.
</p>
