"use client";

import { InfoIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { failureText, InlineError } from "@/components/app/inline-error";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

/**
 * Shown when the open doc lives in a different space than the sidebar, so
 * opening it never silently changes what the tree shows.
 */
export function SpaceNotice({
  docSpace,
  activeSpace,
}: {
  docSpace: { id: string | null; name: string };
  activeSpace: string;
}) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (hidden) return null;
  return (
    <output className="flex flex-wrap items-center gap-2 rounded-[9px] border border-l-4 border-info/40 border-l-info bg-background px-3 py-2 text-sm text-foreground">
      <InfoIcon aria-hidden="true" className="size-4 shrink-0 text-info" />
      <span className="min-w-0 flex-1 font-semibold">
        This doc is in {docSpace.name}. The sidebar is showing {activeSpace}.
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        className="h-10 md:h-8"
        onClick={() =>
          startTransition(async () => {
            const title = `Couldn't switch to ${docSpace.name}`;
            setError(null);
            try {
              const { error } = await authClient.organization.setActive({
                organizationId: docSpace.id,
              });
              if (error) {
                setError(failureText(title, error));
                return;
              }
            } catch (error) {
              setError(failureText(title, error));
              return;
            }
            toast.info(`Switched to ${docSpace.name}`);
            router.refresh();
          })
        }
      >
        Switch to {docSpace.name}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-10 md:h-8"
        onClick={() => setHidden(true)}
      >
        Dismiss
      </Button>
      <InlineError message={error} className="basis-full" />
    </output>
  );
}
