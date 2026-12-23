"use client";

import {
  CheckIcon,
  ChevronsUpDownIcon,
  PlusIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CreateOrgDialog } from "@/components/org/create-org-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const itemClass = "h-10 gap-2.5 px-2 md:h-8 [&>svg]:size-4";

/** Picks the active organization (or none, for personal notes). `rail` is
 * the space's initial at the top of the desktop icon rail (its name in
 * the tooltip); `sidebar` is the
 * phone top bar's left end (initial, name, chevron). Both show to everyone:
 * solo users see "Personal" and can start a team. */
export function OrgSwitcher({
  compact = false,
  sidebar = false,
  rail = false,
}: {
  /** Just the space's name, shown to everyone. */
  compact?: boolean;
  /** The phone top bar's left end: the space's initial, its name and a
   * chevron. */
  sidebar?: boolean;
  /** The top of the desktop icon rail: just the initial, its name on hover,
   * the menu opening to the right. */
  rail?: boolean;
}) {
  const router = useRouter();
  const { data: organizations, isPending } = authClient.useListOrganizations();
  const { data: active, isPending: activePending } =
    authClient.useActiveOrganization();
  const [creating, setCreating] = useState(false);
  const [switching, startTransition] = useTransition();

  function select(organizationId: string | null) {
    if (organizationId === (active?.id ?? null)) return;
    const name = organizationId
      ? (organizations?.find((org) => org.id === organizationId)?.name ??
        "team")
      : "Personal";
    startTransition(async () => {
      try {
        const { error } = await authClient.organization.setActive({
          organizationId,
        });
        if (error) {
          toast.failed(`Couldn't switch to ${name}`, error);
          return;
        }
      } catch (error) {
        toast.failed(`Couldn't switch to ${name}`, error);
        return;
      }
      toast.info(`Switched to ${name}`);
      router.refresh();
    });
  }

  // The rail and the phone bar always show the switcher, without waiting
  // for the list of teams; only the active space's initial and name wait
  // (a placeholder of the same size), so a team never shows as "Personal"
  // first.
  if (isPending && !rail && !sidebar) {
    return compact ? (
      <Skeleton className="h-5 w-16 shrink-0" />
    ) : (
      <Skeleton className="h-10 w-full rounded-xl group-data-[collapsible=icon]:hidden md:h-9" />
    );
  }

  if (!compact && !sidebar && !rail && !active && !organizations?.length)
    return null;
  const name = active?.name ?? "Personal";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={
            activePending ? "Switch workspace" : `${name}, switch workspace`
          }
          title={
            rail && !activePending ? `${name} (switch workspace)` : undefined
          }
          disabled={switching}
          className={cn(
            "group/org relative flex items-center text-left text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40",
            rail
              ? "mb-1 size-10 shrink-0 justify-center rounded-[10px] hover:bg-sidebar-hover data-popup-open:bg-sidebar-hover"
              : sidebar
                ? "h-10 min-w-0 shrink gap-2 rounded-lg pr-1.5 pl-0.5"
                : compact
                  ? "h-11 max-w-24 min-w-0 shrink gap-0.5 rounded-lg px-1 text-xs font-semibold text-muted-foreground"
                  : "h-10 w-full gap-2.5 rounded-[6px] px-1.5 hover:bg-sidebar-foreground/5 data-popup-open:bg-sidebar-foreground/5 group-data-[collapsible=icon]:hidden md:h-9",
          )}
        >
          {(rail || sidebar) && activePending ? (
            <Skeleton
              className={cn("rounded-[8px]", rail ? "size-8" : "size-7")}
            />
          ) : rail || sidebar ? (
            <SpaceInitial
              name={name}
              team={!!active}
              className={rail ? "size-8 text-sm" : "size-7"}
            />
          ) : compact ? null : (
            <UserIcon className="size-4 text-muted-foreground" />
          )}
          {rail ? null : (
            <span
              className={cn(
                "min-w-0 flex-1 truncate",
                sidebar
                  ? "text-[0.9375rem] font-semibold text-foreground"
                  : !compact && "font-bold text-foreground",
              )}
            >
              {sidebar && activePending ? (
                <Skeleton className="h-4 w-20" />
              ) : (
                name
              )}
            </span>
          )}
          {rail ? null : (
            <ChevronsUpDownIcon
              className={cn(
                "shrink-0 text-muted-foreground group-hover/org:text-foreground",
                compact ? "size-3.5" : "size-4",
              )}
            />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side={rail ? "right" : "bottom"}
          align="start"
          sideOffset={6}
          className={cn(
            "min-w-64",
            !compact && !sidebar && !rail && "w-(--anchor-width)",
          )}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[0.6875rem] font-semibold text-muted-foreground">
              Workspaces
            </DropdownMenuLabel>
            <DropdownMenuItem
              className={itemClass}
              onClick={() => select(null)}
            >
              <SpaceInitial name="Personal" team={false} className="size-5" />
              <span className="flex-1 truncate">Personal</span>
              <CheckIcon
                className={cn("size-4 text-primary", active && "invisible")}
              />
            </DropdownMenuItem>
            {organizations?.map((org) => (
              <DropdownMenuItem
                key={org.id}
                className={itemClass}
                onClick={() => select(org.id)}
              >
                <SpaceInitial name={org.name} team className="size-5" />
                <span className="flex-1 truncate">{org.name}</span>
                <CheckIcon
                  className={cn(
                    "size-4 text-primary",
                    active?.id !== org.id && "invisible",
                  )}
                />
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="my-1" />
          <DropdownMenuItem
            className={itemClass}
            onClick={() => setCreating(true)}
          >
            <PlusIcon className="text-muted-foreground" />
            New organization
          </DropdownMenuItem>
          {active ? (
            <DropdownMenuItem
              className={itemClass}
              render={<Link href="/app/v1/settings/team" />}
            >
              <SettingsIcon className="text-muted-foreground" />
              Organization settings
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateOrgDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

/** A space's first letter in a soft rounded square: a light indigo tint
 * for a team, neutral for Personal. */
function SpaceInitial({
  name,
  team,
  className,
}: {
  name: string;
  team: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-[8px] text-xs font-bold",
        team
          ? "bg-primary/12 text-primary"
          : "bg-sidebar-accent text-foreground",
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || "P"}
    </span>
  );
}
