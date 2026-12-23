import { Suspense } from "react";
import { NotesListSkeleton } from "@/components/notes-list/notes-list";
import { NotesListData } from "@/components/notes-list/notes-list-data";
import { NotesShell } from "@/components/notes-list/notes-shell";

export default function NotesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <NotesShell
      list={
        <Suspense fallback={<NotesListSkeleton />}>
          <NotesListData />
        </Suspense>
      }
    >
      {children}
    </NotesShell>
  );
}
