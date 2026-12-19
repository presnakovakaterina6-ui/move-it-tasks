/**
 * Комментарии к задачам.
 */
import { isTaskId } from "./tasks";
import { db, type Db } from "./db";

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdTime: string;
}

export { COMMENT_MAX } from "@/lib/model";

export async function listComments(taskId: string, conn?: Db): Promise<TaskComment[]> {
  if (!isTaskId(taskId)) return [];
  const d = conn ?? (await db());
  return d.query<TaskComment>(
    `select id::text as id, author, body as text,
            to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdTime"
     from task_comments where task_id = $1::uuid order by created_at, id`,
    [taskId],
  );
}

export async function addComment(taskId: string, author: string, body: string, conn?: Db): Promise<TaskComment> {
  const d = conn ?? (await db());
  const rows = await d.query<TaskComment>(
    `insert into task_comments (task_id, author, body) values ($1::uuid, $2::text, $3::text)
     returning id::text as id, author, body as text,
               to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdTime"`,
    [taskId, author, body],
  );
  return rows[0];
}
