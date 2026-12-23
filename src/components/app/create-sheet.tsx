"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import {
  BellPlusIcon,
  BotMessageSquareIcon,
  FilePlus2Icon,
  type LucideIcon,
  SquarePenIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { createRootDoc } from "@/app/app/docs/actions";
import { createNote } from "@/app/app/notes/actions";
import { InlineError } from "@/components/app/inline-error";
import { hueClass, type NavHue } from "@/components/app/nav-config";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { QuickAdd } from "@/components/reminders/quick-add";
import { NewReminderDrawer } from "@/components/reminders/reminder-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useIsMobile } from "@/hooks/use-mobile";
import { REVISE_ENABLED } from "@/lib/features";
import { cn } from "@/lib/utils";

const tileClass =
  "pressable group/tile flex min-h-24 w-full flex-col items-center justify-center gap-2 rounded-lg border bg-sidebar px-1 py-3 text-[0.8125rem] font-medium text-foreground outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/35 disabled:opacity-70";

function TileIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 place-items-center rounded-lg bg-background text-muted-foreground ring-1 ring-border transition-colors duration-(--motion-fast) group-hover/tile:text-primary [&_svg]:size-5"
    >
      <Icon />
    </span>
  );
}

function SubmitTile({
  icon,
  hue,
  label,
}: {
  icon: LucideIcon;
  hue: NavHue;
  label: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(tileClass, hueClass[hue])}
    >
      {pending ? (
        <span className="grid size-11 place-items-center">
          <Spinner />
        </span>
      ) : (
        <TileIcon icon={icon} />
      )}
      {label}
    </button>
  );
}

/**
 * Create: one tap to a blank note, a doc, a revision or the assistant, and
 * under them one line that adds a revision without leaving the page
 * ("call mom tomorrow 5pm"). A bottom sheet on phones (the
 * tab bar's + button), a dialog on desktop (the rail's + button).
 */
export function CreateSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [reminder, setReminder] = useState(false);
  const [offline, setOffline] = useState<"note" | "doc" | null>(null);
  // Said about this visit only; gone the next time the sheet opens.
  if (offline && !open) setOffline(null);
  const { setOpen: setAssistantOpen } = useAssistant();
  const isMobile = useIsMobile();
  const pathname = usePathname();
  // A new note or doc opens on its own page: put the sheet away once there.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on navigation.
  useEffect(() => {
    onOpenChange(false);
  }, [pathname]);

  const body = (
    <>
      <InlineError
        message={
          offline
            ? `You're offline. A new ${offline} needs a connection.`
            : null
        }
      />
      <div
        className={cn(
          "grid animate-rise gap-2",
          REVISE_ENABLED ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3",
        )}
      >
        <form
          action={createNote}
          onSubmit={(event) => {
            setOffline(navigator.onLine ? null : "note");
            if (navigator.onLine) return;
            // No page to open offline.
            event.preventDefault();
          }}
        >
          <SubmitTile icon={SquarePenIcon} hue="notes" label="Note" />
        </form>
        <form
          action={createRootDoc}
          onSubmit={(event) => {
            setOffline(navigator.onLine ? null : "doc");
            if (navigator.onLine) return;
            event.preventDefault();
          }}
        >
          <SubmitTile icon={FilePlus2Icon} hue="docs" label="Doc" />
        </form>
        {REVISE_ENABLED ? (
          <button
            type="button"
            className={cn(tileClass, hueClass.reminders)}
            onClick={() => {
              onOpenChange(false);
              setReminder(true);
            }}
          >
            <TileIcon icon={BellPlusIcon} />
            Revision
          </button>
        ) : null}
        <button
          type="button"
          className={cn(tileClass, hueClass.assistant)}
          onClick={() => {
            onOpenChange(false);
            setAssistantOpen(true);
          }}
        >
          <TileIcon icon={BotMessageSquareIcon} />
          Ask AI
        </button>
      </div>
      {REVISE_ENABLED ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
            Or add a revision
          </p>
          {open ? (
            <QuickAdd
              onAdded={() => {
                onOpenChange(false);
                toast.success("Revision added");
              }}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );

  return (
    <>
      {isMobile ? (
        <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
          <DrawerPrimitive.VirtualKeyboardProvider>
            <DrawerContent className="rounded-t-3xl">
              <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(--spacing(4),env(safe-area-inset-bottom))]">
                <div>
                  <DrawerTitle className="text-xl font-extrabold">
                    Create
                  </DrawerTitle>
                  <DrawerDescription>
                    {REVISE_ENABLED
                      ? "Start something new, or add a revision below."
                      : "Start something new."}
                  </DrawerDescription>
                </div>
                {body}
              </div>
            </DrawerContent>
          </DrawerPrimitive.VirtualKeyboardProvider>
        </Drawer>
      ) : (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="gap-5 sm:max-w-xl">
            <div>
              <DialogTitle className="text-xl font-extrabold">
                Create
              </DialogTitle>
              <DialogDescription>
                {REVISE_ENABLED
                  ? "Start something new, or add a revision below."
                  : "Start something new."}
              </DialogDescription>
            </div>
            {body}
          </DialogContent>
        </Dialog>
      )}
      {REVISE_ENABLED ? (
        <NewReminderDrawer open={reminder} onOpenChange={setReminder} />
      ) : null}
    </>
  );
}
