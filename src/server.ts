import { createReadStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import {
  isCanceledAsaasEvent,
  isPaidAsaasEvent,
  isUpsertAsaasEvent,
  parseAsaasWebhook,
  type AsaasClient,
} from "./asaas.ts";
import { describeCharge, summarizeCharges } from "./charges.ts";
import type { AppConfig } from "./config.ts";
import { isAsaasConfigured, isWhatsAppConfigured } from "./config.ts";
import { todayInTimeZone } from "./dates.ts";
import { formatBrlCurrency } from "./money.ts";
import { formatBrPhone, normalizeBrPhone } from "./phone.ts";
import { runDailyCycle } from "./scheduler.ts";
import { sendChargeMessage } from "./sender.ts";
import type { Store } from "./store.ts";
import { upsertPayment } from "./sync.ts";
import { incomingTextAndFrom, interpretInbound, type WhatsAppClient } from "./whatsapp.ts";

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "public");

export function createServer(options: {
  config: AppConfig;
  store: Store;
  asaas: AsaasClient;
  whatsapp: WhatsAppClient;
}) {
  const { config, store, asaas, whatsapp } = options;
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/webhook/whatsapp", (req, res) => {
    const mode = String(req.query["hub.mode"] || "");
    const token = String(req.query["hub.verify_token"] || "");
    const challenge = String(req.query["hub.challenge"] || "");
    if (mode === "subscribe" && token === config.webhookVerifyToken) {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  app.post("/webhook/whatsapp", (req, res) => {
    const inbound = incomingTextAndFrom(req.body);
    if (inbound) {
      const phone = normalizeBrPhoneSafe(inbound.from);
      const intent = interpretInbound(inbound.text);
      if (phone && intent === "pago") {
        const charge = store.latestPendingByPhone(phone);
        if (charge) store.markPaid(charge.id);
      }
      if (phone && intent === "sair") {
        store.optOutClientByPhone(phone);
      }
    }
    res.sendStatus(200);
  });

  app.post("/webhook/asaas", async (req, res) => {
    if (config.asaasWebhookToken) {
      const received = String(req.header("asaas-access-token") || "");
      if (received !== config.asaasWebhookToken) {
        res.sendStatus(401);
        return;
      }
    }

    const parsed = parseAsaasWebhook(req.body);
    if (!parsed?.payment) {
      res.json({ received: true });
      return;
    }

    try {
      if (isPaidAsaasEvent(parsed.event)) {
        const paid = store.markPaidByAsaasId(parsed.payment.id);
        if (!paid && asaas.configured && parsed.payment.customer) {
          await upsertPayment(store, asaas, { ...parsed.payment, status: "RECEIVED" }, new Map());
        }
      } else if (isCanceledAsaasEvent(parsed.event)) {
        store.cancelByAsaasId(parsed.payment.id);
      } else if (isUpsertAsaasEvent(parsed.event) && asaas.configured) {
        await upsertPayment(store, asaas, parsed.payment, new Map());
      }
    } catch (error) {
      console.error("Webhook Asaas:", error);
    }

    res.json({ received: true });
  });

  app.post("/api/login", (req, res) => {
    const token = String(req.body?.token || "");
    if (token !== config.dashboardToken) {
      res.status(401).json({ error: "Senha do painel incorreta." });
      return;
    }
    res.cookie("dashboard_token", token, { httpOnly: true, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
    res.json({ ok: true });
  });

  app.use("/api", requireDashboard(config.dashboardToken));

  app.get("/api/overview", (_req, res) => {
    const today = todayInTimeZone(config.timeZone);
    const charges = store.listCharges().map((charge) => {
      const client = store.getClient(charge.clientId);
      return {
        ...charge,
        ...describeCharge(charge, today),
        clientName: client?.name ?? "Cliente",
        phone: client?.phone ? formatBrPhone(client.phone) : "sem celular",
        amountLabel: formatBrlCurrency(charge.amountCents),
      };
    });

    res.json({
      today,
      summary: summarizeCharges(store.listCharges(), today),
      settings: store.settings(),
      connections: {
        asaas: isAsaasConfigured(config),
        whatsapp: isWhatsAppConfigured(config),
        asaasBaseUrl: config.asaasBaseUrl,
      },
      charges,
      logs: store.listLogs(),
    });
  });

  app.put("/api/settings", (req, res) => {
    const body = req.body as Record<string, unknown>;
    const settings = store.updateSettings({
      templateName: optionalString(body.templateName),
      templateLanguage: optionalString(body.templateLanguage),
      messageText: optionalString(body.messageText),
      remindBeforeDays: optionalNumber(body.remindBeforeDays),
      overdueEveryDays: optionalNumber(body.overdueEveryDays),
      autoSendEnabled: typeof body.autoSendEnabled === "boolean" ? body.autoSendEnabled : undefined,
    });
    res.json(settings);
  });

  app.post("/api/sync", async (_req, res, next) => {
    try {
      const result = await runDailyCycle({
        store,
        asaas,
        whatsapp,
        timeZone: config.timeZone,
        sleepMs: 400,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/charges/:id/send", async (req, res, next) => {
    try {
      const result = await sendChargeMessage(store, whatsapp, req.params.id, "manual", config.timeZone);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/charges/:id/paid", (req, res, next) => {
    try {
      res.json(store.markPaid(req.params.id));
    } catch (error) {
      next(error);
    }
  });

  app.get("/", (_req, res) => {
    res.sendFile(join(publicDir, "index.html"));
  });

  app.get("/app.js", (_req, res) => {
    res.type("js");
    createReadStream(join(publicDir, "app.js")).pipe(res);
  });

  app.get("/styles.css", (_req, res) => {
    res.type("css");
    createReadStream(join(publicDir, "styles.css")).pipe(res);
  });

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({ error: error.message || "Erro inesperado." });
  });

  return app;
}

function requireDashboard(expected: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = String(req.header("authorization") || "").replace(/^Bearer\s+/i, "");
    const cookie = readCookie(req.header("cookie") || "", "dashboard_token");
    if (header === expected || cookie === expected) {
      next();
      return;
    }
    res.status(401).json({ error: "Faça login no painel." });
  };
}

function readCookie(header: string, name: string): string {
  const match = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return undefined;
}

function normalizeBrPhoneSafe(value: string): string | null {
  try {
    return normalizeBrPhone(value);
  } catch {
    return null;
  }
}
