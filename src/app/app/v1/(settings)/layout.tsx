import { SettingsShell } from "@/components/settings/settings-nav";

/** One Settings area (General, Account, AI, Team and Backup), shown as a
 * macOS System Settings window; each page brings its own title. Admin has
 * its own area at `/app/v1/admin`. */
export default function SettingsLayout({ children }: LayoutProps<"/app/v1">) {
  return <SettingsShell>{children}</SettingsShell>;
}
