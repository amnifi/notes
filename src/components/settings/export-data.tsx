"use client";

import { DownloadIcon, FolderDownIcon } from "lucide-react";
import {
  SettingsCard,
  SettingsRow,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";

/** "Export everything": every note and doc you wrote as Markdown files. */
export function ExportData() {
  return (
    <SettingsCard>
      <SettingsRow
        icon={FolderDownIcon}
        tone="success"
        title="Export everything"
        description="A .zip of Markdown files: notes, and your docs laid out like the tree. Opens in Obsidian or any editor."
      >
        <Button
          variant="outline"
          className="h-10 md:h-9"
          nativeButton={false}
          render={<a href="/api/export" download />}
        >
          <DownloadIcon />
          Export
        </Button>
      </SettingsRow>
    </SettingsCard>
  );
}
