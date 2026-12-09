import { redirect } from "next/navigation";
import { getCurrentUser, hasAnyUser, permsOf } from "@/lib/auth";
import { Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect((await hasAnyUser()) ? "/login" : "/setup");
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar userName={user.name} perms={permsOf(user)} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
