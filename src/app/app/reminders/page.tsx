import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { RemindersHomeSkeleton } from "@/components/reminders/reminders-home";
import { RemindersHomeData } from "@/components/reminders/reminders-home-data";
import { REVISE_ENABLED } from "@/lib/features";

export const metadata: Metadata = { title: "Revise" };

/** All reminders by when they're due, with `?category=` for one category. */
export default function RemindersPage({
  searchParams,
}: PageProps<"/app/reminders">) {
  // Revise is hidden: old links and notifications land on Home.
  if (!REVISE_ENABLED) redirect("/app");
  return (
    <>
      <WindowToolbar title="Revise" />
      <div className="mx-auto flex w-full max-w-4xl flex-col px-4 pt-5 pb-10 sm:px-6 sm:pt-8 md:pt-6 lg:px-8">
        <Suspense fallback={<RemindersHomeSkeleton />}>
          <RemindersHomeData searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
