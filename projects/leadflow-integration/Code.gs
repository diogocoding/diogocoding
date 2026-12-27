/**
 * LeadFlow Integration
 * Demonstracao sanitizada baseada em uma integracao anterior.
 *
 * Configure os segredos em Script Properties. Nunca os versione.
 */

const CFG = {
  notionVersion: "2022-06-28",
  notionBase: "https://api.notion.com/v1",
  telegramBase: "https://api.telegram.org",
  tabs: [
    { name: "LEADS_A", funnel: "Funil A", idColumn: 11 },
    { name: "LEADS_B", funnel: "Funil B", idColumn: 12 }
  ]
};

function getConfig_() {
  const p = PropertiesService.getScriptProperties();
  const cfg = {
    spreadsheetId: p.getProperty("SOURCE_SPREADSHEET_ID"),
    notionToken: p.getProperty("NOTION_TOKEN"),
    databaseId: p.getProperty("NOTION_DATABASE_ID"),
    telegramToken: p.getProperty("TELEGRAM_BOT_TOKEN"),
    telegramChatId: p.getProperty("TELEGRAM_CHAT_ID")
  };
  if (!cfg.spreadsheetId || !cfg.notionToken || !cfg.databaseId) {
    throw new Error("Configure SOURCE_SPREADSHEET_ID, NOTION_TOKEN e NOTION_DATABASE_ID.");
  }
  return cfg;
}

function syncNewLeadsToNotion() {
  const cfg = getConfig_();
  const existing = fetchExistingLeadKeys_(cfg);
  CFG.tabs.forEach(function(tab) {
    syncTab_(cfg, tab, existing);
  });
}

function syncTab_(cfg, tab, existing) {
  const sheet = SpreadsheetApp.openById(cfg.spreadsheetId).getSheetByName(tab.name);
  if (!sheet) {
    console.log("Aba configurada não encontrada: " + tab.name);
    return;
  }

  const rows = sheet.getDataRange().getValues();
  let created = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const leadId = String(row[tab.idColumn] || "").trim();
    const phone = normalizePhone_(row[2]);
    if (!leadId && !phone) continue;

    const idKey = leadId ? "id:" + leadId : "";
    const phoneKey = phone ? "phone:" + phone + "|" + tab.funnel : "";
    if ((idKey && existing.has(idKey)) || (phoneKey && existing.has(phoneKey))) continue;

    const properties = buildLeadProperties_(row, tab, leadId, phone);
    if (createNotionPage_(cfg, properties)) {
      if (idKey) existing.add(idKey);
      if (phoneKey) existing.add(phoneKey);
      created++;
      notifyNewLead_(cfg, String(row[1] || "Lead sem nome"), tab.funnel, phone);
    }
  }

  console.log(tab.name + ": " + created + " registro(s) criado(s).");
}

function buildLeadProperties_(row, tab, leadId, phone) {
  const props = {
    "Name": { title: [{ text: { content: String(row[1] || "Lead sem nome") } }] },
    "Funnel": { rich_text: [{ text: { content: tab.funnel } }] },
    "Stage": { rich_text: [{ text: { content: "New" } }] }
  };

  if (phone) props["Phone"] = { phone_number: phone };
  if (leadId) props["Source Lead ID"] = { rich_text: [{ text: { content: leadId } }] };

  const source = String(row[7] || "").trim();
  if (source) props["Source"] = { rich_text: [{ text: { content: source } }] };

  const campaign = String(row[8] || "").trim();
  if (campaign) props["Campaign"] = { rich_text: [{ text: { content: campaign } }] };

  return props;
}

function fetchExistingLeadKeys_(cfg) {
  const keys = new Set();
  let cursor = null;

  do {
    const payload = { page_size: 100 };
    if (cursor) payload.start_cursor = cursor;

    const response = notionFetch_(cfg, "/databases/" + cfg.databaseId + "/query", "post", payload);
    if (response.getResponseCode() !== 200) {
      throw new Error("Falha ao consultar registros existentes no Notion. HTTP " + response.getResponseCode());
    }

    const data = JSON.parse(response.getContentText());
    (data.results || []).forEach(function(page) {
      const props = page.properties || {};
      const id = readRichText_(props["Source Lead ID"]);
      const phone = props["Phone"] && props["Phone"].phone_number ? String(props["Phone"].phone_number).trim() : "";
      const funnel = readRichText_(props["Funnel"]);
      if (id) keys.add("id:" + id);
      if (phone && funnel) keys.add("phone:" + normalizePhone_(phone) + "|" + funnel);
    });

    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);

  return keys;
}

function readRichText_(property) {
  if (!property) return "";
  const values = property.rich_text || property.title || [];
  return values.length ? String(values[0].plain_text || "").trim() : "";
}

function notionFetch_(cfg, path, method, payload) {
  const options = {
    method: method,
    headers: {
      Authorization: "Bearer " + cfg.notionToken,
      "Notion-Version": CFG.notionVersion,
      "Content-Type": "application/json"
    },
    muteHttpExceptions: true
  };
  if (payload) options.payload = JSON.stringify(payload);
  return UrlFetchApp.fetch(CFG.notionBase + path, options);
}

function createNotionPage_(cfg, properties) {
  const response = notionFetch_(cfg, "/pages", "post", {
    parent: { database_id: cfg.databaseId },
    properties: properties
  });
  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    console.error("Notion recusou a criação. HTTP " + status + ". Corpo omitido para evitar exposição de dados.");
    return false;
  }
  return true;
}

function doPost(e) {
  try {
    const cfg = getConfig_();
    const params = e && e.parameter ? e.parameter : {};
    const raw = e && e.postData ? e.postData.contents : "";

    // O payload bruto não é persistido para evitar retenção desnecessária de dados pessoais.
    const leadId = firstMatchingValue_(params, /^leads\[add\]\[0\]\[id\]$/) ||
                   firstMatchingValue_(params, /^leads\[status\]\[0\]\[id\]$/);
    const name = firstMatchingValue_(params, /^leads\[add\]\[0\]\[name\]$/) ||
                 firstMatchingValue_(params, /^leads\[status\]\[0\]\[name\]$/) ||
                 "Lead sem nome";
    const phone = normalizePhone_(firstMatchingValue_(params, /phone/i));

    if (!leadId) {
      console.warn("Webhook recebido sem identificador reconhecido. Corpo presente: " + Boolean(raw));
      return ContentService.createTextOutput("received_without_lead_id");
    }

    if (kommoLeadExists_(cfg, leadId)) {
      return ContentService.createTextOutput("duplicate");
    }

    const properties = {
      "Name": { title: [{ text: { content: name } }] },
      "Funnel": { rich_text: [{ text: { content: "CRM inbound" } }] },
      "Stage": { rich_text: [{ text: { content: "New" } }] },
      "Source Lead ID": { rich_text: [{ text: { content: String(leadId) } }] }
    };
    if (phone) properties["Phone"] = { phone_number: phone };

    const created = createNotionPage_(cfg, properties);
    if (created) notifyNewLead_(cfg, name, "CRM inbound", phone);
    return ContentService.createTextOutput(created ? "ok" : "not_created");
  } catch (error) {
    console.error("Falha no webhook: " + String(error && error.message ? error.message : error));
    return ContentService.createTextOutput("processing_error");
  }
}

function firstMatchingValue_(params, pattern) {
  const keys = Object.keys(params || {});
  for (let i = 0; i < keys.length; i++) {
    if (pattern.test(keys[i])) return String(params[keys[i]] || "").trim();
  }
  return "";
}

function kommoLeadExists_(cfg, leadId) {
  const payload = {
    filter: {
      property: "Source Lead ID",
      rich_text: { equals: String(leadId) }
    },
    page_size: 1
  };
  const response = notionFetch_(cfg, "/databases/" + cfg.databaseId + "/query", "post", payload);
  if (response.getResponseCode() !== 200) {
    throw new Error("Falha ao verificar identificador recebido pelo webhook.");
  }
  const data = JSON.parse(response.getContentText());
  return (data.results || []).length > 0;
}

function notifyNewLead_(cfg, name, funnel, phone) {
  if (!cfg.telegramToken || !cfg.telegramChatId) {
    console.log("Telegram não configurado. Notificação ignorada.");
    return;
  }

  const text = "Novo lead processado\n" + funnel + "\n" + name + "\n" + (phone || "Telefone não informado");
  const url = CFG.telegramBase + "/bot" + cfg.telegramToken + "/sendMessage";
  const response = UrlFetchApp.fetch(url, {
    method: "post",
    payload: { chat_id: cfg.telegramChatId, text: text },
    muteHttpExceptions: true
  });

  const status = response.getResponseCode();
  PropertiesService.getScriptProperties().setProperty("LAST_TELEGRAM_STATUS", String(status));
  if (status < 200 || status >= 300) {
    console.error("Falha na notificação Telegram. HTTP " + status);
  }
}

function normalizePhone_(value) {
  return String(value || "").replace(/[^0-9+]/g, "").trim();
}

/** Diagnóstico sem imprimir tokens, payloads completos ou dados de leads. */
function diagnoseConfiguration() {
  const p = PropertiesService.getScriptProperties();
  const keys = [
    "SOURCE_SPREADSHEET_ID",
    "NOTION_TOKEN",
    "NOTION_DATABASE_ID",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID"
  ];
  keys.forEach(function(key) {
    console.log(key + ": " + (p.getProperty(key) ? "configured" : "missing"));
  });
  console.log("Último status Telegram: " + (p.getProperty("LAST_TELEGRAM_STATUS") || "not available"));
}
