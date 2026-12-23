"use client";

import { CopyIcon, ExternalLinkIcon, PanelTopOpenIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MenuAction, RowContextMenu } from "@/components/app/row-menu";
import { toast } from "@/components/ui/toast";

/** A tag on the Tags page; right-click or long-press for its menu. */
export function TagChip({ tag, count }: { tag: string; count: number }) {
  const router = useRouter();
  const href = `/app/v1/tags/${encodeURIComponent(tag)}`;
  const actions: MenuAction[] = [
    { label: "Open", icon: <ExternalLinkIcon />, run: () => router.push(href) },
    {
      label: "Open in new tab",
      icon: <PanelTopOpenIcon />,
      run: () => window.open(href, "_blank", "noopener"),
    },
    {
      label: "Copy tag",
      icon: <CopyIcon />,
      run: () => void toast.copied(`#${tag}`, "Tag copied"),
    },
  ];
  return (
    <RowContextMenu
      actions={actions}
      render={<li className="hue-tags rounded-full" />}
    >
      <Link
        href={href}
        className="pressable flex h-10 items-center gap-1.5 rounded-full border bg-card pr-1.5 pl-3.5 text-sm font-bold outline-none hover:border-tags/40 hover:bg-tags/8 focus-visible:ring-3 focus-visible:ring-ring/40 in-data-popup-open:bg-muted sm:h-9"
      >
        <span className="font-extrabold text-hue">#</span>
        {tag}
        <span className="ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-hue-soft px-1.5 text-[11px] font-extrabold text-hue tabular-nums">
          {count}
        </span>
      </Link>
    </RowContextMenu>
  );
}
