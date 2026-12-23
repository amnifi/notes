"use client";

import { PlusIcon } from "lucide-react";
import { useFormStatus } from "react-dom";
import { createNote } from "@/app/app/notes/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Creates an "untitled" note and opens it. Works before hydration too.
 * `iconOnly` is a bare indigo + for tight headers (the notes list). */
export function NewNoteButton({
  label = "New note",
  variant = "default",
  size = "default",
  iconOnly = false,
  className,
}: {
  label?: string;
  variant?: "default" | "outline";
  size?: "sm" | "default" | "lg";
  iconOnly?: boolean;
  className?: string;
}) {
  if (iconOnly) {
    return (
      <form action={createNote} className="contents">
        <IconSubmit label={label} className={className} />
      </form>
    );
  }
  return (
    <form action={createNote} className="contents">
      <SubmitButton
        label={label}
        variant={variant}
        size={size}
        className={className}
      />
    </form>
  );
}

function SubmitButton({
  label,
  variant,
  size,
  className,
}: {
  label: string;
  variant: "default" | "outline";
  size: "sm" | "default" | "lg";
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      disabled={pending}
      className={className}
    >
      {pending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <PlusIcon data-icon="inline-start" />
      )}
      {label}
    </Button>
  );
}

function IconSubmit({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-md text-primary outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60 [&_svg]:size-4.5",
        className,
      )}
    >
      {pending ? <Spinner /> : <PlusIcon aria-hidden="true" />}
    </button>
  );
}
