import type Anthropic from "@anthropic-ai/sdk";
import type { AxiosInstance } from "axios";
import * as ext from "../services/extended-apis.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ToolInput = Record<string, any>;

const str = (description: string) => ({ type: "string", description });
const page = { limit: { type: "number", description: "1-100, default 20" }, after: str("Pagination cursor") };

const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): Anthropic.Tool => ({
  name,
  description,
  input_schema: { type: "object", properties, ...(required.length ? { required } : {}) } as Anthropic.Tool["input_schema"],
});

export const EXTENDED_API_TOOLS: Anthropic.Tool[] = [
  tool("hubspot_list_files", "List files stored in the HubSpot File Manager.", page),
  tool("hubspot_get_file", "Get a file's metadata (including its URL) by ID.", { fileId: str("File ID") }, ["fileId"]),
  tool("hubspot_delete_file", "Permanently delete a file from the File Manager.", { fileId: str("File ID") }, ["fileId"]),
  tool("hubspot_import_file_from_url", "Import a file into the HubSpot File Manager from a public URL. Returns a task ID — poll it with hubspot_get_file_import_status.", {
    url: str("Public URL of the file to import"), fileName: str("Destination file name"),
    folderPath: str("Destination folder path in the File Manager"),
    access: { type: "string", enum: ["PUBLIC_INDEXABLE", "PUBLIC_NOT_INDEXABLE", "PRIVATE"] },
  }, ["url", "fileName"]),
  tool("hubspot_get_file_import_status", "Check the status of an async file import started with hubspot_import_file_from_url.", { taskId: str("Import task ID") }, ["taskId"]),

  tool("hubspot_list_forms", "List marketing forms.", page),
  tool("hubspot_get_form", "Get a form's full definition including its fields.", { formId: str("Form ID") }, ["formId"]),
  tool("hubspot_list_form_submissions", "List submissions for a form by its GUID.", { formGuid: str("Form GUID"), limit: { type: "number" }, after: str("Cursor") }, ["formGuid"]),

  tool("hubspot_list_marketing_emails", "List marketing (single-send) emails.", page),
  tool("hubspot_get_marketing_email", "Get a marketing email's full definition.", { emailId: str("Email ID") }, ["emailId"]),
  tool("hubspot_create_marketing_email", "Create a new marketing email in draft state.", {
    name: str("Internal name"), subject: str("Subject line"), fromName: str("From name"), replyTo: str("Reply-to address"),
    content: { type: "object", description: "Email body content (HubL/HTML modules)" },
  }, ["name"]),
  tool("hubspot_update_marketing_email", "Update a marketing email's fields.", { emailId: str("Email ID"), fields: { type: "object" } }, ["emailId", "fields"]),
  tool("hubspot_delete_marketing_email", "Permanently delete a marketing email.", { emailId: str("Email ID") }, ["emailId"]),

  tool("hubspot_list_workflows", "List automation workflows."),
  tool("hubspot_get_workflow", "Get a workflow's full definition.", { workflowId: str("Workflow ID") }, ["workflowId"]),
  tool("hubspot_enroll_contact_in_workflow", "Manually enroll a contact (by email) in a workflow. The workflow must allow manual enrollment.", {
    workflowId: str("Workflow ID"), email: str("Contact email"),
  }, ["workflowId", "email"]),
  tool("hubspot_unenroll_contact_from_workflow", "Remove a contact (by email) from an active workflow.", {
    workflowId: str("Workflow ID"), email: str("Contact email"),
  }, ["workflowId", "email"]),

  tool("hubspot_list_conversation_threads", "List inbox conversation threads (read-only).", page),
  tool("hubspot_get_conversation_thread", "Get a single conversation thread's metadata (read-only).", { threadId: str("Thread ID") }, ["threadId"]),
  tool("hubspot_list_thread_messages", "List the messages in a conversation thread (read-only).", { threadId: str("Thread ID"), limit: { type: "number" }, after: str("Cursor") }, ["threadId"]),
  tool("hubspot_send_thread_message", "Send a message into an existing inbox conversation thread, replying as the given actor (a HubSpot user or bot — find valid actor IDs from existing messages via hubspot_list_thread_messages). Sends live to the thread's channel (email, chat widget, etc.) — confirm the target thread with the user before sending.", {
    threadId: str("Thread ID"), text: str("Plain-text message body"), richText: str("HTML-formatted message body, if the channel supports it"),
    senderActorId: str("Actor ID to send as, e.g. 'A-12345' for a HubSpot user. Look this up from existing thread messages."),
    channelId: str("Channel ID"), channelAccountId: str("Channel account ID"), subject: str("Subject line, for email-based threads"),
  }, ["threadId", "text", "senderActorId"]),
];

const NAMES = new Set(EXTENDED_API_TOOLS.map((t) => t.name));
export const isExtendedApiTool = (name: string) => NAMES.has(name);

export async function executeExtendedApiTool(c: AxiosInstance, name: string, i: ToolInput): Promise<unknown> {
  switch (name) {
    case "hubspot_list_files": return ext.listFiles(c, i.limit, i.after);
    case "hubspot_get_file": return ext.getFile(c, i.fileId);
    case "hubspot_delete_file": return ext.deleteFile(c, i.fileId);
    case "hubspot_import_file_from_url": return ext.importFileFromUrl(c, i.url, i.fileName, i.folderPath, i.access);
    case "hubspot_get_file_import_status": return ext.getFileImportStatus(c, i.taskId);

    case "hubspot_list_forms": return ext.listForms(c, i.limit, i.after);
    case "hubspot_get_form": return ext.getForm(c, i.formId);
    case "hubspot_list_form_submissions": return ext.listFormSubmissions(c, i.formGuid, i.limit, i.after);

    case "hubspot_list_marketing_emails": return ext.listMarketingEmails(c, i.limit, i.after);
    case "hubspot_get_marketing_email": return ext.getMarketingEmail(c, i.emailId);
    case "hubspot_create_marketing_email": return ext.createMarketingEmail(c, i as ext.CreateMarketingEmailInput);
    case "hubspot_update_marketing_email": return ext.updateMarketingEmail(c, i.emailId, i.fields);
    case "hubspot_delete_marketing_email": return ext.deleteMarketingEmail(c, i.emailId);

    case "hubspot_list_workflows": return ext.listWorkflows(c);
    case "hubspot_get_workflow": return ext.getWorkflow(c, i.workflowId);
    case "hubspot_enroll_contact_in_workflow": return ext.enrollContactInWorkflow(c, i.workflowId, i.email);
    case "hubspot_unenroll_contact_from_workflow": return ext.unenrollContactFromWorkflow(c, i.workflowId, i.email);

    case "hubspot_list_conversation_threads": return ext.listConversationThreads(c, i.limit, i.after);
    case "hubspot_get_conversation_thread": return ext.getConversationThread(c, i.threadId);
    case "hubspot_list_thread_messages": return ext.listThreadMessages(c, i.threadId, i.limit, i.after);
    case "hubspot_send_thread_message": {
      const { threadId, ...msg } = i;
      return ext.sendThreadMessage(c, threadId, msg as ext.SendThreadMessageInput);
    }

    default: throw new Error(`Unknown tool: ${name}`);
  }
}
