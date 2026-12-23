import { eq, inArray } from "drizzle-orm";
import {
  Building2Icon,
  ChevronRightIcon,
  FileTextIcon,
  FolderIcon,
  FolderPlusIcon,
  Link2Icon,
  LockIcon,
  type LucideIcon,
  PlusIcon,
  UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { addFolder, createDoc } from "@/app/app/docs/actions";
import { displayTitle } from "@/components/app/item-list";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { StatusPill } from "@/components/brand/primitives";
import { DocCardList } from "@/components/docs/doc-cards";
import { DocTabTracker } from "@/components/docs/doc-tabs";
import { ShareDialog } from "@/components/docs/share-dialog";
import { SpaceNotice } from "@/components/docs/space-notice";
import { Backlinks, BacklinksLink } from "@/components/notes/backlinks";
import {
  type Audience,
  EditorSkeleton,
  NoteEditor,
} from "@/components/notes/note-editor";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { docShare, organization } from "@/db/schema";
import { categoriesOf } from "@/lib/categories";
import { canEdit } from "@/lib/doc-access";
import { getDoc, isStarred, listSubDocs } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

export const metadata: Metadata = { title: "Doc" };

// The app chrome reads the pathname, which a `[id]` URL only has at request
// time; render on the server per request instead of prerendering a shell.
export const instant = false;

export default function DocPage({ params }: PageProps<"/app/docs/[id]">) {
  return (
    <Suspense fallback={<DocSkeleton />}>
      <DocLoader params={params} />
    </Suspense>
  );
}

async function DocLoader({
  params,
}: {
  params: PageProps<"/app/docs/[id]">["params"];
}) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  const found = await getDoc(id, user.id);
  if (!found) notFound();
  const { doc, access, chain } = found;
  const [starred, categories, active, docOrg, subDocs, shares] =
    await Promise.all([
      isStarred(user.id, "doc", doc.id),
      categoriesOf(user.id, "doc", [doc.id]),
      getActiveSpace(),
      doc.organizationId
        ? db
            .select({ name: organization.name })
            .from(organization)
            .where(eq(organization.id, doc.organizationId))
            .limit(1)
        : Promise.resolve([]),
      // Access on a doc covers its sub-docs, so list them all; people it was
      // shared with outside its space have no sidebar tree to browse.
      listSubDocs(doc.id),
      db
        .select({ userId: docShare.userId })
        .from(docShare)
        .where(
          inArray(
            docShare.docId,
            chain.map((row) => row.id),
          ),
        ),
    ]);
  const trail = [...chain].slice(1).reverse();
  const editable = canEdit(access);
  const orgName = docOrg[0]?.name ?? "Personal";
  const teamAccess = chain.find((row) => row.teamAccess !== "none")?.teamAccess;
  const people = new Set(shares.map((share) => share.userId)).size;
  const audience: Audience[] = [
    ...(teamAccess && doc.organizationId
      ? [
          {
            kind: "team" as const,
            label: `Anyone in ${orgName} can ${teamAccess === "edit" ? "edit" : "view"}`,
          },
        ]
      : []),
    ...(people
      ? [
          {
            kind: "people" as const,
            label: `${people} ${people === 1 ? "person" : "people"} you added`,
          },
        ]
      : []),
    ...(chain.some((row) => row.linkToken)
      ? [{ kind: "link" as const, label: "Anyone with the link can view" }]
      : []),
  ];
  const elsewhere = (doc.organizationId ?? null) !== (active?.id ?? null);

  if (doc.isFolder) {
    return (
      <>
        <DocTabTracker id={doc.id} title={doc.title} folder />
        <WindowToolbar title={displayTitle(doc.title)} />
        <FolderView
          folder={{ id: doc.id, title: doc.title }}
          trail={trail}
          items={subDocs}
          editable={editable}
          audience={audience}
        />
      </>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col">
      <DocTabTracker id={doc.id} title={doc.title} />
      {elsewhere ? (
        <div className="mx-auto w-full max-w-190 px-4 pt-4 sm:px-6 lg:px-12">
          <SpaceNotice
            docSpace={{ id: doc.organizationId, name: orgName }}
            activeSpace={active?.name ?? "Personal"}
          />
        </div>
      ) : null}
      <NoteEditor
        // A fresh editor per doc, so autosave state never leaks across docs.
        key={doc.id}
        kind="doc"
        note={{ id: doc.id, title: doc.title, content: doc.content }}
        trail={trail.map(({ id, title }) => ({ id, title }))}
        madeFromNote={doc.fromNote}
        readOnly={!editable}
        canTrash={access === "owner"}
        starred={starred}
        categories={categories.get(doc.id) ?? []}
        spaceName={orgName}
        audience={audience}
        updatedAt={doc.updatedAt.toISOString()}
        subDocCount={subDocs.length}
        backlinks={
          <Suspense key="backlinks" fallback={null}>
            <Backlinks userId={user.id} title={doc.title} selfId={doc.id} />
          </Suspense>
        }
        backlinksRail={
          <Suspense key="backlinks-rail" fallback={null}>
            <BacklinksLink userId={user.id} title={doc.title} selfId={doc.id} />
          </Suspense>
        }
        subDocsRail={
          subDocs.length > 0 || editable ? (
            <SubDocsRail docId={doc.id} subDocs={subDocs} editable={editable} />
          ) : null
        }
      >
        {subDocs.length > 0 || editable ? (
          <section
            id="sub-docs"
            aria-labelledby="sub-docs-title"
            className="flex scroll-mt-20 flex-col gap-3 pt-4"
          >
            <h2
              id="sub-docs-title"
              className="flex items-center gap-2 text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
            >
              <FileTextIcon
                aria-hidden="true"
                className="size-3.5 fill-docs/15 text-docs"
              />
              Sub-docs
              {subDocs.length > 0 ? (
                <span className="rounded-full bg-docs/12 px-2 py-0.5 text-docs tabular-nums">
                  {subDocs.length}
                </span>
              ) : null}
            </h2>
            <DocCardList
              variant="sub"
              items={subDocs}
              editable={editable}
              parentId={doc.id}
            />
          </section>
        ) : null}
      </NoteEditor>
    </div>
  );
}

const audienceIcons: Record<Audience["kind"], LucideIcon> = {
  team: Building2Icon,
  people: UsersIcon,
  link: Link2Icon,
};

/** A folder has no body: its page lists what's in it, who can open it and
 * Share. Renaming, moving and trashing it happen in the Docs tree. */
function FolderView({
  folder,
  trail,
  items,
  editable,
  audience,
}: {
  folder: { id: string; title: string };
  trail: { id: string; title: string }[];
  items: { id: string; title: string; folder: boolean }[];
  editable: boolean;
  audience: Audience[];
}) {
  const title = displayTitle(folder.title);
  return (
    <div className="mx-auto flex w-full max-w-200 flex-col gap-6 px-4 pt-6 pb-10 sm:px-6 sm:pt-10 md:pt-6">
      <header className="flex flex-col gap-3">
        {trail.length > 0 ? (
          <nav
            aria-label="Folder path"
            className="flex min-w-0 flex-wrap items-center gap-1 text-sm text-muted-foreground"
          >
            {trail.map((crumb) => (
              <span key={crumb.id} className="flex min-w-0 items-center gap-1">
                <Link
                  href={`/app/docs/${crumb.id}`}
                  className="truncate rounded-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  {displayTitle(crumb.title)}
                </Link>
                <ChevronRightIcon aria-hidden="true" className="size-3.5" />
              </span>
            ))}
          </nav>
        ) : null}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="flex min-w-0 items-center gap-3 text-[1.75rem]/tight font-extrabold tracking-tight sm:text-[2.25rem]/tight">
            <FolderIcon
              aria-hidden="true"
              className="size-7 shrink-0 fill-docs/15 text-docs"
            />
            <span className="truncate">{title}</span>
          </h1>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {editable ? (
              <form action={addFolder.bind(null, folder.id)}>
                <Button type="submit" variant="outline">
                  <FolderPlusIcon data-icon="inline-start" />
                  New folder
                </Button>
              </form>
            ) : null}
            {editable ? (
              <form action={createDoc.bind(null, folder.id)}>
                <Button type="submit" variant="outline">
                  <PlusIcon data-icon="inline-start" />
                  New doc
                </Button>
              </form>
            ) : null}
            <ShareDialog docId={folder.id} />
          </div>
        </div>
        <ul aria-label="Access" className="flex flex-wrap gap-2">
          {audience.length ? (
            audience.map((entry) => (
              <li key={entry.kind}>
                <StatusPill icon={audienceIcons[entry.kind]}>
                  {entry.label}
                </StatusPill>
              </li>
            ))
          ) : (
            <li>
              <StatusPill icon={LockIcon}>Only you</StatusPill>
            </li>
          )}
        </ul>
      </header>
      {items.length > 0 ? (
        <DocCardList variant="sub" items={items} editable={editable} />
      ) : (
        <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-muted-foreground">
          <p>
            This folder is empty.
            {editable ? " Add a doc or a folder to it." : null}
          </p>
          {editable ? (
            <form action={createDoc.bind(null, folder.id)}>
              <Button type="submit" size="lg">
                <PlusIcon data-icon="inline-start" />
                New doc
              </Button>
            </form>
          ) : (
            <Button
              variant="outline"
              size="lg"
              nativeButton={false}
              render={<Link href="/app/docs" />}
            >
              Go to docs
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Sub-docs under the contents rail, beside the paper from `64rem` up. */
function SubDocsRail({
  docId,
  subDocs,
  editable,
}: {
  docId: string;
  subDocs: { id: string; title: string }[];
  editable: boolean;
}) {
  return (
    <nav aria-label="Sub-docs" className="flex flex-col gap-3 border-t pt-4">
      <span className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
        Sub-docs
      </span>
      <ul className="flex flex-col gap-0.5">
        {subDocs.map((sub) => (
          <li key={sub.id}>
            <Link
              href={`/app/docs/${sub.id}`}
              title={displayTitle(sub.title)}
              className="flex items-center gap-2 rounded-lg py-1.5 text-sm font-semibold text-foreground/80 outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <FileTextIcon
                aria-hidden="true"
                className="size-4 shrink-0 fill-docs/15 text-docs"
              />
              <span className="truncate">{displayTitle(sub.title)}</span>
            </Link>
          </li>
        ))}
        {editable ? (
          <li>
            <form action={createDoc.bind(null, docId)}>
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg py-1.5 text-left text-sm font-semibold text-primary outline-none transition-colors hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <span className="flex size-5 shrink-0 items-center justify-center">
                  <PlusIcon aria-hidden="true" className="size-4" />
                </span>
                Add sub-doc
              </button>
            </form>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

function DocSkeleton() {
  return (
    <div className="flex w-full flex-1 flex-col">
      <div className="flex h-14 items-center gap-2 border-b px-4 sm:px-5 md:h-16">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="ml-auto h-7 w-20 rounded-full" />
        <Skeleton className="size-8 rounded-full" />
      </div>
      <div className="mx-auto flex w-full max-w-190 flex-col gap-4 px-4 pt-8 sm:px-6 sm:pt-10 lg:px-12">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-2/3 sm:h-11" />
        <Skeleton className="h-4 w-1/2" />
        <EditorSkeleton />
      </div>
    </div>
  );
}
