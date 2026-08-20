const loginEl = document.querySelector("#login");
const appEl = document.querySelector("#app");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const syncBtn = document.querySelector("#sync");
const settingsForm = document.querySelector("#settings-form");

let state = null;

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Não foi possível concluir a ação.");
  }
  return data;
}

function money(cents) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dateBr(iso) {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

function render() {
  if (!state) return;

  document.querySelector("#asaas-badge").classList.toggle("on", state.connections.asaas);
  document.querySelector("#whatsapp-badge").classList.toggle("on", state.connections.whatsapp);
  document.querySelector("#asaas-badge").textContent = state.connections.asaas ? "Asaas conectado" : "Asaas pendente";
  document.querySelector("#whatsapp-badge").textContent = state.connections.whatsapp ? "WhatsApp conectado" : "WhatsApp simulado";

  const alerts = [];
  if (!state.connections.asaas) {
    alerts.push("Modo demonstração: cole a chave ASAAS_API_KEY no .env para puxar as cobranças reais.");
  }
  if (!state.connections.whatsapp) {
    alerts.push("Sem credenciais do WhatsApp, o envio fica só simulado no histórico.");
  }
  document.querySelector("#alerts").innerHTML = alerts.map((text) => `<div class="alert">${text}</div>`).join("");

  const s = state.summary;
  document.querySelector("#stats").innerHTML = `
    <div class="stat"><span>A receber</span><strong>${money(s.pendingCents)}</strong></div>
    <div class="stat"><span>Pendentes</span><strong>${s.pendingCount}</strong></div>
    <div class="stat"><span>Vencem hoje</span><strong>${s.dueTodayCount}</strong></div>
    <div class="stat"><span>Em atraso</span><strong>${s.overdueCount}</strong></div>
  `;

  document.querySelector("#charges").innerHTML = state.charges.map((charge) => `
    <tr>
      <td>
        ${escapeHtml(charge.clientName)}
        <small>${escapeHtml(charge.phone)} · ${escapeHtml(charge.billingType || "Asaas")}</small>
      </td>
      <td>${escapeHtml(charge.amountLabel)}</td>
      <td>${dateBr(charge.dueDate)}</td>
      <td><span class="pill ${charge.status === "pago" ? "pago" : charge.label}">${labelOf(charge)}</span></td>
      <td>
        <div class="row-actions">
          <button data-send="${charge.id}" ${charge.status !== "pendente" ? "disabled" : ""}>WhatsApp</button>
          <button class="secondary" data-paid="${charge.id}" ${charge.status !== "pendente" ? "disabled" : ""}>Pago</button>
        </div>
      </td>
    </tr>
  `).join("") || `<tr><td colspan="5">Nenhuma cobrança na fila. Sincronize o Asaas.</td></tr>`;

  document.querySelector("#logs").innerHTML = state.logs.map((log) => `
    <li>
      <strong>${log.status}</strong> · ${log.kind} · ${new Date(log.createdAt).toLocaleString("pt-BR")}
      <small>${escapeHtml(log.error || log.preview)}</small>
    </li>
  `).join("") || "<li>Nenhum envio ainda.</li>";

  document.querySelector("#remindBeforeDays").value = state.settings.remindBeforeDays;
  document.querySelector("#overdueEveryDays").value = state.settings.overdueEveryDays;
  document.querySelector("#autoSendEnabled").checked = state.settings.autoSendEnabled;
  document.querySelector("#templateName").value = state.settings.templateName;
  document.querySelector("#messageText").value = state.settings.messageText;
}

function labelOf(charge) {
  if (charge.status === "pago") return "pago";
  if (charge.status === "cancelado") return "cancelado";
  if (charge.label === "atrasado") return "atrasada";
  if (charge.label === "hoje") return "vence hoje";
  return "a vencer";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function loadOverview() {
  state = await api("/api/overview");
  loginEl.classList.add("hidden");
  appEl.classList.remove("hidden");
  render();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify({ token: document.querySelector("#token").value }) });
    await loadOverview();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

syncBtn.addEventListener("click", async () => {
  syncBtn.disabled = true;
  try {
    await api("/api/sync", { method: "POST", body: "{}" });
    await loadOverview();
  } catch (error) {
    alert(error.message);
  } finally {
    syncBtn.disabled = false;
  }
});

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await api("/api/settings", {
    method: "PUT",
    body: JSON.stringify({
      remindBeforeDays: Number(document.querySelector("#remindBeforeDays").value),
      overdueEveryDays: Number(document.querySelector("#overdueEveryDays").value),
      autoSendEnabled: document.querySelector("#autoSendEnabled").checked,
      templateName: document.querySelector("#templateName").value,
      messageText: document.querySelector("#messageText").value,
    }),
  });
  await loadOverview();
});

document.querySelector("#charges").addEventListener("click", async (event) => {
  const sendId = event.target.dataset.send;
  const paidId = event.target.dataset.paid;
  try {
    if (sendId) await api(`/api/charges/${sendId}/send`, { method: "POST", body: "{}" });
    if (paidId) await api(`/api/charges/${paidId}/paid`, { method: "POST", body: "{}" });
    if (sendId || paidId) await loadOverview();
  } catch (error) {
    alert(error.message);
  }
});

loadOverview().catch(() => {
  loginEl.classList.remove("hidden");
  appEl.classList.add("hidden");
});
