import { toPublic, type PublicPerson } from "@/lib/team";
import { activeTeam } from "./config";

/** Активная команда без PIN — для списков «Кто» и колонок «Команды». */
export function publicTeam(): PublicPerson[] {
  return activeTeam().map(toPublic);
}
