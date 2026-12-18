/**
 * Схема баз Notion. С API 2025-09-03 записи живут в data source внутри базы:
 * по id базы находим её data source и дальше работаем с ним.
 */
import { isFullDatabase, isFullDataSource } from "@notionhq/client";
import { TASK_PROP, type AssigneeKind } from "@/lib/mapping";
import { cached } from "./cache";
import { dbId, type DbKey } from "./config";
import { notionCall } from "./notion";

export interface PropertySchema {
  id: string;
  name: string;
  type: string;
  options: string[];
}

export interface DataSourceSchema {
  dataSourceId: string;
  title: string;
  url: string;
  properties: Record<string, PropertySchema>;
}

const resolved = new Map<string, string>();

/** id базы (или сразу data source) → id data source. */
export async function resolveDataSourceId(rawId: string): Promise<string> {
  const hit = resolved.get(rawId);
  if (hit) return hit;
  let dsId: string | null = null;
  try {
    const db = await notionCall({ op: "databases.retrieve", id: rawId }, (c) => c.databases.retrieve({ database_id: rawId }));
    if (isFullDatabase(db) && db.data_sources.length > 0) dsId = db.data_sources[0].id;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code !== "object_not_found" && code !== "validation_error") throw err;
    // Возможно, передали id data source, а не базы.
    const ds = await notionCall({ op: "dataSources.retrieve", id: rawId }, (c) => c.dataSources.retrieve({ data_source_id: rawId }));
    dsId = ds.id;
  }
  if (!dsId) throw Object.assign(new Error("У базы нет источника данных"), { code: "object_not_found" });
  resolved.set(rawId, dsId);
  return dsId;
}

function optionsOf(config: Record<string, unknown>): string[] {
  const type = config.type as string;
  const inner = config[type] as { options?: { name: string }[] } | undefined;
  return inner?.options?.map((o) => o.name) ?? [];
}

export async function loadSchema(key: DbKey): Promise<DataSourceSchema> {
  return cached(
    `schema:${key}`,
    async () => {
      const dsId = await resolveDataSourceId(dbId(key));
      const ds = await notionCall({ op: "dataSources.retrieve", id: dsId }, (c) => c.dataSources.retrieve({ data_source_id: dsId }));
      if (!isFullDataSource(ds)) throw Object.assign(new Error("Нет доступа к схеме базы"), { code: "restricted_resource" });
      const properties: Record<string, PropertySchema> = {};
      for (const [name, cfg] of Object.entries(ds.properties)) {
        const c = cfg as unknown as Record<string, unknown> & { id: string; type: string };
        properties[name] = { id: c.id, name, type: c.type, options: optionsOf(c) };
      }
      return {
        dataSourceId: dsId,
        title: ds.title.map((t) => t.plain_text).join(""),
        url: ds.url,
        properties,
      };
    },
    5 * 60_000,
  );
}

export function assigneeKind(schema: DataSourceSchema): AssigneeKind {
  const t = schema.properties[TASK_PROP.assignee]?.type;
  if (t === "people" || t === "multi_select" || t === "select") return t;
  return "select";
}
