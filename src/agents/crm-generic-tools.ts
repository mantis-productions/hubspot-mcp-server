import type Anthropic from "@anthropic-ai/sdk";
import type { AxiosInstance } from "axios";
import * as g from "../services/crm-generic.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ToolInput = Record<string, any>;

const OBJECT_TYPE_DESC = "Any HubSpot object type: a standard object (contacts, companies, deals, tickets, products, line_items, quotes, calls, emails, notes, communications, feedback_submissions, tasks, meetings, ...) or a custom object's fully-qualified name (p<portalId>_<name>) or object type ID. Use hubspot_list_object_schemas to discover custom object type names. Prefer the named contact/company/deal tools for those three objects; use these generic tools for everything else.";

const str = (description: string) => ({ type: "string", description });
const objectType = str(OBJECT_TYPE_DESC);
const props = { type: "object", description: "HubSpot property name → value" };

const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []): Anthropic.Tool => ({
  name,
  description,
  input_schema: { type: "object", properties, ...(required.length ? { required } : {}) } as Anthropic.Tool["input_schema"],
});

export const CRM_GENERIC_TOOLS: Anthropic.Tool[] = [
  tool("hubspot_list_records", "List records of any CRM object type (tickets, products, line_items, quotes, calls, emails, notes, communications, feedback_submissions, custom objects, ...).", {
    objectType,
    limit: { type: "number", description: "1-100, default 20" },
    after: str("Pagination cursor"),
    properties: { type: "array", items: { type: "string" }, description: "Property names to include" },
  }, ["objectType"]),
  tool("hubspot_get_record", "Get a single record of any CRM object type by ID.", {
    objectType, recordId: str("Record ID"), properties: { type: "array", items: { type: "string" } },
  }, ["objectType", "recordId"]),
  tool("hubspot_create_record", "Create a record of any CRM object type, optionally associated with other records.", {
    objectType,
    properties: props,
    associations: {
      type: "array",
      items: { type: "object", properties: { toObjectType: str("Target object type"), toObjectId: str("Target record ID") }, required: ["toObjectType", "toObjectId"] },
    },
  }, ["objectType", "properties"]),
  tool("hubspot_update_record", "Update properties on a record of any CRM object type.", {
    objectType, recordId: str("Record ID"), properties: props,
  }, ["objectType", "recordId", "properties"]),
  tool("hubspot_archive_record", "Archive (soft-delete) a record of any CRM object type.", {
    objectType, recordId: str("Record ID"),
  }, ["objectType", "recordId"]),
  tool("hubspot_search_records", "Search records of any CRM object type with full-text query and/or filters. Operators: EQ, NEQ, LT, LTE, GT, GTE, BETWEEN, IN, NOT_IN, HAS_PROPERTY, NOT_HAS_PROPERTY, CONTAINS_TOKEN, NOT_CONTAINS_TOKEN.", {
    objectType,
    query: str("Full-text search string"),
    filters: {
      type: "array",
      items: {
        type: "object",
        properties: { propertyName: str("Property name"), operator: str("Operator"), value: str("Value"), values: { type: "array", items: { type: "string" } } },
        required: ["propertyName", "operator"],
      },
    },
    properties: { type: "array", items: { type: "string" } },
    sortBy: str("Property to sort by"),
    sortDirection: { type: "string", enum: ["ASCENDING", "DESCENDING"] },
    limit: { type: "number" },
    after: str("Pagination cursor"),
  }, ["objectType"]),

  tool("hubspot_batch_create_records", "Create up to 100 records of the same object type in one call.", {
    objectType, inputs: { type: "array", items: { type: "object", properties: { properties: props }, required: ["properties"] } },
  }, ["objectType", "inputs"]),
  tool("hubspot_batch_read_records", "Read up to 100 records of the same object type by ID in one call.", {
    objectType, ids: { type: "array", items: { type: "string" } }, properties: { type: "array", items: { type: "string" } },
  }, ["objectType", "ids"]),
  tool("hubspot_batch_update_records", "Update up to 100 records of the same object type in one call.", {
    objectType, inputs: { type: "array", items: { type: "object", properties: { id: str("Record ID"), properties: props }, required: ["id", "properties"] } },
  }, ["objectType", "inputs"]),
  tool("hubspot_batch_archive_records", "Archive up to 100 records of the same object type in one call.", {
    objectType, ids: { type: "array", items: { type: "string" } },
  }, ["objectType", "ids"]),

  tool("hubspot_list_object_schemas", "List all custom object type definitions in this portal (not standard objects like contacts/deals)."),
  tool("hubspot_get_object_schema", "Get a custom object type's full schema: properties, associations, labels.", { objectType }, ["objectType"]),
  tool("hubspot_create_object_schema", "Create a brand-new custom object type with its initial properties. Structural/admin change — confirm with the user first.", {
    name: str("Internal name, lowercase, e.g. 'car'"),
    labels: { type: "object", properties: { singular: str("Singular label"), plural: str("Plural label") }, required: ["singular", "plural"] },
    primaryDisplayProperty: str("Internal name of the property shown as the record's title"),
    secondaryDisplayProperties: { type: "array", items: { type: "string" } },
    searchableProperties: { type: "array", items: { type: "string" } },
    requiredProperties: { type: "array", items: { type: "string" } },
    properties: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: str("Internal name"), label: str("Display label"), type: str("string|number|date|datetime|enumeration|bool"),
          fieldType: str("text|textarea|number|date|select|radio|checkbox|booleancheckbox"), groupName: str("Property group"),
          options: { type: "array", items: { type: "object", properties: { label: str("Option label"), value: str("Option value"), displayOrder: { type: "number" } } } },
        },
        required: ["name", "label", "type", "fieldType"],
      },
    },
    associatedObjects: { type: "array", items: { type: "string" }, description: "Standard object types this new object can associate with, e.g. [\"CONTACT\"]" },
  }, ["name", "labels", "primaryDisplayProperty", "properties"]),
  tool("hubspot_update_object_schema", "Update a custom object type's labels or display properties.", { objectType, fields: { type: "object" } }, ["objectType", "fields"]),
  tool("hubspot_delete_object_schema", "Permanently delete a custom object type and ALL its records. Irreversible — confirm explicitly with the user first.", { objectType }, ["objectType"]),

  tool("hubspot_list_properties", "List all property definitions for an object type (standard or custom).", { objectType }, ["objectType"]),
  tool("hubspot_get_property", "Get one property's full definition, including enumeration options.", { objectType, propertyName: str("Property internal name") }, ["objectType", "propertyName"]),
  tool("hubspot_create_property", "Create a custom property on any object type. type/fieldType pairs: string/text, string/textarea, number/number, date/date, datetime/date, enumeration/select, enumeration/radio, enumeration/checkbox, bool/booleancheckbox.", {
    objectType, name: str("Internal name"), label: str("Display label"),
    type: { type: "string", enum: ["string", "number", "date", "datetime", "enumeration", "bool"] },
    fieldType: { type: "string", enum: ["text", "textarea", "number", "date", "select", "radio", "checkbox", "booleancheckbox", "phonenumber"] },
    groupName: str("Property group name — look up with hubspot_list_property_groups"),
    description: str("Property description"),
    options: { type: "array", items: { type: "object", properties: { label: str("Option label"), value: str("Option value"), displayOrder: { type: "number" }, hidden: { type: "boolean" } } } },
  }, ["objectType", "name", "label", "type", "fieldType", "groupName"]),
  tool("hubspot_update_property", "Update a property's label, description, or enumeration options.", { objectType, propertyName: str("Property internal name"), fields: { type: "object" } }, ["objectType", "propertyName", "fields"]),
  tool("hubspot_delete_property", "Permanently delete a custom property and its data. Irreversible — confirm with the user first.", { objectType, propertyName: str("Property internal name") }, ["objectType", "propertyName"]),
  tool("hubspot_list_property_groups", "List the property groups (sections) for an object type. A valid groupName is required when creating a property.", { objectType }, ["objectType"]),
  tool("hubspot_create_property_group", "Create a new property group (section) on an object type.", { objectType, name: str("Internal name"), label: str("Display label"), displayOrder: { type: "number" } }, ["objectType", "name", "label"]),

  tool("hubspot_list_association_types", "List all association type labels available between two object types (built-in and custom).", { fromObjectType: objectType, toObjectType: objectType }, ["fromObjectType", "toObjectType"]),
  tool("hubspot_create_association_type", "Create a new custom (labeled) association type between two object types, e.g. 'Decision Maker' between contacts and deals.", {
    fromObjectType: objectType, toObjectType: objectType, label: str("Display label"), name: str("Internal name"),
  }, ["fromObjectType", "toObjectType", "label", "name"]),
  tool("hubspot_associate_records_generic", "Associate two records of any object types. Omit associationTypeId for the default association; pass one (from hubspot_list_association_types) for a specific labeled association.", {
    fromObjectType: objectType, fromId: str("Source record ID"), toObjectType: objectType, toId: str("Target record ID"),
    associationTypeId: { type: "number" }, associationCategory: { type: "string", enum: ["HUBSPOT_DEFINED", "USER_DEFINED"] },
  }, ["fromObjectType", "fromId", "toObjectType", "toId"]),
  tool("hubspot_list_record_associations_generic", "List associated records of a given type for a source record of any object type.", {
    fromObjectType: objectType, fromId: str("Source record ID"), toObjectType: objectType,
  }, ["fromObjectType", "fromId", "toObjectType"]),
  tool("hubspot_batch_associate_records", "Create default associations for up to 100 record pairs between two object types in one call.", {
    fromObjectType: objectType, toObjectType: objectType,
    inputs: { type: "array", items: { type: "object", properties: { fromId: str("Source record ID"), toId: str("Target record ID") }, required: ["fromId", "toId"] } },
  }, ["fromObjectType", "toObjectType", "inputs"]),
];

const NAMES = new Set(CRM_GENERIC_TOOLS.map((t) => t.name));
export const isCrmGenericTool = (name: string) => NAMES.has(name);

export async function executeCrmGenericTool(c: AxiosInstance, name: string, i: ToolInput): Promise<unknown> {
  switch (name) {
    case "hubspot_list_records": return g.listRecords(c, i.objectType, i.limit, i.after, i.properties);
    case "hubspot_get_record": return g.getRecord(c, i.objectType, i.recordId, i.properties);
    case "hubspot_create_record": return g.createRecord(c, i.objectType, i.properties, i.associations);
    case "hubspot_update_record": return g.updateRecord(c, i.objectType, i.recordId, i.properties);
    case "hubspot_archive_record": return g.archiveRecord(c, i.objectType, i.recordId);
    case "hubspot_search_records": return g.searchRecords(c, i.objectType, i);

    case "hubspot_batch_create_records": return g.batchCreateRecords(c, i.objectType, i.inputs);
    case "hubspot_batch_read_records": return g.batchReadRecords(c, i.objectType, i.ids, i.properties);
    case "hubspot_batch_update_records": return g.batchUpdateRecords(c, i.objectType, i.inputs);
    case "hubspot_batch_archive_records": return g.batchArchiveRecords(c, i.objectType, i.ids);

    case "hubspot_list_object_schemas": return g.listObjectSchemas(c);
    case "hubspot_get_object_schema": return g.getObjectSchema(c, i.objectType);
    case "hubspot_create_object_schema": return g.createObjectSchema(c, i as g.CreateSchemaInput);
    case "hubspot_update_object_schema": return g.updateObjectSchema(c, i.objectType, i.fields);
    case "hubspot_delete_object_schema": return g.deleteObjectSchema(c, i.objectType);

    case "hubspot_list_properties": return g.listProperties(c, i.objectType);
    case "hubspot_get_property": return g.getProperty(c, i.objectType, i.propertyName);
    case "hubspot_create_property": {
      const { objectType, ...property } = i;
      return g.createProperty(c, objectType, property as g.CreatePropertyInput);
    }
    case "hubspot_update_property": return g.updateProperty(c, i.objectType, i.propertyName, i.fields);
    case "hubspot_delete_property": return g.deleteProperty(c, i.objectType, i.propertyName);
    case "hubspot_list_property_groups": return g.listPropertyGroups(c, i.objectType);
    case "hubspot_create_property_group": return g.createPropertyGroup(c, i.objectType, i.name, i.label, i.displayOrder);

    case "hubspot_list_association_types": return g.listAssociationLabels(c, i.fromObjectType, i.toObjectType);
    case "hubspot_create_association_type": return g.createAssociationLabel(c, i.fromObjectType, i.toObjectType, i.label, i.name);
    case "hubspot_associate_records_generic": return g.associateRecordsGeneric(c, i.fromObjectType, i.fromId, i.toObjectType, i.toId, i.associationTypeId, i.associationCategory);
    case "hubspot_list_record_associations_generic": return g.listRecordAssociationsGeneric(c, i.fromObjectType, i.fromId, i.toObjectType);
    case "hubspot_batch_associate_records": return g.batchAssociateRecords(c, i.fromObjectType, i.toObjectType, i.inputs);

    default: throw new Error(`Unknown tool: ${name}`);
  }
}
