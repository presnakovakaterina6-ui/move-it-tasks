/**
 * Комментарии команды — нативные комментарии Notion на странице задачи.
 * Дашборд пишет от имени интеграции, поэтому текст начинается с имени автора: «Люба: …».
 */
import { isFullComment } from "@notionhq/client";
import { formatDashboardComment, parseCommentAuthor, richTextToPlain, toRichText } from "@/lib/mapping";
import { cached, invalidate } from "./cache";
import { knownAuthorNames } from "./config";
import { collectAll, notionCall } from "./notion";

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdTime: string;
  /** Оставлен через дашборд (от имени интеграции). */
  viaDashboard: boolean;
}

export const COMMENT_MAX = 2000;

export async function listComments(pageId: string): Promise<TaskComment[]> {
  return cached(`comments:${pageId}`, async () => {
    const raw = await collectAll({ op: "comments.list", id: pageId }, (c, cursor) =>
      c.comments.list({ block_id: pageId, start_cursor: cursor, page_size: 100 }),
    );
    const names = knownAuthorNames();
    return raw
      .filter(isFullComment)
      .map((cm) => {
        const text = richTextToPlain(cm.rich_text);
        const isIntegration = cm.display_name?.type === "integration" || cm.display_name?.type === "custom";
        const parsed = parseCommentAuthor(text, names);
        if (parsed && isIntegration) {
          return { id: cm.id, author: parsed.author, text: parsed.body, createdTime: cm.created_time, viaDashboard: true };
        }
        return {
          id: cm.id,
          author: cm.display_name?.resolved_name || "Notion",
          text,
          createdTime: cm.created_time,
          viaDashboard: false,
        };
      })
      .sort((a, b) => a.createdTime.localeCompare(b.createdTime));
  });
}

export async function addComment(pageId: string, author: string, body: string): Promise<TaskComment> {
  const text = formatDashboardComment(author, body);
  const cm = await notionCall({ op: "comments.create", id: pageId }, (c) =>
    c.comments.create({ parent: { page_id: pageId }, rich_text: toRichText(text) }),
  );
  invalidate(`comments:${pageId}`);
  return {
    id: cm.id,
    author,
    text: body,
    createdTime: isFullComment(cm) ? cm.created_time : new Date().toISOString(),
    viaDashboard: true,
  };
}
