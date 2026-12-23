import { MailOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { InvitationResponse } from "@/components/org/invitation-response";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getCurrentSession } from "@/lib/session";

export const metadata: Metadata = { title: "Invitation" };

// `?id=` rather than a `[id]` segment: an unknown dynamic param would make
// the shell's pathname-driven chrome (sidebar, top bar) block prerendering.
export default function InvitationPage({
  searchParams,
}: PageProps<"/app/v1/invitations">) {
  return (
    <>
      <WindowToolbar title="Invitation" />
      <div className="mx-auto flex w-full max-w-lg flex-col px-4 pt-6 pb-10 sm:px-6 sm:pt-12">
        <div className="flex animate-rise flex-col items-center gap-5 rounded-xl border bg-card p-6 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="grid size-12 place-items-center rounded-xl border bg-sidebar text-muted-foreground [&_svg]:size-6"
          >
            <MailOpenIcon />
          </span>
          <Suspense fallback={<InvitationSkeleton />}>
            <Invitation searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </>
  );
}

async function Invitation({
  searchParams,
}: {
  searchParams: PageProps<"/app/v1/invitations">["searchParams"];
}) {
  const { id } = await searchParams;
  const session = await getCurrentSession();
  // Throws unless the invitation is addressed to the signed-in email.
  const invitation =
    typeof id === "string"
      ? await auth.api
          .getInvitation({ query: { id }, headers: await headers() })
          .catch(() => null)
      : null;

  if (invitation?.status !== "pending") {
    return (
      <div className="space-y-1">
        <h1 className="text-xl font-extrabold tracking-tight">
          Invitation not available
        </h1>
        <p className="text-sm text-muted-foreground">
          It may have expired or been cancelled, or it was sent to an email
          other than {session.user.email}.
        </p>
        <Button
          variant="outline"
          size="lg"
          className="mt-4"
          nativeButton={false}
          render={<Link href="/app" />}
        >
          Go to home
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-1">
        <p className="text-xs font-extrabold tracking-wide text-primary uppercase">
          You're invited
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight wrap-anywhere text-balance sm:text-3xl">
          Join {invitation.organizationName}
        </h1>
        <p className="text-sm wrap-anywhere text-muted-foreground">
          <span translate="no">{invitation.inviterEmail}</span> invited you as{" "}
          <span className="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 text-xs font-bold text-primary capitalize">
            {invitation.role}
          </span>
          .
        </p>
      </div>
      <InvitationResponse invitationId={invitation.id} />
    </>
  );
}

function InvitationSkeleton() {
  return (
    <>
      <div className="flex flex-col items-center gap-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-10 w-full rounded-full" />
    </>
  );
}
