"use client";

import { PinIcon } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toggleStar } from "@/app/app/v1/actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export function StarButton({
  kind,
  itemId,
  starred,
}: {
  kind: "note" | "doc";
  itemId: string;
  starred: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(starred);
  const [, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      className="size-10 text-muted-foreground md:size-8"
      aria-label="Pin"
      aria-pressed={optimistic}
      onClick={() =>
        startTransition(async () => {
          setOptimistic(!optimistic);
          // On failure the optimistic state reverts when the transition ends.
          await toast.starred({
            kind,
            wasStarred: optimistic,
            toggle: () => toggleStar(kind, itemId),
          });
        })
      }
    >
      <PinIcon className={cn(optimistic && "fill-primary/25 text-primary")} />
    </Button>
  );
}
