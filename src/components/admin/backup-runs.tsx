"use client";

import { ArchiveRestoreIcon, CloudUploadIcon } from "lucide-react";
import { IconTile } from "@/components/brand/primitives";
import {
  RunDetail,
  RunStatus,
  runTitle,
} from "@/components/settings/backup-settings";
import type { AdminBackupRun } from "@/lib/backups";

/** The latest backups and restores across everyone, newest first. */
export function AdminBackupRuns({ runs }: { runs: AdminBackupRun[] }) {
  if (!runs.length) {
    return (
      <p className="rounded-[9px] border bg-card p-4 text-sm text-muted-foreground sm:px-5">
        No one has backed up yet.
      </p>
    );
  }
  return (
    <ul className="divide-y overflow-hidden rounded-[9px] border bg-card">
      {runs.map((run) => (
        <li key={run.id} className="flex items-center gap-4 p-4 sm:px-5">
          <IconTile
            icon={run.kind === "restore" ? ArchiveRestoreIcon : CloudUploadIcon}
            tone={run.kind === "restore" ? "warning" : "success"}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold">
                {runTitle(run)} · {run.userName}
              </p>
              <RunStatus run={run} />
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {run.userEmail} · <RunDetail run={run} />
            </p>
            {run.status === "failed" && run.error ? (
              <p className="text-xs break-words text-destructive">
                {run.error}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
