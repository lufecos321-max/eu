import "dotenv/config";
import { createAsaasClient } from "./asaas.ts";
import { loadConfig } from "./config.ts";
import { startScheduler } from "./scheduler.ts";
import { createServer } from "./server.ts";
import { createStore } from "./store.ts";
import { createWhatsAppClient } from "./whatsapp.ts";

const config = loadConfig();
const store = createStore(config.dataFile);
if (!config.asaasApiKey) {
  store.seedDemoIfEmpty();
}

const asaas = createAsaasClient(config);
const whatsapp = createWhatsAppClient(config);
const app = createServer({ config, store, asaas, whatsapp });

startScheduler({ store, asaas, whatsapp, timeZone: config.timeZone });

app.listen(config.port, () => {
  console.log(`Painel: http://localhost:${config.port}`);
  console.log(`Asaas: ${asaas.configured ? "conectado" : "modo demonstração"}`);
  console.log(`WhatsApp: ${whatsapp.configured ? "conectado" : "envio simulado"}`);
});
