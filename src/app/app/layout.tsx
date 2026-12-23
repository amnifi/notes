import { Suspense } from "react";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";
import { AppHeader } from "@/components/app/app-header";
import { AppRail } from "@/components/app/app-rail";
import { AppSidebar } from "@/components/app/app-sidebar";
import { AppSidebarProvider } from "@/components/app/app-sidebar-provider";
import { BottomNav } from "@/components/app/bottom-nav";
import { CommandMenuProvider } from "@/components/app/command-menu";
import { MotionProvider } from "@/components/app/motion-provider";
import { PageTransition } from "@/components/app/page-transition";
import { PresenceHeartbeat } from "@/components/app/presence-heartbeat";
import { RememberAppPath } from "@/components/app/remember-app-path";
import { RemindersBadge } from "@/components/app/reminders-badge";
import {
  SidebarDocs,
  SidebarDocsSkeleton,
} from "@/components/app/sidebar-docs";
import {
  SidebarLinks,
  SidebarLinksSkeleton,
} from "@/components/app/sidebar-section";
import { UserMenu } from "@/components/app/user-menu";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { AssistantProvider } from "@/components/assistant/assistant-provider";
import { LastPageTracker } from "@/components/home/resume-last-page";
import { CaptureSync } from "@/components/pwa/capture-sync";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { PushSync } from "@/components/pwa/push-sync";
import { Skeleton } from "@/components/ui/skeleton";
import { listDocTree, listSharedWithMe, listStarred } from "@/lib/docs";
import { REVISE_ENABLED } from "@/lib/features";
import { dueReminderTimes } from "@/lib/reminders";
import { getCurrentSession, getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

/** Rows shown in the Docs column's Pinned and Shared filters before
 * "View all". */
const SECTION_LIMIT = 30;

/**
 * Chrome shared by every app page. Desktop: the icon rail on the far left,
 * the Docs column beside it on Docs pages (Notes brings its own list; ⌘B
 * folds either), then the page, then the docked Assistant inspector (⌘J).
 * Phones: the top bar and the tab bar (Home · Notes · + · Docs · Assistant).
 * Desktop has no top header, so `--header-height` is 0 from `md` up; pages
 * draw their own 42px window toolbar.
 */
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <AppSidebarProvider className="[--header-height:calc(--spacing(14)+env(safe-area-inset-top))] md:[--header-height:0px]">
      <a
        href="#main"
        className="sr-only rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground outline-none focus-visible:not-sr-only focus-visible:fixed focus-visible:top-[max(--spacing(3),env(safe-area-inset-top))] focus-visible:left-[max(--spacing(3),env(safe-area-inset-left))] focus-visible:z-50 focus-visible:px-4 focus-visible:py-2 focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        Skip to content
      </a>
      <MotionProvider>
        <CommandMenuProvider>
          <AssistantProvider>
            <AppRail
              badges={
                REVISE_ENABLED
                  ? {
                      "/app/reminders": (
                        <Suspense fallback={null}>
                          <DueRemindersBadge />
                        </Suspense>
                      ),
                    }
                  : {}
              }
              userMenu={
                <Suspense
                  fallback={<Skeleton className="size-8 rounded-full" />}
                >
                  <CurrentUserMenu variant="rail" />
                </Suspense>
              }
            />
            {/* Holds the rail's width in the row; the rail itself is fixed. */}
            <div
              aria-hidden="true"
              className="hidden w-(--rail-width) shrink-0 md:block"
            />
            <AppSidebar
              docs={
                <Suspense fallback={<SidebarDocsSkeleton />}>
                  <DocTree />
                </Suspense>
              }
              pinned={
                <Suspense fallback={<SidebarLinksSkeleton />}>
                  <PinnedDocs />
                </Suspense>
              }
              shared={
                <Suspense fallback={<SidebarLinksSkeleton />}>
                  <SharedDocs />
                </Suspense>
              }
            />
            {/* min-w-0: wide children scroll inside their own frame instead of
            pushing the page past the viewport beside the sidebar. */}
            <div className="flex min-w-0 flex-1 flex-col bg-background">
              <AppHeader
                userMenu={
                  <Suspense
                    fallback={<Skeleton className="size-10 rounded-full" />}
                  >
                    <CurrentUserMenu />
                  </Suspense>
                }
              />
              <main
                id="main"
                tabIndex={-1}
                className="pb-safe-nav relative flex min-w-0 flex-1 flex-col outline-none md:pb-0"
              >
                <Suspense>
                  <Impersonation />
                </Suspense>
                <OfflineBanner />
                <PushSync />
                <PresenceHeartbeat />
                <Suspense>
                  <CurrentCaptureSync />
                </Suspense>
                <LastPageTracker />
                <Suspense>
                  <RememberAppPath />
                </Suspense>
                <PageTransition>{children}</PageTransition>
              </main>
            </div>
            <AssistantPanel />
            <BottomNav
              badges={
                REVISE_ENABLED
                  ? {
                      "/app/reminders": (
                        <Suspense fallback={null}>
                          <DueRemindersBadge className="right-1" />
                        </Suspense>
                      ),
                    }
                  : {}
              }
            />
          </AssistantProvider>
        </CommandMenuProvider>
      </MotionProvider>
    </AppSidebarProvider>
  );
}

async function CurrentUserMenu({ variant }: { variant?: "avatar" | "rail" }) {
  const { name, email, image } = await getCurrentUser();
  return <UserMenu user={{ name, email, image }} variant={variant} />;
}

async function Impersonation() {
  const { session, user } = await getCurrentSession();
  return session.impersonatedBy ? (
    <ImpersonationBanner name={user.name} />
  ) : null;
}

async function CurrentCaptureSync() {
  const { session, user } = await getCurrentSession();
  // Viewing as someone else must not send their own device's notes as them.
  return session.impersonatedBy ? null : <CaptureSync userId={user.id} />;
}

/** Reminders overdue or due today, in the active space. */
async function DueRemindersBadge({
  className = "top-0 right-0",
}: {
  className?: string;
}) {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  // A day and a bit ahead covers the end of today in any zone, DST included.
  const before = new Date(Date.now() + 26 * 60 * 60 * 1000);
  const times = await dueReminderTimes(user.id, space, before);
  return <RemindersBadge times={times} className={className} />;
}

/** Pinned docs, for the Docs column's Pinned filter. */
async function PinnedDocs() {
  const user = await getCurrentUser();
  const items = (await listStarred(user.id)).filter(
    (item) => item.kind === "doc",
  );
  return (
    <SidebarLinks
      items={items
        .slice(0, SECTION_LIMIT)
        .map(({ id, title }) => ({ kind: "doc" as const, id, title }))}
      total={items.length}
      href="/app/v1/starred"
      empty="No pinned docs yet"
      starred
    />
  );
}

/** Docs other people shared with you, for the Shared filter. */
async function SharedDocs() {
  const user = await getCurrentUser();
  const items = await listSharedWithMe(user.id);
  return (
    <SidebarLinks
      items={items
        .slice(0, SECTION_LIMIT)
        .map(({ id, title }) => ({ kind: "doc" as const, id, title }))}
      total={items.length}
      href="/app/v1/shared"
      empty="Nothing shared with you"
    />
  );
}

async function DocTree() {
  const user = await getCurrentUser();
  const space = await getActiveSpace();
  return <SidebarDocs nodes={await listDocTree(user.id, space)} />;
}
