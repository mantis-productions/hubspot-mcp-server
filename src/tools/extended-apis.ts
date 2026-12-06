import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AxiosInstance } from "axios";
import { z } from "zod";
import { truncate } from "../services/hubspot-client.js";
import * as ext from "../services/extended-apis.js";
import { CHARACTER_LIMIT } from "../constants.js";

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const UPDATE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const DELETE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };

const respond = (data: unknown) => {
  const out = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : { result: data };
  return {
    content: [{ type: "text" as const, text: truncate(JSON.stringify(out, null, 2), CHARACTER_LIMIT) }],
    structuredContent: out,
  };
};

const page = { limit: z.number().int().min(1).max(100).default(20), after: z.string().optional() };

export function registerExtendedApiTools(server: McpServer, client: AxiosInstance): void {
  // ── Files ──────────────────────────────────────────────────────────────────

  server.registerTool("hubspot_list_files", {
    title: "List HubSpot Files",
    description: "List files stored in the HubSpot File Manager.",
    inputSchema: z.object(page).strict(),
    annotations: READ,
  }, async ({ limit, after }) => respond(await ext.listFiles(client, limit, after)));

  server.registerTool("hubspot_get_file", {
    title: "Get HubSpot File",
    description: "Get a file's metadata (including its URL) by ID.",
    inputSchema: z.object({ fileId: z.string() }).strict(),
    annotations: READ,
  }, async ({ fileId }) => respond(await ext.getFile(client, fileId)));

  server.registerTool("hubspot_delete_file", {
    title: "Delete HubSpot File",
    description: "Permanently delete a file from the File Manager.",
    inputSchema: z.object({ fileId: z.string() }).strict(),
    annotations: DELETE,
  }, async ({ fileId }) => respond(await ext.deleteFile(client, fileId)));

  server.registerTool("hubspot_import_file_from_url", {
    title: "Import File Into HubSpot From URL",
    description: "Import a file (image, PDF, etc.) into the HubSpot File Manager from a public URL. Returns a task ID — poll it with hubspot_get_file_import_status.",
    inputSchema: z.object({
      url: z.string().describe("Public URL of the file to import"),
      fileName: z.string(),
      folderPath: z.string().optional().describe("Destination folder path in the File Manager"),
      access: z.enum(["PUBLIC_INDEXABLE", "PUBLIC_NOT_INDEXABLE", "PRIVATE"]).default("PUBLIC_NOT_INDEXABLE"),
    }).strict(),
    annotations: WRITE,
  }, async ({ url, fileName, folderPath, access }) => respond(await ext.importFileFromUrl(client, url, fileName, folderPath, access)));

  server.registerTool("hubspot_get_file_import_status", {
    title: "Get HubSpot File Import Status",
    description: "Check the status of an async file import started with hubspot_import_file_from_url.",
    inputSchema: z.object({ taskId: z.string() }).strict(),
    annotations: READ,
  }, async ({ taskId }) => respond(await ext.getFileImportStatus(client, taskId)));

  // ── Forms ──────────────────────────────────────────────────────────────────

  server.registerTool("hubspot_list_forms", {
    title: "List HubSpot Forms",
    description: "List marketing forms.",
    inputSchema: z.object(page).strict(),
    annotations: READ,
  }, async ({ limit, after }) => respond(await ext.listForms(client, limit, after)));

  server.registerTool("hubspot_get_form", {
    title: "Get HubSpot Form",
    description: "Get a form's full definition including its fields.",
    inputSchema: z.object({ formId: z.string() }).strict(),
    annotations: READ,
  }, async ({ formId }) => respond(await ext.getForm(client, formId)));

  server.registerTool("hubspot_list_form_submissions", {
    title: "List HubSpot Form Submissions",
    description: "List submissions for a form by its GUID.",
    inputSchema: z.object({ formGuid: z.string(), limit: z.number().int().min(1).max(200).default(50), after: z.string().optional() }).strict(),
    annotations: READ,
  }, async ({ formGuid, limit, after }) => respond(await ext.listFormSubmissions(client, formGuid, limit, after)));

  // ── Marketing Email ────────────────────────────────────────────────────────

  server.registerTool("hubspot_list_marketing_emails", {
    title: "List HubSpot Marketing Emails",
    description: "List marketing (single-send) emails.",
    inputSchema: z.object(page).strict(),
    annotations: READ,
  }, async ({ limit, after }) => respond(await ext.listMarketingEmails(client, limit, after)));

  server.registerTool("hubspot_get_marketing_email", {
    title: "Get HubSpot Marketing Email",
    description: "Get a marketing email's full definition.",
    inputSchema: z.object({ emailId: z.string() }).strict(),
    annotations: READ,
  }, async ({ emailId }) => respond(await ext.getMarketingEmail(client, emailId)));

  server.registerTool("hubspot_create_marketing_email", {
    title: "Create HubSpot Marketing Email",
    description: "Create a new marketing email in draft state.",
    inputSchema: z.object({
      name: z.string(),
      subject: z.string().optional(),
      fromName: z.string().optional(),
      replyTo: z.string().optional(),
      content: z.record(z.unknown()).optional(),
    }).strict(),
    annotations: WRITE,
  }, async (email) => respond(await ext.createMarketingEmail(client, email)));

  server.registerTool("hubspot_update_marketing_email", {
    title: "Update HubSpot Marketing Email",
    description: "Update a marketing email's fields.",
    inputSchema: z.object({ emailId: z.string(), fields: z.record(z.unknown()) }).strict(),
    annotations: UPDATE,
  }, async ({ emailId, fields }) => respond(await ext.updateMarketingEmail(client, emailId, fields)));

  server.registerTool("hubspot_delete_marketing_email", {
    title: "Delete HubSpot Marketing Email",
    description: "Permanently delete a marketing email.",
    inputSchema: z.object({ emailId: z.string() }).strict(),
    annotations: DELETE,
  }, async ({ emailId }) => respond(await ext.deleteMarketingEmail(client, emailId)));

  // ── Workflows ──────────────────────────────────────────────────────────────

  server.registerTool("hubspot_list_workflows", {
    title: "List HubSpot Workflows",
    description: "List automation workflows.",
    inputSchema: z.object({}).strict(),
    annotations: READ,
  }, async () => respond(await ext.listWorkflows(client)));

  server.registerTool("hubspot_get_workflow", {
    title: "Get HubSpot Workflow",
    description: "Get a workflow's full definition.",
    inputSchema: z.object({ workflowId: z.string() }).strict(),
    annotations: READ,
  }, async ({ workflowId }) => respond(await ext.getWorkflow(client, workflowId)));

  server.registerTool("hubspot_enroll_contact_in_workflow", {
    title: "Enroll Contact In HubSpot Workflow",
    description: "Manually enroll a contact (by email) in a workflow. The workflow must allow manual enrollment.",
    inputSchema: z.object({ workflowId: z.string(), email: z.string() }).strict(),
    annotations: UPDATE,
  }, async ({ workflowId, email }) => respond(await ext.enrollContactInWorkflow(client, workflowId, email)));

  server.registerTool("hubspot_unenroll_contact_from_workflow", {
    title: "Unenroll Contact From HubSpot Workflow",
    description: "Remove a contact (by email) from an active workflow.",
    inputSchema: z.object({ workflowId: z.string(), email: z.string() }).strict(),
    annotations: UPDATE,
  }, async ({ workflowId, email }) => respond(await ext.unenrollContactFromWorkflow(client, workflowId, email)));

  // ── Conversations / Inbox (read-only) ─────────────────────────────────────

  server.registerTool("hubspot_list_conversation_threads", {
    title: "List HubSpot Conversation Threads",
    description: "List inbox conversation threads (read-only).",
    inputSchema: z.object(page).strict(),
    annotations: READ,
  }, async ({ limit, after }) => respond(await ext.listConversationThreads(client, limit, after)));

  server.registerTool("hubspot_get_conversation_thread", {
    title: "Get HubSpot Conversation Thread",
    description: "Get a single conversation thread's metadata (read-only).",
    inputSchema: z.object({ threadId: z.string() }).strict(),
    annotations: READ,
  }, async ({ threadId }) => respond(await ext.getConversationThread(client, threadId)));

  server.registerTool("hubspot_list_thread_messages", {
    title: "List HubSpot Thread Messages",
    description: "List the messages in a conversation thread (read-only).",
    inputSchema: z.object({ threadId: z.string(), limit: z.number().int().min(1).max(100).default(20), after: z.string().optional() }).strict(),
    annotations: READ,
  }, async ({ threadId, limit, after }) => respond(await ext.listThreadMessages(client, threadId, limit, after)));

  server.registerTool("hubspot_send_thread_message", {
    title: "Send HubSpot Conversation Message",
    description: "Send a message into an existing inbox conversation thread, replying as the given actor (a HubSpot user or bot — find valid actor IDs from existing messages via hubspot_list_thread_messages). Sends live to the thread's channel (email, chat widget, etc.) — confirm the target thread with the user first.",
    inputSchema: z.object({
      threadId: z.string(),
      text: z.string().describe("Plain-text message body"),
      richText: z.string().optional().describe("HTML-formatted message body, if the channel supports it"),
      senderActorId: z.string().describe("Actor ID to send as, e.g. 'A-12345' for a HubSpot user. Look this up from existing thread messages."),
      channelId: z.string().optional(),
      channelAccountId: z.string().optional(),
      subject: z.string().optional().describe("Subject line, for email-based threads"),
    }).strict(),
    annotations: WRITE,
  }, async ({ threadId, ...msg }) => respond(await ext.sendThreadMessage(client, threadId, msg)));
}
