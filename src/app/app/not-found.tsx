import { FileQuestionMarkIcon, HouseIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { DocTabGone } from "@/components/docs/doc-tabs";
import { ErrorState, errorActionClass } from "@/components/error-state";
import { Button } from "@/components/ui/button";

// Shown inside the app shell when a page calls notFound(), e.g. a deleted
// note or a doc the user can't access.
export default function AppNotFound() {
  return (
    <div className="flex flex-1 items-center px-4 py-12 sm:px-6 lg:px-8">
      <title>Not found · Notes</title>
      <DocTabGone />
      <ErrorState
        icon={FileQuestionMarkIcon}
        tone="violet"
        code="404"
        title="Nothing here"
        description="This page doesn't exist, was moved to trash, or you don't have access to it."
        actions={
          <>
            <Button
              nativeButton={false}
              className={errorActionClass}
              render={<Link href="/app" />}
            >
              <HouseIcon />
              Go to home
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              className={errorActionClass}
              render={<Link href="/app/v1/search" />}
            >
              <SearchIcon />
              Search
            </Button>
          </>
        }
      />
    </div>
  );
}
