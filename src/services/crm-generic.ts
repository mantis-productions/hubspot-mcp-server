import type { AxiosInstance } from "axios";

// Generic layer: works against ANY HubSpot CRM object type — standard
// (contacts, companies, deals, tickets, products, line_items, quotes, calls,
// emails, notes, communications, feedback_submissions, etc.) or custom
// (fully-qualified name like p12345678_my_object, or its object type ID).
// This is what makes object types not covered by a named tool file (tickets,
// products, custom objects, ...) still fully usable.

export interface AssociationInput {
  toObjectType: string;
  toObjectId: string;
}

export async function listRecords(
  c: AxiosInstance,
  objectType: string,
  limit = 20,
  after?: string,
  properties?: string[]
) {
  return (await c.get(`/crm/v3/objects/${objectType}`, {
    params: { limit, after, properties: properties?.join(",") },
  })).data;
}

export async function getRecord(c: AxiosInstance, objectType: string, id: string, properties?: string[]) {
  return (await c.get(`/crm/v3/objects/${objectType}/${id}`, {
    params: { properties: properties?.join(",") },
  })).data;
}

export async function createRecord(
  c: AxiosInstance,
  objectType: string,
  properties: Record<string, unknown>,
  associations: AssociationInput[] = []
) {
  const res = await c.post(`/crm/v3/objects/${objectType}`, { properties });
  for (const a of associations) {
    await c.put(`/crm/v4/objects/${objectType}/${res.data.id}/associations/default/${a.toObjectType}/${a.toObjectId}`);
  }
  return res.data;
}

export async function updateRecord(c: AxiosInstance, objectType: string, id: string, properties: Record<string, unknown>) {
  return (await c.patch(`/crm/v3/objects/${objectType}/${id}`, { properties })).data;
}

export async function archiveRecord(c: AxiosInstance, objectType: string, id: string) {
  await c.delete(`/crm/v3/objects/${objectType}/${id}`);
  return { success: true, objectType, archivedId: id, message: `${objectType} record ${id} archived.` };
}

export interface GenericSearchRequest {
  query?: string;
  filters?: Array<{ propertyName: string; operator: string; value?: string; values?: string[] }>;
  properties?: string[];
  sortBy?: string;
  sortDirection?: "ASCENDING" | "DESCENDING";
  limit?: number;
  after?: string;
}

export async function searchRecords(c: AxiosInstance, objectType: string, req: GenericSearchRequest) {
  const body: Record<string, unknown> = { limit: req.limit ?? 20 };
  if (req.after) body.after = req.after;
  if (req.query) body.query = req.query;
  if (req.filters?.length) body.filterGroups = [{ filters: req.filters }];
  if (req.properties?.length) body.properties = req.properties;
  if (req.sortBy) body.sorts = [{ propertyName: req.sortBy, direction: req.sortDirection ?? "ASCENDING" }];
  const res = await c.post(`/crm/v3/objects/${objectType}/search`, body);
  const { total, results, paging } = res.data;
  return { total, count: results.length, hasMore: !!paging?.next?.after, nextCursor: paging?.next?.after, results };
}

// ── Batch ──────────────────────────────────────────────────────────────────

export async function batchCreateRecords(
  c: AxiosInstance,
  objectType: string,
  inputs: Array<{ properties: Record<string, unknown> }>
) {
  return (await c.post(`/crm/v3/objects/${objectType}/batch/create`, { inputs })).data;
}

export async function batchReadRecords(
  c: AxiosInstance,
  objectType: string,
  ids: string[],
  properties?: string[]
) {
  return (await c.post(`/crm/v3/objects/${objectType}/batch/read`, {
    inputs: ids.map((id) => ({ id })),
    properties,
  })).data;
}

export async function batchUpdateRecords(
  c: AxiosInstance,
  objectType: string,
  inputs: Array<{ id: string; properties: Record<string, unknown> }>
) {
  return (await c.post(`/crm/v3/objects/${objectType}/batch/update`, { inputs })).data;
}

export async function batchArchiveRecords(c: AxiosInstance, objectType: string, ids: string[]) {
  await c.post(`/crm/v3/objects/${objectType}/batch/archive`, { inputs: ids.map((id) => ({ id })) });
  return { success: true, objectType, archivedIds: ids, count: ids.length };
}

// ── Custom Object Schemas ────────────────────────────────────────────────────

export async function listObjectSchemas(c: AxiosInstance) {
  return (await c.get("/crm/v3/schemas")).data;
}

export async function getObjectSchema(c: AxiosInstance, objectType: string) {
  return (await c.get(`/crm/v3/schemas/${objectType}`)).data;
}

export interface CreateSchemaInput {
  name: string;
  labels: { singular: string; plural: string };
  primaryDisplayProperty: string;
  secondaryDisplayProperties?: string[];
  searchableProperties?: string[];
  requiredProperties?: string[];
  properties: Array<{
    name: string;
    label: string;
    type: string;
    fieldType: string;
    groupName?: string;
    options?: Array<{ label: string; value: string; displayOrder?: number }>;
  }>;
  associatedObjects?: string[];
}

export async function createObjectSchema(c: AxiosInstance, schema: CreateSchemaInput) {
  return (await c.post("/crm/v3/schemas", schema)).data;
}

export async function updateObjectSchema(c: AxiosInstance, objectType: string, fields: Record<string, unknown>) {
  return (await c.patch(`/crm/v3/schemas/${objectType}`, fields)).data;
}

export async function deleteObjectSchema(c: AxiosInstance, objectType: string) {
  await c.delete(`/crm/v3/schemas/${objectType}`);
  return { success: true, deletedObjectType: objectType };
}

// ── Properties ────────────────────────────────────────────────────────────

export async function listProperties(c: AxiosInstance, objectType: string) {
  return (await c.get(`/crm/v3/properties/${objectType}`)).data;
}

export async function getProperty(c: AxiosInstance, objectType: string, propertyName: string) {
  return (await c.get(`/crm/v3/properties/${objectType}/${propertyName}`)).data;
}

export interface CreatePropertyInput {
  name: string;
  label: string;
  type: "string" | "number" | "date" | "datetime" | "enumeration" | "bool";
  fieldType: "text" | "textarea" | "number" | "date" | "select" | "radio" | "checkbox" | "booleancheckbox" | "phonenumber";
  groupName: string;
  description?: string;
  options?: Array<{ label: string; value: string; displayOrder?: number; hidden?: boolean }>;
}

export async function createProperty(c: AxiosInstance, objectType: string, property: CreatePropertyInput) {
  return (await c.post(`/crm/v3/properties/${objectType}`, property)).data;
}

export async function updateProperty(c: AxiosInstance, objectType: string, propertyName: string, fields: Record<string, unknown>) {
  return (await c.patch(`/crm/v3/properties/${objectType}/${propertyName}`, fields)).data;
}

export async function deleteProperty(c: AxiosInstance, objectType: string, propertyName: string) {
  await c.delete(`/crm/v3/properties/${objectType}/${propertyName}`);
  return { success: true, objectType, deletedProperty: propertyName };
}

export async function listPropertyGroups(c: AxiosInstance, objectType: string) {
  return (await c.get(`/crm/v3/properties/${objectType}/groups`)).data;
}

export async function createPropertyGroup(c: AxiosInstance, objectType: string, name: string, label: string, displayOrder?: number) {
  return (await c.post(`/crm/v3/properties/${objectType}/groups`, { name, label, displayOrder })).data;
}

// ── Associations (v4 schema + generic associate) ────────────────────────────

export async function listAssociationLabels(c: AxiosInstance, fromObjectType: string, toObjectType: string) {
  return (await c.get(`/crm/v4/associations/${fromObjectType}/${toObjectType}/labels`)).data;
}

export async function createAssociationLabel(
  c: AxiosInstance,
  fromObjectType: string,
  toObjectType: string,
  label: string,
  name: string
) {
  return (await c.post(`/crm/v4/associations/${fromObjectType}/${toObjectType}/labels`, {
    label,
    name,
    category: "USER_DEFINED",
  })).data;
}

export async function associateRecordsGeneric(
  c: AxiosInstance,
  fromObjectType: string,
  fromId: string,
  toObjectType: string,
  toId: string,
  associationTypeId?: number,
  associationCategory: "HUBSPOT_DEFINED" | "USER_DEFINED" = "HUBSPOT_DEFINED"
) {
  if (associationTypeId !== undefined) {
    await c.put(
      `/crm/v4/objects/${fromObjectType}/${fromId}/associations/${toObjectType}/${toId}`,
      [{ associationCategory, associationTypeId }]
    );
  } else {
    await c.put(`/crm/v4/objects/${fromObjectType}/${fromId}/associations/default/${toObjectType}/${toId}`);
  }
  return { success: true, message: `Associated ${fromObjectType}/${fromId} → ${toObjectType}/${toId}` };
}

export async function listRecordAssociationsGeneric(c: AxiosInstance, fromObjectType: string, fromId: string, toObjectType: string) {
  return (await c.get(`/crm/v4/objects/${fromObjectType}/${fromId}/associations/${toObjectType}`)).data;
}

export async function batchAssociateRecords(
  c: AxiosInstance,
  fromObjectType: string,
  toObjectType: string,
  inputs: Array<{ fromId: string; toId: string }>
) {
  return (await c.post(`/crm/v4/associations/${fromObjectType}/${toObjectType}/batch/associate/default`, {
    inputs: inputs.map((i) => ({ from: { id: i.fromId }, to: { id: i.toId } })),
  })).data;
}
