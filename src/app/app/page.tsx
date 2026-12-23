import type { Metadata } from "next";
import { Suspense } from "react";
import { WindowToolbar } from "@/components/app/window-toolbar";
import {
  HomeHero,
  HomeHeroSkeleton,
  HomeItems,
  HomeItemsSkeleton,
} from "@/components/home/home-items";
import { ResumeLastPage } from "@/components/home/resume-last-page";
import { RemindersHomeSkeleton } from "@/components/reminders/reminders-home";
import { RemindersHomeData } from "@/components/reminders/reminders-home-data";
import { REVISE_ENABLED } from "@/lib/features";

export const metadata: Metadata = { title: "Home" };

/**
 * Home is reminders: category filter chips, then what's due and upcoming.
 * While Revise is hidden it greets you (date, time of day, quick actions),
 * then lists pinned and recent notes and docs as open lists.
 * Desktop opens on the page you last had open instead, on launch.
 */
export default function AppPage({ searchParams }: PageProps<"/app">) {
  if (!REVISE_ENABLED) {
    return (
      <>
        <WindowToolbar title="Home" />
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-5 pt-4 pb-12 sm:px-6 sm:pt-10 md:pt-12 lg:px-8">
          <ResumeLastPage />
          <Suspense fallback={<HomeHeroSkeleton />}>
            <HomeHero />
          </Suspense>
          <Suspense fallback={<HomeItemsSkeleton />}>
            <HomeItems />
          </Suspense>
        </div>
      </>
    );
  }
  return (
    <>
      <WindowToolbar title="Home" />
      <div className="mx-auto flex w-full max-w-4xl flex-col px-4 pt-5 sm:px-6 sm:pt-8 md:pt-6 lg:px-8 pb-10">
        <ResumeLastPage />
        <Suspense fallback={<RemindersHomeSkeleton />}>
          <RemindersHomeData searchParams={searchParams} home />
        </Suspense>
      </div>
    </>
  );
}
