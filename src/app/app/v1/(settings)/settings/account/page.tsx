import { and, desc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { SignOutButton } from "@/components/app/sign-out-button";
import { PresenceSettings } from "@/components/profile/presence-settings";
import {
  ConnectedAccounts,
  DeleteAccount,
  EmailForm,
  PasswordForm,
  ProfileForm,
  SessionList,
} from "@/components/profile/profile-forms";
import { ApiKeys } from "@/components/settings/api-keys";
import { Connections } from "@/components/settings/connections";
import { SettingsSection } from "@/components/settings/settings-panels";
import { UsageAnalytics } from "@/components/settings/usage-analytics";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { session as sessionTable } from "@/db/schema";
import { listApiKeys, MAX_API_KEYS } from "@/lib/api-keys";
import { isGoogleEnabled } from "@/lib/app-settings";
import { auth, mcpResource } from "@/lib/auth";
import { listConnections } from "@/lib/connections";
import { getShowOnline } from "@/lib/presence";
import { getCurrentSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Account" };

export default function ProfilePage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader
        title="Account"
        description="Your account details, sign-in methods, devices and connected apps."
        actions={<SignOutButton />}
      />
      <Suspense fallback={<ProfileSkeleton />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  const { user, session } = await getCurrentSession();
  const requestHeaders = await headers();
  // Read sessions directly: auth.api.listSessions requires a "fresh" session
  // (signed in within freshAge) and throws for anyone signed in longer.
  const [sessions, accounts, connections, apiKeys, showOnline] =
    await Promise.all([
      db
        .select()
        .from(sessionTable)
        .where(
          and(
            eq(sessionTable.userId, user.id),
            gt(sessionTable.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(sessionTable.updatedAt)),
      auth.api.listUserAccounts({ headers: requestHeaders }),
      listConnections(user.id),
      listApiKeys(user.id),
      getShowOnline(user.id),
    ]);
  const hasPassword = accounts.some(
    (account) => account.providerId === "credential",
  );
  const google = accounts.find((account) => account.providerId === "google");

  return (
    <>
      <SettingsSection
        title="Profile"
        description="How you appear to people in your organizations."
      >
        <ProfileForm
          user={{ name: user.name, email: user.email, image: user.image }}
        />
      </SettingsSection>

      <SettingsSection
        title="Online status"
        description="Who can see when you're using Notes."
      >
        <PresenceSettings showOnline={showOnline} />
      </SettingsSection>

      <SettingsSection
        title="Email"
        description="Used to sign in and to receive invitations."
      >
        <EmailForm email={user.email} verified={user.emailVerified} />
      </SettingsSection>

      {hasPassword ? (
        <SettingsSection
          title="Password"
          description="Use at least 8 characters."
        >
          <PasswordForm />
        </SettingsSection>
      ) : null}

      {isGoogleEnabled() || google ? (
        <SettingsSection
          title="Connected accounts"
          description="Other ways to sign in to this account."
        >
          <ConnectedAccounts
            google={google ? { id: google.id } : null}
            canDisconnect={accounts.length > 1}
          />
        </SettingsSection>
      ) : null}

      <SettingsSection
        title="Sessions"
        description="Devices signed in to your account."
      >
        <SessionList
          currentToken={session.token}
          sessions={sessions
            // Admin "view as" sessions belong to the admin, not the user.
            .filter((s) => !s.impersonatedBy)
            .map((s) => ({
              id: s.id,
              token: s.token,
              userAgent: s.userAgent,
              ipAddress: s.ipAddress,
              createdAt: s.createdAt.toISOString(),
              updatedAt: s.updatedAt.toISOString(),
            }))}
        />
      </SettingsSection>

      <SettingsSection
        title="Apps and agents"
        description="MCP clients and AI agents that work in your notes, docs and revisions for you."
      >
        <Connections
          apps={connections.apps}
          agents={connections.agents}
          mcpUrl={mcpResource}
        />
      </SettingsSection>

      <SettingsSection
        title="API keys"
        description="Long-lived keys for scripts and MCP clients that can't sign in through a browser."
      >
        <ApiKeys keys={apiKeys} max={MAX_API_KEYS} />
      </SettingsSection>

      <UsageAnalytics />

      <SettingsSection
        danger
        title="Danger zone"
        description="Things that can't be undone."
      >
        <DeleteAccount hasPassword={hasPassword} />
      </SettingsSection>
    </>
  );
}

function ProfileSkeleton() {
  return (
    <>
      {["h-40", "h-20", "h-28", "h-48", "h-56", "h-40"].map((height) => (
        <div key={height} className="flex flex-col gap-3">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-48 max-w-full" />
          </div>
          <Skeleton className={cn("w-full rounded-[9px]", height)} />
        </div>
      ))}
    </>
  );
}
