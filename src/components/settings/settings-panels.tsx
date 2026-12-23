"use client";

import {
  CalendarIcon,
  ClockIcon,
  type LucideIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SunIcon,
} from "lucide-react";
import { InlineError } from "@/components/app/inline-error";
import { IconTile } from "@/components/brand/primitives";
import type { Tone } from "@/components/brand/tone";
import { useTheme } from "@/components/theme-toggle";
import { useDateFormatPreference } from "@/components/use-date-format";
import type { DateOrder, TimeFormatPreference } from "@/lib/date-format";
import type { ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** A grouped inset card: the Whisper secondary surface with a hairline, on
 * the white/black page (macOS System Settings). */
export const settingsCardClass = "rounded-[9px] border bg-sidebar";

/** A form laid out inside a section card. */
export const settingsFormClass = `${settingsCardClass} p-4 sm:p-5`;

/**
 * One block on a settings page: a bold title, a quiet description and the
 * card(s) underneath. `danger` turns the title red for delete/leave zones.
 */
export function SettingsSection({
  title,
  description,
  action,
  danger = false,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  danger?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="ml-0.5 min-w-0 space-y-0.5">
          <h2
            className={cn(
              "text-sm font-semibold tracking-normal md:text-xs",
              danger ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-muted-foreground md:text-xs">
              {description}
            </p>
          ) : null}
        </div>
        {action ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {action}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Destructive actions (delete account, leave or delete an organization):
 * white card with a red hairline, a red icon tile and the buttons beside the
 * copy from `sm` up.
 */
export function DangerZone({
  icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-[9px] border border-destructive/40 bg-sidebar p-3.5 sm:flex-row sm:items-center sm:p-4">
      <div className="flex min-w-0 flex-1 gap-3">
        <IconTile icon={icon} tone="destructive" size="xs" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-semibold text-foreground md:text-[0.8125rem]">
            {title}
          </p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:shrink-0">
        {children}
      </div>
    </div>
  );
}

/** Bordered list of settings rows, divided by hairlines. */
export function SettingsCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "divide-y divide-border overflow-hidden rounded-[9px] border bg-sidebar",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * One setting: icon, title and description, with its controls beside it from
 * `sm` up and underneath on phones. `below` spans the full width under the text.
 */
export function SettingsRow({
  icon: Icon,
  tone = "brand",
  title,
  description,
  children,
  below,
  error,
}: {
  icon: LucideIcon;
  /** Icon colour: monochrome unless the row reports a status. */
  tone?: Tone;
  title: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  below?: React.ReactNode;
  /** Why the row's last change failed. */
  error?: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 px-3.5 py-2.5 sm:px-4">
      <div className="flex gap-3">
        <Icon
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0",
            tone === "destructive"
              ? "text-destructive"
              : tone === "warning"
                ? "text-warning"
                : tone === "success"
                  ? "text-success"
                  : "text-muted-foreground",
          )}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground md:text-[0.8125rem]">
              {title}
            </p>
            <p className="text-sm text-muted-foreground md:text-xs">
              {description}
            </p>
            <InlineError message={error} className="mt-1" />
          </div>
          {children ? (
            <div className="flex shrink-0 items-center gap-2">{children}</div>
          ) : null}
        </div>
      </div>
      {below}
    </div>
  );
}

const themeOptions: {
  value: ThemePreference;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

/** A row of toggle buttons for one choice, under a settings row. */
function OptionGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset
      className={cn(
        "grid gap-2 sm:pl-7",
        options.length === 3 ? "grid-cols-3" : "grid-cols-2",
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "pressable flex h-11 min-w-0 items-center justify-center gap-2 rounded-[6px] border px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-10 md:h-7.5 md:text-[0.8125rem] [&_svg]:shrink-0",
              selected
                ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {option.icon ? <option.icon className="size-4" /> : null}
            {option.label}
          </button>
        );
      })}
    </fieldset>
  );
}

const timeOptions: { value: TimeFormatPreference; label: string }[] = [
  { value: "12h", label: "12-hour" },
  { value: "24h", label: "24-hour" },
  { value: "system", label: "System" },
];

const orderOptions: { value: DateOrder; label: string }[] = [
  { value: "day", label: "12 Nov" },
  { value: "month", label: "Nov 12" },
];

export function AppearanceSettings() {
  const { preference, setTheme } = useTheme();
  const dates = useDateFormatPreference();

  return (
    <SettingsCard>
      <SettingsRow
        icon={PaletteIcon}
        tone="violet"
        title="Theme"
        description="Pick a look, or follow your device's setting."
        below={
          <OptionGroup
            legend="Theme"
            options={themeOptions}
            value={preference}
            onChange={setTheme}
          />
        }
      />
      <SettingsRow
        icon={ClockIcon}
        tone="info"
        title="Time format"
        description="5:30 pm or 17:30, for revisions and every time shown."
        below={
          <OptionGroup
            legend="Time format"
            options={timeOptions}
            value={dates.time}
            onChange={dates.setTime}
          />
        }
      />
      <SettingsRow
        icon={CalendarIcon}
        tone="indigo"
        title="Date format"
        description="Day first or month first."
        below={
          <OptionGroup
            legend="Date format"
            options={orderOptions}
            value={dates.order}
            onChange={dates.setOrder}
          />
        }
      />
    </SettingsCard>
  );
}
