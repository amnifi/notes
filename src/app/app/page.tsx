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

export const metadata: Metadata = { title: "Home" };

export default function AppPage() {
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
