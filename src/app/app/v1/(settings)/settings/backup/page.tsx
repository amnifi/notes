import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import {
  BackupSettings,
  DriveBackupList,
} from "@/components/settings/backup-settings";
import { SettingsSection } from "@/components/settings/settings-panels";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  backupStatus,
  backupsAvailability,
  listDriveBackups,
} from "@/lib/backups";
import { getCurrentSession } from "@/lib/session";

export const metadata: Metadata = { title: "Backup" };

export default function BackupPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader
        title="Backup"
        description="Copies of your notes, docs and revisions in your own Google Drive."
      />
      <Suspense fallback={<BackupSkeleton />}>
        <BackupContent />
      </Suspense>
    </div>
  );
}

async function BackupContent() {
  const { user } = await getCurrentSession();
  const unavailable = backupsAvailability();
  if (unavailable) {
    return (
      <Alert>
        <CircleAlertIcon />
        <AlertDescription>
          Backups aren't available on this server yet. {unavailable}
        </AlertDescription>
      </Alert>
    );
  }
  const status = await backupStatus(user.id);
  return (
    <>
      <SettingsSection
        title="Google Drive"
        description="Where backups go and how often."
      >
        <BackupSettings initial={status} />
      </SettingsSection>
      {status.connected ? (
        <SettingsSection
          title="Your backups"
          description="Each one is a .zip with everything needed to restore, plus your notes and docs as Markdown."
        >
          <Suspense fallback={<FilesSkeleton />}>
            <DriveBackups userId={user.id} />
          </Suspense>
        </SettingsSection>
      ) : null}
    </>
  );
}

async function DriveBackups({ userId }: { userId: string }) {
  const result = await listDriveBackups(userId);
  if ("error" in result) {
    return (
      <Alert>
        <CircleAlertIcon />
        <AlertDescription>{result.error}</AlertDescription>
      </Alert>
    );
  }
  return <DriveBackupList files={result.files} />;
}

function FilesSkeleton() {
  return <Skeleton className="h-48 w-full rounded-[9px]" />;
}

function BackupSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-24 w-full rounded-[9px]" />
      <Skeleton className="h-56 w-full rounded-[9px]" />
      <Skeleton className="h-10 w-48" />
      <FilesSkeleton />
    </div>
  );
}
