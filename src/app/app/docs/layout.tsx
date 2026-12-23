import { Suspense } from "react";
import { DocTabs } from "@/components/docs/doc-tabs";

/**
 * Docs pages share the strip of open doc tabs (desktop). While it shows,
 * `--header-height` grows by its height, so the editor's bar, toolbar and
 * contents rail stick below it instead of under it.
 */
export default function DocsLayout({ children }: LayoutProps<"/app/docs">) {
  return (
    <div className="flex min-w-0 flex-1 flex-col md:has-[[data-doc-tabs]]:[--header-height:--spacing(7)]">
      <Suspense fallback={null}>
        <DocTabs />
      </Suspense>
      {children}
    </div>
  );
}
