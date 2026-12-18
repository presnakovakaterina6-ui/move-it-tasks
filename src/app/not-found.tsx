import Link from "next/link";
import { EmptyBrackets } from "@/components/Brackets";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-10">
      <EmptyBrackets text="Такой страницы нет" />
      <Link href="/" className="btn">
        К моим задачам
      </Link>
    </main>
  );
}
