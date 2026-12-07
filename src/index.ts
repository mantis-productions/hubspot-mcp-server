import path from "path";
import { fileURLToPath } from "url";
import Anthropic from "@anthropic-ai/sdk";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import type { Request, Response, NextFunction } from "express";

import { createHubSpotClient } from "./services/hubspot-client.js";
import { registerContactTools } from "./tools/contacts.js";
import { registerCompanyTools } from "./tools/companies.js";
import { registerDealTools } from "./tools/deals.js";
import { registerSearchTools } from "./tools/search.js";
import { registerCmsTools } from "./tools/cms.js";
import { registerCrmExtraTools } from "./tools/crm-extras.js";
import { registerCrmGenericTools } from "./tools/crm-generic.js";
import { registerExtendedApiTools } from "./tools/extended-apis.js";
import { runAgent } from "./agents/hubspot-agent.js";

// ── Bootstrap ─────────────────────────────────────────────────────────────────

// ── Multi-portal token resolution ────────────────────────────────────────────
//
// HUBSPOT_PORTALS holds a JSON map of portal name -> private app access token,
// e.g. {"acme":"pat-na1-...","kitchenmart":"pat-na2-..."}. HUBSPOT_ACCESS_TOKEN
// (legacy, single-portal) is still honored as the "default" portal when set.
// Callers pick a portal per-request via the X-HubSpot-Portal header or a
// ?portal= query param; omitting it uses HUBSPOT_DEFAULT_PORTAL, or "default"
// when only the legacy single-token setup is configured.

function loadPortalMap(): Record<string, string> {
  const portals: Record<string, string> = {};
  const legacyToken = process.env.HUBSPOT_ACCESS_TOKEN;
  if (legacyToken) portals.default = legacyToken;

  const portalsJson = process.env.HUBSPOT_PORTALS;
  if (portalsJson) {
    try {
      const parsed = JSON.parse(portalsJson) as Record<string, string>;
      Object.assign(portals, parsed);
    } catch {
      throw new Error("HUBSPOT_PORTALS environment variable is set but is not valid JSON. Expected: {\"portalName\":\"accessToken\", ...}");
    }
  }

  if (Object.keys(portals).length === 0) {
    throw new Error(
      "No HubSpot portals configured. Set HUBSPOT_ACCESS_TOKEN (single portal) and/or " +
      "HUBSPOT_PORTALS (JSON map of portal name -> access token) for multiple portals.\n" +
      "Create a Private App per portal in HubSpot: Settings → Integrations → Private Apps"
    );
  }
  return portals;
}

const PORTALS = loadPortalMap();
const DEFAULT_PORTAL = process.env.HUBSPOT_DEFAULT_PORTAL ?? (PORTALS.default ? "default" : Object.keys(PORTALS)[0]);

function resolvePortalName(req: Request): string {
  const header = req.headers["x-hubspot-portal"];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  const fromQuery = typeof req.query.portal === "string" ? req.query.portal : undefined;
  return fromHeader || fromQuery || DEFAULT_PORTAL;
}

function getHubSpotToken(portalName: string): string {
  const token = PORTALS[portalName];
  if (!token) {
    const known = Object.keys(PORTALS).join(", ") || "(none configured)";
    throw new Error(`Unknown HubSpot portal "${portalName}". Configured portals: ${known}`);
  }
  return token;
}

function getAnthropicClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY environment variable is required for agent endpoints.");
  }
  return new Anthropic({ apiKey });
}

function buildServer(accessToken: string): McpServer {
  const client = createHubSpotClient(accessToken);

  const server = new McpServer({
    name: "hubspot-mcp-server",
    version: "1.0.0",
  });

  registerContactTools(server, client);
  registerCompanyTools(server, client);
  registerDealTools(server, client);
  registerSearchTools(server, client);
  registerCmsTools(server, client);
  registerCrmExtraTools(server, client);
  registerCrmGenericTools(server, client);
  registerExtendedApiTools(server, client);

  return server;
}

// ── Auth middleware ───────────────────────────────────────────────────────────

function requireBearerToken(req: Request, res: Response, next: NextFunction): void {
  const apiKey = process.env.MCP_API_KEY;
  if (!apiKey) {
    next();
    return;
  }

  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Unauthorized",
      message: "Missing Authorization: Bearer <token> header",
    });
    return;
  }

  const token = authHeader.slice(7);
  if (token !== apiKey) {
    res.status(403).json({
      error: "Forbidden",
      message: "Invalid API key",
    });
    return;
  }

  next();
}

// ── HTTP server (always — stdio removed) ─────────────────────────────────────

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", server: "hubspot-mcp-server", version: "1.0.0" });
});

app.get("/portals", requireBearerToken, (_req: Request, res: Response) => {
  res.json({ portals: Object.keys(PORTALS), defaultPortal: DEFAULT_PORTAL });
});

app.post("/mcp", requireBearerToken, async (req: Request, res: Response) => {
  try {
    const portalName = resolvePortalName(req);
    const server = buildServer(getHubSpotToken(portalName));
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => transport.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: "Bad Request", message });
  }
});

// ── Agent endpoint ────────────────────────────────────────────────────────────

app.post("/agent", requireBearerToken, async (req: Request, res: Response) => {
  const { prompt, max_turns } = req.body as { prompt?: string; max_turns?: number };

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    res.status(400).json({ error: "Bad Request", message: "prompt (string) is required" });
    return;
  }

  try {
    const portalName = resolvePortalName(req);
    const anthropic = getAnthropicClient();
    const hubspotClient = createHubSpotClient(getHubSpotToken(portalName));
    const result = await runAgent(anthropic, hubspotClient, prompt.trim(), max_turns);
    res.json({ portal: portalName, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: "Agent error", message });
  }
});

const port = parseInt(process.env.PORT ?? "3000", 10);
app.listen(port, () => {
  console.log(`HubSpot MCP server running on port ${port}`);
  console.log(`MCP endpoint: http://localhost:${port}/mcp`);
  console.log(`Auth: ${process.env.MCP_API_KEY ? "ENABLED" : "WARNING: MCP_API_KEY not set"}`);
  console.log(`Portals configured: ${Object.keys(PORTALS).join(", ")} (default: ${DEFAULT_PORTAL})`);
});
