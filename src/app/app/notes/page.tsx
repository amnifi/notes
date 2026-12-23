import type { Metadata } from "next";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { NotesPlaceholder } from "@/components/notes-list/notes-board";

export const metadata: Metadata = { title: "Notes" };

/** The pane beside the list (md+) before a note is open. Its toolbar keeps
 * the list toggle (⌘B) and the Assistant inspector toggle reachable. */
export default function NotesPage() {
  return (
    <>
      <WindowToolbar />
      <NotesPlaceholder />
    </>
  );
}
