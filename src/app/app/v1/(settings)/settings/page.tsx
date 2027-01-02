import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import {
  AppSettings,
  AppSettingsRowsSkeleton,
} from "@/components/pwa/app-settings";
import { ExportData } from "@/components/settings/export-data";
import {
  AppearanceSettings,
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-panels";
import { vapidPublicKey } from "@/lib/push";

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
