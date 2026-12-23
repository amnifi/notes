import { Suspense } from "react";
import { AdminShell } from "@/components/settings/settings-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/session";

/** The Admin area, apart from personal Settings: Users, Server AI and
 * Backups in a System Settings window; each page brings its own title. */
export default function AdminLayout({
  children,
}: LayoutProps<"/app/v1/admin">) {
  return (
    <Suspense fallback={<AdminChromeSkeleton />}>
      <AdminChrome>{children}</AdminChrome>
    </Suspense>
  );
}

async function AdminChrome({ children }: { children: React.ReactNode }) {
  // The sidebar stays behind the check too, so non-admins see a plain 404.
  await requireAdmin();
  return <AdminShell>{children}</AdminShell>;
}

/** Matches the window: the Whisper sidebar, the toolbar, then the page. */
function AdminChromeSkeleton() {
  return (
    <div className="flex w-full flex-1 flex-col md:min-h-svh md:flex-row">
      <div className="hidden w-52 shrink-0 flex-col gap-1 border-r bg-sidebar px-2 md:flex">
        <Skeleton className="mx-1 my-3 h-4 w-14" />
        <Skeleton className="h-7 w-full rounded-[6px]" />
        <Skeleton className="h-7 w-full rounded-[6px]" />
        <Skeleton className="h-7 w-full rounded-[6px]" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="hidden h-10.5 items-center border-b px-3 md:flex">
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-4 pt-6 sm:px-6 md:max-w-3xl">
          <Skeleton className="h-5 w-20 md:hidden" />
          <div className="flex gap-1 md:hidden">
            <Skeleton className="h-10 w-24 rounded-lg" />
            <Skeleton className="h-10 w-28 rounded-lg" />
          </div>
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-40 w-full rounded-[9px]" />
        </div>
      </div>
    </div>
  );
}
