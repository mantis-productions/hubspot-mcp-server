import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AxiosInstance } from "axios";
import { z } from "zod";
import { truncate } from "../services/hubspot-client.js";
import * as g from "../services/crm-generic.js";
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

const ObjectType = z.string().describe(
  "Any HubSpot object type: a standard object (contacts, companies, deals, tickets, products, line_items, quotes, calls, emails, notes, communications, feedback_submissions, tasks, meetings, ...) or a custom object's fully-qualified name (p<portalId>_<name>) or object type ID (e.g. 2-12345). Use hubspot_list_object_schemas to discover custom object type names."
);
const Props = z.record(z.union([z.string(), z.number(), z.boolean()]));
const Assoc = z.array(z.object({ toObjectType: z.string(), toObjectId: z.string() })).optional();

export function registerCrmGenericTools(server: McpServer, client: AxiosInstance): void {
  // ── Generic records ────────────────────────────────────────────────────────

  server.registerTool("hubspot_list_records", {
    title: "List HubSpot Records (any object type)",
    description: "List records of any CRM object type — standard (tickets, products, line_items, quotes, calls, emails, notes, communications, feedback_submissions, ...) or custom. Use the named contact/company/deal tools for those three; use this for everything else.",
    inputSchema: z.object({
      objectType: ObjectType,
      limit: z.number().int().min(1).max(100).default(20),
      after: z.string().optional(),
      properties: z.array(z.string()).optional().describe("Property names to include; omit for default set"),
    }).strict(),
    annotations: READ,
  }, async ({ objectType, limit, after, properties }) => respond(await g.listRecords(client, objectType, limit, after, properties)));

  server.registerTool("hubspot_get_record", {
    title: "Get HubSpot Record (any object type)",
    description: "Get a single record of any CRM object type by ID.",
    inputSchema: z.object({
      objectType: ObjectType,
      recordId: z.string(),
      properties: z.array(z.string()).optional(),
    }).strict(),
    annotations: READ,
  }, async ({ objectType, recordId, properties }) => respond(await g.getRecord(client, objectType, recordId, properties)));

  server.registerTool("hubspot_create_record", {
    title: "Create HubSpot Record (any object type)",
    description: "Create a record of any CRM object type, optionally associated with other records.",
    inputSchema: z.object({
      objectType: ObjectType,
      properties: Props,
      associations: Assoc,
    }).strict(),
    annotations: WRITE,
  }, async ({ objectType, properties, associations }) => respond(await g.createRecord(client, objectType, properties, associations)));

  server.registerTool("hubspot_update_record", {
    title: "Update HubSpot Record (any object type)",
    description: "Update properties on a record of any CRM object type.",
    inputSchema: z.object({ objectType: ObjectType, recordId: z.string(), properties: Props }).strict(),
    annotations: UPDATE,
  }, async ({ objectType, recordId, properties }) => respond(await g.updateRecord(client, objectType, recordId, properties)));

  server.registerTool("hubspot_archive_record", {
    title: "Archive HubSpot Record (any object type)",
    description: "Archive (soft-delete) a record of any CRM object type.",
    inputSchema: z.object({ objectType: ObjectType, recordId: z.string() }).strict(),
    annotations: DELETE,
  }, async ({ objectType, recordId }) => respond(await g.archiveRecord(client, objectType, recordId)));

  server.registerTool("hubspot_search_records", {
    title: "Search HubSpot Records (any object type)",
    description: "Search records of any CRM object type with full-text query and/or property filters. Generalizes hubspot_search beyond contacts/companies/deals.",
    inputSchema: z.object({
      objectType: ObjectType,
      query: z.string().optional(),
      filters: z.array(z.object({
        propertyName: z.string(),
        operator: z.enum(["EQ", "NEQ", "LT", "LTE", "GT", "GTE", "BETWEEN", "IN", "NOT_IN", "HAS_PROPERTY", "NOT_HAS_PROPERTY", "CONTAINS_TOKEN", "NOT_CONTAINS_TOKEN"]),
        value: z.string().optional(),
        values: z.array(z.string()).optional(),
      })).optional(),
      properties: z.array(z.string()).optional(),
      sortBy: z.string().optional(),
      sortDirection: z.enum(["ASCENDING", "DESCENDING"]).optional(),
      limit: z.number().int().min(1).max(200).default(20),
      after: z.string().optional(),
    }).strict(),
    annotations: READ,
  }, async ({ objectType, ...req }) => respond(await g.searchRecords(client, objectType, req)));

  // ── Batch ───────────────────────────────────────────────────────────────────

  server.registerTool("hubspot_batch_create_records", {
    title: "Batch Create HubSpot Records",
    description: "Create up to 100 records of the same object type in one call.",
    inputSchema: z.object({
      objectType: ObjectType,
      inputs: z.array(z.object({ properties: Props })).min(1).max(100),
    }).strict(),
    annotations: WRITE,
  }, async ({ objectType, inputs }) => respond(await g.batchCreateRecords(client, objectType, inputs)));

  server.registerTool("hubspot_batch_read_records", {
    title: "Batch Read HubSpot Records",
    description: "Read up to 100 records of the same object type by ID in one call.",
    inputSchema: z.object({
      objectType: ObjectType,
      ids: z.array(z.string()).min(1).max(100),
      properties: z.array(z.string()).optional(),
    }).strict(),
    annotations: READ,
  }, async ({ objectType, ids, properties }) => respond(await g.batchReadRecords(client, objectType, ids, properties)));

  server.registerTool("hubspot_batch_update_records", {
    title: "Batch Update HubSpot Records",
    description: "Update up to 100 records of the same object type in one call.",
    inputSchema: z.object({
      objectType: ObjectType,
      inputs: z.array(z.object({ id: z.string(), properties: Props })).min(1).max(100),
    }).strict(),
    annotations: UPDATE,
  }, async ({ objectType, inputs }) => respond(await g.batchUpdateRecords(client, objectType, inputs)));

  server.registerTool("hubspot_batch_archive_records", {
    title: "Batch Archive HubSpot Records",
    description: "Archive up to 100 records of the same object type in one call.",
    inputSchema: z.object({ objectType: ObjectType, ids: z.array(z.string()).min(1).max(100) }).strict(),
    annotations: DELETE,
  }, async ({ objectType, ids }) => respond(await g.batchArchiveRecords(client, objectType, ids)));

  // ── Custom object schemas ─────────────────────────────────────────────────

  server.registerTool("hubspot_list_object_schemas", {
    title: "List HubSpot Custom Object Schemas",
    description: "List all custom object type definitions in this portal (not standard objects like contacts/deals).",
    inputSchema: z.object({}).strict(),
    annotations: READ,
  }, async () => respond(await g.listObjectSchemas(client)));

  server.registerTool("hubspot_get_object_schema", {
    title: "Get HubSpot Object Schema",
    description: "Get a custom object type's full schema: properties, associations, labels.",
    inputSchema: z.object({ objectType: ObjectType }).strict(),
    annotations: READ,
  }, async ({ objectType }) => respond(await g.getObjectSchema(client, objectType)));

  server.registerTool("hubspot_create_object_schema", {
    title: "Create HubSpot Custom Object Type",
    description: "Create a brand-new custom object type with its initial properties. This is a structural/admin change — confirm with the user before calling.",
    inputSchema: z.object({
      name: z.string().describe("Internal name, lowercase, e.g. 'car'"),
      labels: z.object({ singular: z.string(), plural: z.string() }),
      primaryDisplayProperty: z.string().describe("Internal name of the property shown as the record's title"),
      secondaryDisplayProperties: z.array(z.string()).optional(),
      searchableProperties: z.array(z.string()).optional(),
      requiredProperties: z.array(z.string()).optional(),
      properties: z.array(z.object({
        name: z.string(),
        label: z.string(),
        type: z.string(),
        fieldType: z.string(),
        groupName: z.string().optional(),
        options: z.array(z.object({ label: z.string(), value: z.string(), displayOrder: z.number().optional() })).optional(),
      })).min(1),
      associatedObjects: z.array(z.string()).optional().describe("Standard object types this new object can associate with, e.g. [\"CONTACT\"]"),
    }).strict(),
    annotations: WRITE,
  }, async (schema) => respond(await g.createObjectSchema(client, schema)));

  server.registerTool("hubspot_update_object_schema", {
    title: "Update HubSpot Custom Object Type",
    description: "Update a custom object type's labels or display properties.",
    inputSchema: z.object({ objectType: ObjectType, fields: z.record(z.unknown()) }).strict(),
    annotations: UPDATE,
  }, async ({ objectType, fields }) => respond(await g.updateObjectSchema(client, objectType, fields)));

  server.registerTool("hubspot_delete_object_schema", {
    title: "Delete HubSpot Custom Object Type",
    description: "Permanently delete a custom object type and ALL its records. Irreversible — confirm explicitly with the user before calling.",
    inputSchema: z.object({ objectType: ObjectType }).strict(),
    annotations: DELETE,
  }, async ({ objectType }) => respond(await g.deleteObjectSchema(client, objectType)));

  // ── Properties ────────────────────────────────────────────────────────────

  server.registerTool("hubspot_list_properties", {
    title: "List HubSpot Properties",
    description: "List all property definitions for an object type (standard or custom).",
    inputSchema: z.object({ objectType: ObjectType }).strict(),
    annotations: READ,
  }, async ({ objectType }) => respond(await g.listProperties(client, objectType)));

  server.registerTool("hubspot_get_property", {
    title: "Get HubSpot Property",
    description: "Get one property's full definition, including enumeration options.",
    inputSchema: z.object({ objectType: ObjectType, propertyName: z.string() }).strict(),
    annotations: READ,
  }, async ({ objectType, propertyName }) => respond(await g.getProperty(client, objectType, propertyName)));

  server.registerTool("hubspot_create_property", {
    title: "Create HubSpot Property",
    description: "Create a custom property on any object type. type/fieldType pairs: string/text, string/textarea, number/number, date/date, datetime/date, enumeration/select, enumeration/radio, enumeration/checkbox, bool/booleancheckbox.",
    inputSchema: z.object({
      objectType: ObjectType,
      name: z.string(),
      label: z.string(),
      type: z.enum(["string", "number", "date", "datetime", "enumeration", "bool"]),
      fieldType: z.enum(["text", "textarea", "number", "date", "select", "radio", "checkbox", "booleancheckbox", "phonenumber"]),
      groupName: z.string(),
      description: z.string().optional(),
      options: z.array(z.object({ label: z.string(), value: z.string(), displayOrder: z.number().optional(), hidden: z.boolean().optional() })).optional(),
    }).strict(),
    annotations: WRITE,
  }, async ({ objectType, ...property }) => respond(await g.createProperty(client, objectType, property)));

  server.registerTool("hubspot_update_property", {
    title: "Update HubSpot Property",
    description: "Update a property's label, description, or enumeration options.",
    inputSchema: z.object({ objectType: ObjectType, propertyName: z.string(), fields: z.record(z.unknown()) }).strict(),
    annotations: UPDATE,
  }, async ({ objectType, propertyName, fields }) => respond(await g.updateProperty(client, objectType, propertyName, fields)));

  server.registerTool("hubspot_delete_property", {
    title: "Delete HubSpot Property",
    description: "Permanently delete a custom property and its data. Irreversible — confirm with the user before calling.",
    inputSchema: z.object({ objectType: ObjectType, propertyName: z.string() }).strict(),
    annotations: DELETE,
  }, async ({ objectType, propertyName }) => respond(await g.deleteProperty(client, objectType, propertyName)));

  server.registerTool("hubspot_list_property_groups", {
    title: "List HubSpot Property Groups",
    description: "List the property groups (sections) for an object type. A valid groupName is required when creating a property.",
    inputSchema: z.object({ objectType: ObjectType }).strict(),
    annotations: READ,
  }, async ({ objectType }) => respond(await g.listPropertyGroups(client, objectType)));

  server.registerTool("hubspot_create_property_group", {
    title: "Create HubSpot Property Group",
    description: "Create a new property group (section) on an object type.",
    inputSchema: z.object({ objectType: ObjectType, name: z.string(), label: z.string(), displayOrder: z.number().optional() }).strict(),
    annotations: WRITE,
  }, async ({ objectType, name, label, displayOrder }) => respond(await g.createPropertyGroup(client, objectType, name, label, displayOrder)));

  // ── Associations (schema + generic associate) ───────────────────────────────

  server.registerTool("hubspot_list_association_types", {
    title: "List HubSpot Association Types",
    description: "List all association type labels available between two object types (built-in and custom).",
    inputSchema: z.object({ fromObjectType: ObjectType, toObjectType: ObjectType }).strict(),
    annotations: READ,
  }, async ({ fromObjectType, toObjectType }) => respond(await g.listAssociationLabels(client, fromObjectType, toObjectType)));

  server.registerTool("hubspot_create_association_type", {
    title: "Create HubSpot Association Type",
    description: "Create a new custom (labeled) association type between two object types, e.g. 'Decision Maker' between contacts and deals.",
    inputSchema: z.object({ fromObjectType: ObjectType, toObjectType: ObjectType, label: z.string(), name: z.string() }).strict(),
    annotations: WRITE,
  }, async ({ fromObjectType, toObjectType, label, name }) => respond(await g.createAssociationLabel(client, fromObjectType, toObjectType, label, name)));

  server.registerTool("hubspot_associate_records_generic", {
    title: "Associate HubSpot Records (any object types)",
    description: "Associate two records of any object types. Omit associationTypeId for the default association; pass one (from hubspot_list_association_types) for a specific labeled association.",
    inputSchema: z.object({
      fromObjectType: ObjectType,
      fromId: z.string(),
      toObjectType: ObjectType,
      toId: z.string(),
      associationTypeId: z.number().int().optional(),
      associationCategory: z.enum(["HUBSPOT_DEFINED", "USER_DEFINED"]).default("HUBSPOT_DEFINED"),
    }).strict(),
    annotations: UPDATE,
  }, async ({ fromObjectType, fromId, toObjectType, toId, associationTypeId, associationCategory }) =>
    respond(await g.associateRecordsGeneric(client, fromObjectType, fromId, toObjectType, toId, associationTypeId, associationCategory)));

  server.registerTool("hubspot_list_record_associations_generic", {
    title: "List HubSpot Record Associations (any object types)",
    description: "List associated records of a given type for a source record of any object type.",
    inputSchema: z.object({ fromObjectType: ObjectType, fromId: z.string(), toObjectType: ObjectType }).strict(),
    annotations: READ,
  }, async ({ fromObjectType, fromId, toObjectType }) => respond(await g.listRecordAssociationsGeneric(client, fromObjectType, fromId, toObjectType)));

  server.registerTool("hubspot_batch_associate_records", {
    title: "Batch Associate HubSpot Records",
    description: "Create default associations for up to 100 record pairs between two object types in one call.",
    inputSchema: z.object({
      fromObjectType: ObjectType,
      toObjectType: ObjectType,
      inputs: z.array(z.object({ fromId: z.string(), toId: z.string() })).min(1).max(100),
    }).strict(),
    annotations: UPDATE,
  }, async ({ fromObjectType, toObjectType, inputs }) => respond(await g.batchAssociateRecords(client, fromObjectType, toObjectType, inputs)));
}
