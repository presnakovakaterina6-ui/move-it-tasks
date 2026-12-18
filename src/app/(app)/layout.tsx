import { BottomNav, TopBar } from "@/components/Nav";
import { OfflineBanner } from "@/components/OfflineBanner";
import { toPublic } from "@/lib/team";
import { requirePerson } from "@/server/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const person = await requirePerson();
  const viewer = toPublic(person);
  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <TopBar viewer={viewer} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 lg:px-8 lg:pb-12">{children}</main>
      <BottomNav viewer={viewer} />
    </div>
  );
}
