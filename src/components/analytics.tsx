import Script from "next/script";
import { AnalyticsPerson } from "@/components/analytics-person";
import { analyticsPersonId } from "@/lib/session";
import { siteSettings } from "@/lib/site-settings";

/**
 * Never tracked: a tag's name and a shared doc's secret link are both part of
 * their page's address.
 */
const UNTRACKED = "/app/v1/tags,/share";

/**
 * The install's own analytics script, if it sets one. It must never get
 * `data-record-text`: titles and button labels here quote private content.
 */
export async function Analytics() {
  const { analytics } = await siteSettings();
  if (!analytics) return null;
  const person = analytics.linksPeople ? await analyticsPersonId() : null;
  return (
    <>
      <Script
        src={analytics.src}
        data-site={analytics.site}
        data-exclude={UNTRACKED}
        // On the tag too, so the first page view has it.
        data-distinct-id={person ?? undefined}
        strategy="afterInteractive"
      />
      <AnalyticsPerson id={person} />
    </>
  );
}
