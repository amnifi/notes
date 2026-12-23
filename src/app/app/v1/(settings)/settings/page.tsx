import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import {
  AppSettings,
  AppSettingsRowsSkeleton,
} from "@/components/pwa/app-settings";
import { ExportData } from "@/components/settings/export-data";
import { RevisionSettings } from "@/components/settings/revision-settings";
import {
  AppearanceSettings,
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-panels";
import { Skeleton } from "@/components/ui/skeleton";
import { REVISE_ENABLED } from "@/lib/features";
import { vapidPublicKey } from "@/lib/push";
import { getReminderSettings } from "@/lib/reminder-settings";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader
        title="General"
        description="How Notes looks and behaves on this device."
      />

      <SettingsSection
        title="Appearance"
        description="Saved in this browser only."
      >
        <AppearanceSettings />
      </SettingsSection>

      <SettingsSection
        title="App"
        description="Install Notes and get notified on this device."
      >
        <Suspense fallback={<AppSettingsSkeleton />}>
          <PushAwareAppSettings />
        </Suspense>
      </SettingsSection>

      {REVISE_ENABLED ? (
        <SettingsSection
          title="Revision"
          description="How spaced reviews are planned. Saved to your account."
        >
          <Suspense fallback={<RevisionSettingsSkeleton />}>
            <RevisionSettingsData />
          </Suspense>
        </SettingsSection>
      ) : null}

      <SettingsSection
        title="Your data"
        description="Your notes are yours, in plain Markdown."
      >
        <ExportData />
      </SettingsSection>
    </div>
  );
}

async function PushAwareAppSettings() {
  // Read per request: the key comes from the runtime environment.
  await connection();
  return <AppSettings vapidKey={vapidPublicKey()} />;
}

function AppSettingsSkeleton() {
  return (
    <SettingsCard>
      <AppSettingsRowsSkeleton />
    </SettingsCard>
  );
}

async function RevisionSettingsData() {
  const user = await getCurrentUser();
  return <RevisionSettings initial={await getReminderSettings(user.id)} />;
}

function RevisionSettingsSkeleton() {
  return (
    <SettingsCard>
      <div className="flex flex-col gap-4 p-4 sm:px-5">
        <div className="flex gap-4">
          <Skeleton className="size-9 shrink-0 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <div className="flex flex-col gap-4 sm:pl-13">
          <Skeleton className="h-32 rounded-[9px]" />
          <div className="grid gap-2 sm:grid-cols-2">
            <Skeleton className="h-20 rounded-[9px]" />
            <Skeleton className="h-20 rounded-[9px]" />
            <Skeleton className="h-20 rounded-[9px]" />
            <Skeleton className="h-20 rounded-[9px]" />
          </div>
        </div>
      </div>
      <div className="flex gap-4 p-4 sm:px-5">
        <Skeleton className="size-9 shrink-0 rounded-xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-72" />
        </div>
      </div>
    </SettingsCard>
  );
}
