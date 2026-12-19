import { NextResponse } from "next/server";
import { parseTasksText } from "@/lib/import-parser";
import { api, jsonError, readJson } from "@/server/auth";
import { team } from "@/server/config";
import { applyImport, planImport } from "@/server/import";

const MAX_TEXT = 2_000_000;
const MAX_ROWS = 1000;

export const POST = api(
  "/api/import",
  async (person, req) => {
    const body = await readJson<{ text?: unknown; dryRun?: unknown; year?: unknown }>(req);
    if (typeof body.text !== "string" || !body.text.trim()) return jsonError("Файл пустой", 400);
    if (body.text.length > MAX_TEXT) return jsonError("Файл слишком большой (больше 2 МБ)", 400);
    const year = typeof body.year === "number" && Number.isInteger(body.year) && body.year >= 2000 && body.year <= 2100 ? body.year : undefined;
    const parsed = parseTasksText(body.text, { year, team: team().map((p) => p.name) });
    if (parsed.rows.length > MAX_ROWS) return jsonError(`Слишком много строк: ${parsed.rows.length}. Можно до ${MAX_ROWS} за раз`, 400);
    if (body.dryRun !== false) {
      const plan = await planImport(parsed.rows);
      return NextResponse.json({ format: parsed.format, errors: parsed.errors, warnings: parsed.warnings, plan });
    }
    const summary = await applyImport(parsed.rows, person.name);
    return NextResponse.json({ format: parsed.format, errors: parsed.errors, warnings: parsed.warnings, ...summary });
  },
  { admin: true },
);
