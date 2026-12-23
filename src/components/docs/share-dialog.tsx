"use client";

import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  addShare,
  copyDocToTeam,
  getShareState,
  removeShare,
  type ShareState,
  setLinkEnabled,
  setTeamAccess,
} from "@/app/app/docs/actions";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { failureText, InlineError } from "@/components/app/inline-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const AVATAR_TONES = [
  "bg-brand-1/15 text-brand-1",
  "bg-brand-3/15 text-brand-3",
  "bg-success/15 text-success",
  "bg-info/15 text-info",
  "bg-warning/20 text-warning",
];

function Avatar({ name, seed }: { name: string; seed: string }) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        AVATAR_TONES[hash % AVATAR_TONES.length],
      )}
    >
      {initials}
    </span>
  );
}

/** Says exactly who can open the doc, in plain words. */
function audience(state: ShareState) {
  const parts: string[] = [];
  if (state.team && state.teamAccess !== "none") {
    parts.push(
      `Anyone in ${state.team.name} can ${state.teamAccess === "edit" ? "edit" : "view"}`,
    );
  }
  const people = state.people.length + state.inherited.length;
  if (people)
    parts.push(`${people} ${people === 1 ? "person" : "people"} you added`);
  if (state.linkToken) parts.push("Anyone with the link can view");
  return parts.length ? parts.join(" · ") : "Only you";
}

const ROLE_OPTIONS: { value: "view" | "edit"; label: string }[] = [
  { value: "view", label: "Can view" },
  { value: "edit", label: "Can edit" },
];

/** The part of the dialog a change belongs to, where its error shows. */
type ShareSection = "load" | "people" | "link" | "team" | "copy";

export function ShareDialog({ docId }: { docId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ShareState | null>(null);
  const [email, setEmail] = useState("");
  const emailField = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState<"view" | "edit">("view");
  const [error, setError] = useState<{
    at: ShareSection;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [turningOff, setTurningOff] = useState(false);
  const [removing, setRemoving] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const [teamTarget, setTeamTarget] = useState("");
  const [pending, startTransition] = useTransition();

  async function reload() {
    try {
      const next = await getShareState(docId);
      if (!next) {
        setError({
          at: "load",
          message:
            "Couldn't load sharing settings. You may no longer have access to this doc.",
        });
      }
      setState(next);
    } catch (error) {
      unstable_rethrow(error);
      setError({
        at: "load",
        message: failureText("Couldn't load sharing settings", error),
      });
    }
  }

  const errorAt = (at: ShareSection) =>
    error?.at === at ? error.message : null;

  /** Runs a change and reloads. A returned string is an error, shown inline
   * in the section the change was made in. */
  function run(at: ShareSection, task: () => Promise<unknown>) {
    setError(null);
    startTransition(async () => {
      try {
        const message = await task();
        if (typeof message === "string") setError({ at, message });
      } catch (error) {
        unstable_rethrow(error);
        setError({ at, message: failureText("Something went wrong", error) });
      }
      await reload();
    });
  }

  const linkUrl =
    state?.linkToken && typeof window !== "undefined"
      ? `${window.location.origin}/share/${state.linkToken}`
      : "";

  function changeLink(on: boolean) {
    run("link", async () => {
      const result = await setLinkEnabled(docId, on);
      if (result.error) {
        return failureText("Couldn't change link sharing", result.error);
      }
      toast.info(on ? "Link sharing on" : "Link sharing off", {
        description: on
          ? `Anyone with the link can view this ${state?.folder ? "folder" : "doc"}.`
          : "The old link no longer works.",
      });
    });
  }

  async function copyLink() {
    if (!linkUrl) return;
    if (!(await toast.copied(linkUrl, "Link copied"))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setError(null);
          void reload();
        }
      }}
    >
      <DialogTrigger
        render={
          // Icon-only on phones, so the doc header fits at 360px.
          <Button
            variant="outline"
            className="size-10 sm:w-auto sm:px-3.5 md:h-8"
            aria-label="Share"
          >
            <ArrowUpRightIcon data-icon="inline-start" />
            <span className="hidden sm:inline">Share</span>
          </Button>
        }
      />
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-xl p-0 sm:max-w-120">
        <DialogHeader className="gap-1 px-5 pt-5 pr-14 sm:px-6 sm:pt-6">
          <DialogTitle className="text-lg font-extrabold tracking-tight">
            Share “
            {state?.title === "untitled" ? "Untitled" : (state?.title ?? "…")}”
          </DialogTitle>
          <DialogDescription>
            {state
              ? state.folder
                ? state.subDocs > 0
                  ? `Applies to this folder and the ${state.subDocs} ${state.subDocs === 1 ? "item" : "items"} in it.`
                  : "Applies to this folder and anything you add to it."
                : state.subDocs > 0
                  ? `Applies to this doc and its ${state.subDocs} sub-${state.subDocs === 1 ? "doc" : "docs"}.`
                  : "Applies to this doc."
              : "Loading…"}
          </DialogDescription>
        </DialogHeader>

        {state ? (
          <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            <InlineError message={errorAt("load")} />
            <div className="flex items-center gap-3 rounded-[9px] border p-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <GlobeIcon className="size-5 fill-primary/15" />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                  Who can see this
                </span>
                <span className="text-sm font-bold text-primary">
                  {audience(state)}
                </span>
              </div>
            </div>

            <section className="flex flex-col gap-2">
              {state.canManage ? (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!email.trim()) {
                      setError({
                        at: "people",
                        message: "Enter an email address to invite.",
                      });
                      emailField.current?.focus();
                      return;
                    }
                    run("people", async () => {
                      const result = await addShare(docId, email, role);
                      if (result.error) {
                        emailField.current?.focus();
                        return result.error;
                      }
                      toast.success(`Shared with ${email.trim()}`);
                      setEmail("");
                    });
                  }}
                >
                  <label
                    htmlFor="share-invite"
                    className="text-sm font-semibold"
                  >
                    Invite people
                  </label>
                  <div className="flex gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-1 rounded-xl border border-input bg-background pr-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
                      <Input
                        ref={emailField}
                        id="share-invite"
                        name="email"
                        type="email"
                        autoComplete="off"
                        spellCheck={false}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        aria-invalid={errorAt("people") !== null}
                        aria-describedby={
                          errorAt("people") ? "share-invite-error" : undefined
                        }
                        placeholder="Email address…"
                        className="h-10 min-w-0 flex-1 border-0 bg-transparent text-base shadow-none ring-0 focus-visible:ring-0 md:h-9 md:text-sm"
                      />
                      <ChoiceSelect
                        size="sm"
                        aria-label="Role"
                        className="w-auto shrink-0"
                        value={role}
                        onChange={setRole}
                        options={ROLE_OPTIONS}
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={pending}
                      className="h-10 px-4 md:h-9"
                    >
                      Invite
                    </Button>
                  </div>
                </form>
              ) : null}
              <div id="share-invite-error" className="contents">
                <InlineError message={errorAt("people")} />
              </div>
              <ul
                aria-label="People with access"
                className="-mx-2 flex flex-col"
              >
                <li className="flex items-center gap-3 rounded-xl p-2">
                  <Avatar name={state.owner.name} seed={state.owner.email} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">
                      {state.owner.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {state.owner.email}
                    </span>
                  </span>
                  <span className="shrink-0 pr-2 text-sm text-muted-foreground">
                    Owner
                  </span>
                </li>
                {state.people.map((person) => (
                  <li
                    key={person.userId}
                    className="flex items-center gap-3 rounded-xl p-2"
                  >
                    <Avatar name={person.name} seed={person.email} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">
                        {person.name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {person.email}
                      </span>
                    </span>
                    {state.canManage ? (
                      <span className="flex shrink-0 items-center gap-1">
                        <ChoiceSelect
                          size="sm"
                          aria-label={`Role for ${person.name}`}
                          className="w-auto"
                          value={person.role}
                          options={ROLE_OPTIONS}
                          onChange={(next) =>
                            run("people", async () => {
                              const result = await addShare(
                                docId,
                                person.email,
                                next,
                              );
                              if (result.error) {
                                return failureText(
                                  `Couldn't change access for ${person.name}`,
                                  result.error,
                                );
                              }
                              toast.success(`${person.name} can now ${next}`);
                            })
                          }
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-10 text-muted-foreground md:size-7"
                          aria-label={`Remove ${person.name}`}
                          onClick={() =>
                            setRemoving({
                              userId: person.userId,
                              name: person.name,
                            })
                          }
                        >
                          <Trash2Icon />
                        </Button>
                      </span>
                    ) : (
                      <span className="shrink-0 pr-2 text-sm text-muted-foreground">
                        Can {person.role}
                      </span>
                    )}
                  </li>
                ))}
                {state.inherited.map((person) => (
                  <li
                    key={`${person.userId}-${person.from}`}
                    className="flex items-center gap-3 rounded-xl p-2"
                  >
                    <Avatar name={person.name} seed={person.email} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">
                        {person.name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        From “{person.from}”
                      </span>
                    </span>
                    <span className="shrink-0 pr-2 text-sm text-muted-foreground">
                      Can {person.role}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
                General access
              </h3>

              <div
                className={cn(
                  "flex flex-col gap-3 rounded-[9px] border p-3",
                  state.linkToken && "border-primary ring-1 ring-primary",
                )}
              >
                <div className="flex items-center gap-3">
                  <LinkIcon
                    className={cn(
                      "size-4.5 shrink-0",
                      state.linkToken
                        ? "text-primary"
                        : "text-muted-foreground",
                    )}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold">
                      Anyone with the link
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {state.linkToken
                        ? "Can view. No account needed."
                        : `Off. Turning it on lets anyone with the link read ${state.folder ? "this folder and everything in it" : "this doc and its sub-docs"}. They can't edit.`}
                    </span>
                  </span>
                  <Switch
                    aria-label="Anyone with the link can view"
                    checked={Boolean(state.linkToken)}
                    disabled={!state.canManage || pending}
                    onCheckedChange={(checked) =>
                      checked ? changeLink(true) : setTurningOff(true)
                    }
                  />
                </div>
                <InlineError message={errorAt("link")} />
                {state.linkToken ? (
                  <Input
                    readOnly
                    value={linkUrl}
                    aria-label="Share link"
                    name="share-link"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-10 text-base md:h-9 md:text-sm"
                    onFocus={(event) => event.target.select()}
                  />
                ) : null}
              </div>

              {state.team ? (
                <div className="flex flex-col gap-3 rounded-[9px] border p-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-[0.625rem] font-bold text-warning">
                      {state.team.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">
                        {state.team.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Who in the team can open this{" "}
                        {state.folder ? "folder" : "doc"}
                      </span>
                    </span>
                  </div>
                  <ChoiceSelect
                    aria-label={`Access for everyone in ${state.team.name}`}
                    value={state.teamAccess}
                    disabled={!state.canManage || pending}
                    options={[
                      { value: "none", label: "Only people I add" },
                      { value: "view", label: "Everyone in the team can view" },
                      { value: "edit", label: "Everyone in the team can edit" },
                    ]}
                    onChange={(next) =>
                      run("team", async () => {
                        const ok = await setTeamAccess(docId, next);
                        if (!ok) {
                          return "Couldn't change team access. Only the author can do that.";
                        }
                        toast.success("Team access updated");
                      })
                    }
                  />
                  <InlineError message={errorAt("team")} />
                </div>
              ) : null}

              {state.canManage && !state.team && state.teams.length > 0 ? (
                <div className="flex flex-col gap-3 rounded-[9px] border p-3">
                  <div className="flex items-center gap-3">
                    <UsersIcon className="size-4.5 shrink-0 text-muted-foreground" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">
                        Move to a team
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Copies this{" "}
                        {state.folder
                          ? "folder and everything in it"
                          : "doc and its sub-docs"}{" "}
                        into the team so every member can find it. The original
                        stays in Personal.
                      </span>
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <ChoiceSelect
                      className="flex-1"
                      aria-label="Team"
                      value={teamTarget}
                      onChange={setTeamTarget}
                      options={[
                        { value: "", label: "Choose a team" },
                        ...state.teams.map((team) => ({
                          value: team.id,
                          label: team.name,
                        })),
                      ]}
                    />
                    <Button
                      variant="outline"
                      className="h-10 md:h-8"
                      disabled={!teamTarget || pending}
                      onClick={() =>
                        run("copy", async () => {
                          const team =
                            state.teams.find((t) => t.id === teamTarget)
                              ?.name ?? "the team";
                          const copy = copyDocToTeam(docId, teamTarget).then(
                            (result) => {
                              if ("error" in result) {
                                throw new Error(result.error);
                              }
                              return result.id;
                            },
                          );
                          toast.promise(copy, {
                            loading: `Copying to ${team}…`,
                            success: `Copied to ${team}`,
                            error: `Couldn't copy to ${team}`,
                          });
                          let id: string;
                          try {
                            id = await copy;
                          } catch (error) {
                            unstable_rethrow(error);
                            return failureText(
                              `Couldn't copy to ${team}`,
                              error,
                            );
                          }
                          const { error } =
                            await authClient.organization.setActive({
                              organizationId: teamTarget,
                            });
                          setOpen(false);
                          if (error) {
                            toast.failed(`Couldn't switch to ${team}`, error, {
                              description:
                                "The copy was made. Switch teams to find it.",
                            });
                            router.refresh();
                            return;
                          }
                          router.push(`/app/docs/${id}`);
                          router.refresh();
                        })
                      }
                    >
                      Copy
                    </Button>
                  </div>
                  <InlineError message={errorAt("copy")} />
                </div>
              ) : null}
            </section>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 px-5 py-4 empty:p-0 sm:px-6">
            {errorAt("load") ? (
              <>
                <InlineError message={errorAt("load")} />
                <Button
                  variant="outline"
                  className="h-10 md:h-9"
                  onClick={() => {
                    setError(null);
                    void reload();
                  }}
                >
                  Try again
                </Button>
              </>
            ) : null}
          </div>
        )}

        <div className="flex items-center gap-3 border-t px-5 py-3.5 sm:px-6">
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">Private notes are never shared</span>
          </span>
          <Button
            className="ml-auto h-10 md:h-9"
            disabled={!linkUrl}
            title={linkUrl ? undefined : "Turn on link access to copy a link"}
            onClick={copyLink}
          >
            {copied ? (
              <CheckIcon data-icon="inline-start" />
            ) : (
              <CopyIcon data-icon="inline-start" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
        <ConfirmDialog
          open={turningOff}
          onOpenChange={setTurningOff}
          title="Turn off link sharing?"
          description="The link stops working for everyone who has it. Turning sharing on again makes a new link."
          confirmLabel="Turn off"
          onConfirm={async () => {
            changeLink(false);
            return undefined;
          }}
        />
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(next) => !next && setRemoving(null)}
          title={`Remove ${removing?.name ?? "this person"}?`}
          description={`They lose access to this ${state?.folder ? "folder" : "doc"}. You can invite them again.`}
          confirmLabel="Remove"
          onConfirm={async () => {
            if (!removing) return;
            const ok = await removeShare(docId, removing.userId);
            if (!ok) {
              return `Couldn't remove ${removing.name}. Only the author can change who has access.`;
            }
            toast.success(`Removed ${removing.name}`);
            await reload();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
