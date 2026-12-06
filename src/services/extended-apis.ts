import type { AxiosInstance } from "axios";

// Files, Forms, Marketing Email, Workflows, and Conversations/Inbox APIs —
// rounding out coverage beyond the CRM object model.

// ── Files ────────────────────────────────────────────────────────────────────

export async function listFiles(c: AxiosInstance, limit = 20, after?: string) {
  return (await c.get("/files/v3/files", { params: { limit, after } })).data;
}

export async function getFile(c: AxiosInstance, fileId: string) {
  return (await c.get(`/files/v3/files/${fileId}`)).data;
}

export async function deleteFile(c: AxiosInstance, fileId: string) {
  await c.delete(`/files/v3/files/${fileId}`);
  return { success: true, deletedFileId: fileId };
}

export async function importFileFromUrl(
  c: AxiosInstance,
  url: string,
  fileName: string,
  folderPath?: string,
  access: "PUBLIC_INDEXABLE" | "PUBLIC_NOT_INDEXABLE" | "PRIVATE" = "PUBLIC_NOT_INDEXABLE"
) {
  return (await c.post("/files/v3/files/import-from-url/async", {
    url,
    fileName,
    folderPath,
    options: { access },
  })).data;
}

export async function getFileImportStatus(c: AxiosInstance, taskId: string) {
  return (await c.get(`/files/v3/files/import-from-url/async/tasks/${taskId}/status`)).data;
}

// ── Forms ────────────────────────────────────────────────────────────────────

export async function listForms(c: AxiosInstance, limit = 20, after?: string) {
  return (await c.get("/marketing/v3/forms", { params: { limit, after } })).data;
}

export async function getForm(c: AxiosInstance, formId: string) {
  return (await c.get(`/marketing/v3/forms/${formId}`)).data;
}

export async function listFormSubmissions(c: AxiosInstance, formGuid: string, limit = 50, after?: string) {
  return (await c.get(`/form-integrations/v1/submissions/forms/${formGuid}`, { params: { limit, after } })).data;
}

// ── Marketing Email ───────────────────────────────────────────────────────────

export async function listMarketingEmails(c: AxiosInstance, limit = 20, after?: string) {
  return (await c.get("/marketing/v3/emails", { params: { limit, after } })).data;
}

export async function getMarketingEmail(c: AxiosInstance, emailId: string) {
  return (await c.get(`/marketing/v3/emails/${emailId}`)).data;
}

export interface CreateMarketingEmailInput {
  name: string;
  subject?: string;
  fromName?: string;
  replyTo?: string;
  content?: Record<string, unknown>;
}

export async function createMarketingEmail(c: AxiosInstance, email: CreateMarketingEmailInput) {
  return (await c.post("/marketing/v3/emails", email)).data;
}

export async function updateMarketingEmail(c: AxiosInstance, emailId: string, fields: Record<string, unknown>) {
  return (await c.patch(`/marketing/v3/emails/${emailId}`, fields)).data;
}

export async function deleteMarketingEmail(c: AxiosInstance, emailId: string) {
  await c.delete(`/marketing/v3/emails/${emailId}`);
  return { success: true, deletedEmailId: emailId };
}

// ── Workflows ─────────────────────────────────────────────────────────────────

export async function listWorkflows(c: AxiosInstance) {
  return (await c.get("/automation/v3/workflows")).data;
}

export async function getWorkflow(c: AxiosInstance, workflowId: string) {
  return (await c.get(`/automation/v3/workflows/${workflowId}`)).data;
}

export async function enrollContactInWorkflow(c: AxiosInstance, workflowId: string, email: string) {
  await c.post(`/automation/v2/workflows/${workflowId}/enrollments/contacts/${encodeURIComponent(email)}`);
  return { success: true, workflowId, enrolledEmail: email };
}

export async function unenrollContactFromWorkflow(c: AxiosInstance, workflowId: string, email: string) {
  await c.delete(`/automation/v2/workflows/${workflowId}/enrollments/contacts/${encodeURIComponent(email)}`);
  return { success: true, workflowId, unenrolledEmail: email };
}

// ── Conversations / Inbox (read-only) ────────────────────────────────────────

export async function listConversationThreads(c: AxiosInstance, limit = 20, after?: string) {
  return (await c.get("/conversations/v3/conversations/threads", { params: { limit, after } })).data;
}

export async function getConversationThread(c: AxiosInstance, threadId: string) {
  return (await c.get(`/conversations/v3/conversations/threads/${threadId}`)).data;
}

export async function listThreadMessages(c: AxiosInstance, threadId: string, limit = 20, after?: string) {
  return (await c.get(`/conversations/v3/conversations/threads/${threadId}/messages`, { params: { limit, after } })).data;
}

export interface SendThreadMessageInput {
  text: string;
  richText?: string;
  senderActorId: string;
  channelId?: string;
  channelAccountId?: string;
  subject?: string;
}

export async function sendThreadMessage(c: AxiosInstance, threadId: string, msg: SendThreadMessageInput) {
  const body: Record<string, unknown> = {
    type: "MESSAGE",
    text: msg.text,
    senderActorId: msg.senderActorId,
  };
  if (msg.richText) body.richText = msg.richText;
  if (msg.subject) body.subject = msg.subject;
  if (msg.channelId) body.channelId = msg.channelId;
  if (msg.channelAccountId) body.channelAccountId = msg.channelAccountId;
  return (await c.post(`/conversations/v3/conversations/threads/${threadId}/messages`, body)).data;
}
