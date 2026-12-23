"use client";

import { SquarePenIcon } from "lucide-react";
import {
  SidebarToggleButton,
  ToolbarSeparator,
  toolbarButtonClass,
} from "@/components/app/window-toolbar";
import { AssistantChat } from "./assistant-panel";
import { useAssistant } from "./assistant-provider";
import { ChatHistory } from "./chat-history";

const focusComposer = () =>
  document
    .querySelector<HTMLTextAreaElement>("[data-assistant-chat] textarea")
    ?.focus();

/**
 * The assistant as a page. Desktop: two panes beside the icon rail, the
 * saved chats on the left and the open chat on the right, each under a 42px
 * toolbar. Phones: the chat alone between the header and the tab bar, its
 * composer pinned above them (recent chats open from its header).
 */
export function AssistantPage() {
  const { chat, reset } = useAssistant();
  return (
    <div className="fixed inset-x-0 top-(--header-height) bottom-[calc(--spacing(16)+env(safe-area-inset-bottom))] flex min-h-0 md:static md:h-svh">
      <aside
        aria-label="Chats"
        className="hidden w-64 shrink-0 flex-col border-r bg-background md:flex"
      >
        <div className="flex h-10.5 shrink-0 items-center gap-2 border-b px-3">
          <SidebarToggleButton />
          <ToolbarSeparator />
          <h2 className="flex-1 truncate text-[0.8125rem] font-semibold">
            Chats
          </h2>
          <button
            type="button"
            aria-label="New chat"
            title="New chat"
            disabled={chat.messages.length === 0}
            onClick={() => {
              reset();
              focusComposer();
            }}
            className={toolbarButtonClass}
          >
            <SquarePenIcon aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
          <ChatHistory live onOpened={focusComposer} />
        </div>
      </aside>
      <section
        aria-label="Chat"
        className="flex min-w-0 flex-1 flex-col bg-background"
      >
        <h1 className="sr-only">Assistant</h1>
        <AssistantChat page />
      </section>
    </div>
  );
}
