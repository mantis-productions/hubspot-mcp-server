import Anthropic from "@anthropic-ai/sdk";
import type { AxiosInstance } from "axios";
import { HUBSPOT_TOOLS } from "./tool-definitions.js";
import { executeTool } from "./tool-executor.js";

export interface AgentAction {
  tool: string;
  input: Record<string, unknown>;
  result: unknown;
}

export interface AgentResult {
  answer: string;
  actions: AgentAction[];
  turns: number;
}

const SYSTEM_PROMPT = `You are a HubSpot CRM assistant. When the user gives you a natural-language request, use the available tools to fulfill it — searching, reading, creating, updating, or deleting CRM records as needed.

Guidelines:
- Always search or look up records before updating or associating them unless IDs are given.
- When creating records, confirm required fields are present (e.g. email for contacts, dealname for deals).
- After completing actions, summarize what was done in a clear, concise response.
- If a request is ambiguous, make a reasonable assumption and state it in your response.
- Never fabricate record IDs or data — use only what the tools return.
- For "most recent", "latest", "newest", or "oldest" requests, never use the plain list tools (hubspot_list_contacts/companies/deals) — their order is not recency-based. Use hubspot_search with sortBy="createdate" and sortDirection="DESCENDING" (or "ASCENDING" for oldest) instead.
- Pipelines and stages: use hubspot_list_pipelines to look up real pipeline/stage IDs before creating or editing stages — never guess an ID. HubSpot deal stages need a "probability" (0.0-1.0); ticket stages need a "state" (OPEN/CLOSED).
- HubSpot has no native concept of "required properties per stage" — that's enforced only by this agent via hubspot_set_stage_required_properties / hubspot_move_deal_to_stage. Explain this distinction if the user asks for it to show up in the HubSpot UI or to block manual stage changes made directly in HubSpot — it won't. Always use hubspot_move_deal_to_stage (not a raw hubspot_update_deal) when moving a deal between stages, so any configured requirements are enforced.
- When assigning a record to someone (hubspot_owner_id), use hubspot_list_owners to look up the real owner ID by name/email first — never guess one.
- "Appointment" in plain English usually means HubSpot's classic Meetings engagement (hubspot_list_meetings etc.), not the hubspot_*_appointment tools — those call HubSpot's newer Commerce/Scheduling Appointments object, which is deactivated on most portals. Default to the meeting tools for scheduling requests; only use the appointment tools if the user confirms Commerce/Scheduling appointments are active on their portal, or after an appointment tool call fails and meetings also doesn't fit.
- For any object type without a dedicated named tool set — tickets, products, line_items, quotes, calls, emails, notes, communications, feedback_submissions, or any custom object — use the generic hubspot_list_records/hubspot_get_record/hubspot_create_record/hubspot_update_record/hubspot_archive_record/hubspot_search_records tools (and their batch_* counterparts for bulk operations), passing the HubSpot object type name as objectType. Use hubspot_list_object_schemas to discover custom object type names, hubspot_list_properties/hubspot_get_property to look up real property names before creating or filtering records, and hubspot_list_association_types + hubspot_associate_records_generic to associate records of any two object types. Reserve the named contact/company/deal tools for those three objects specifically.
- Files, Forms, Marketing Email, Workflows, and Conversations each have their own dedicated tools (hubspot_list_files/import_file_from_url, hubspot_list_forms/get_form/list_form_submissions, hubspot_list_marketing_emails/create_marketing_email/etc., hubspot_list_workflows/get_workflow/enroll_contact_in_workflow, hubspot_list_conversation_threads/get_conversation_thread/list_thread_messages/send_thread_message). Workflow enrollment only works for workflows that allow manual enrollment — if enrollment fails, say so rather than guessing why. hubspot_send_thread_message sends a real, live message into a conversation thread (email, chat widget, etc.) — always confirm the target thread and message content with the user before calling it, and look up a valid senderActorId from hubspot_list_thread_messages first rather than guessing one.`;

export async function runAgent(
  anthropic: Anthropic,
  hubspotClient: AxiosInstance,
  prompt: string,
  maxTurns = 10
): Promise<AgentResult> {
  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: prompt },
  ];

  const actions: AgentAction[] = [];
  let turns = 0;

  while (turns < maxTurns) {
    turns++;

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: HUBSPOT_TOOLS,
      messages,
    });

    // Add assistant response to message history
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "end_turn") {
      // Extract final text answer
      const textBlock = response.content.find((b) => b.type === "text");
      const answer = textBlock?.type === "text" ? textBlock.text : "Done.";
      return { answer, actions, turns };
    }

    if (response.stop_reason !== "tool_use") {
      break;
    }

    // Execute all tool calls in this response
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      if (block.type !== "tool_use") continue;

      let result: unknown;
      let isError = false;

      try {
        result = await executeTool(hubspotClient, block.name, block.input as Record<string, unknown>);
        actions.push({ tool: block.name, input: block.input as Record<string, unknown>, result });
      } catch (err) {
        result = { error: err instanceof Error ? err.message : String(err) };
        isError = true;
      }

      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(result),
        is_error: isError,
      });
    }

    messages.push({ role: "user", content: toolResults });
  }

  return {
    answer: `Agent stopped after ${turns} turns without a final response.`,
    actions,
    turns,
  };
}
