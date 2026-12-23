import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EyeIcon,
  FileTextIcon,
  FolderIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { PublicDoc } from "@/components/docs/public-doc";
import { Logo, LogoMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { getLinkedDoc } from "@/lib/doc-access";
import { listSubDocs } from "@/lib/docs";

export const metadata: Metadata = {
  title: "Shared doc",
  robots: { index: false, follow: false },
};

export const instant = false;

export default function SharedDocPage({
  params,
  searchParams,
}: PageProps<"/share/[token]">) {
  return (
    <Suspense>
      <Loader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Loader({
  params,
  searchParams,
}: {
  params: PageProps<"/share/[token]">["params"];
  searchParams: PageProps<"/share/[token]">["searchParams"];
}) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const docId = typeof query.doc === "string" ? query.doc : undefined;
  const found = await getLinkedDoc(token, docId);
  if (!found) notFound();
  const subDocs = await listSubDocs(found.doc.id);

  const rootTitle =
    found.root.title === "untitled" ? "Untitled" : found.root.title;

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b bg-background pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <Link
            href="/"
            aria-label="Notes home"
            className="min-w-0 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <Logo />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              nativeButton={false}
              className="hidden h-9 sm:inline-flex"
              render={<Link href="/signup" />}
            >
              Make your own notes
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-8 pb-[max(--spacing(10),env(safe-area-inset-bottom))] sm:px-6 sm:pt-12">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {found.doc.id !== found.root.id ? (
            <Link
              href={`/share/${token}`}
              className="inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm font-semibold text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <ArrowLeftIcon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{rootTitle}</span>
            </Link>
          ) : null}
          <StatusPill tone="indigo" icon={EyeIcon}>
            Shared · read only
          </StatusPill>
        </div>
        <PublicDoc
          key={found.doc.id}
          title={found.doc.title === "untitled" ? "Untitled" : found.doc.title}
          content={found.doc.content}
        />
        {subDocs.length > 0 ? (
          <section
            aria-labelledby="sub-docs"
            className="flex flex-col gap-3 border-t pt-8"
          >
            <h2
              id="sub-docs"
              className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
            >
              {found.doc.isFolder ? "In this folder" : "Sub-docs"}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {subDocs.map((sub) => (
                <li key={sub.id} className="min-w-0">
                  <Link
                    href={`/share/${token}?doc=${sub.id}`}
                    className="group flex min-h-14 items-center gap-3 rounded-2xl border bg-card px-3 py-2 text-sm font-bold outline-none transition-[box-shadow,border-color] duration-(--motion-fast) hover:border-docs/40 hover:shadow-card focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <IconTile
                      icon={sub.folder ? FolderIcon : FileTextIcon}
                      tone="indigo"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {sub.title === "untitled" ? "Untitled" : sub.title}
                    </span>
                    <ArrowRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <aside className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center sm:p-6">
          <LogoMark className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold tracking-tight">
              Write it down now. Shape it later.
            </p>
            <p className="text-sm text-muted-foreground">
              Quick notes, nested docs and revisions in one calm place.
            </p>
          </div>
          <Button
            nativeButton={false}
            className="h-10 w-full sm:h-9 sm:w-auto"
            render={<Link href="/signup" />}
          >
            Make your own notes
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </aside>
      </main>
    </div>
  );
}
