import { Fragment, type Ref } from "react";
import { cn } from "@/lib/utils";

type SourceLine = { text: string; heading: number | null; code: boolean };

/** Splits Markdown into lines, marking headings (H1–H3) and fenced code. */
export function parseSource(source: string) {
  let fence: string | null = null;
  return source.split("\n").map((text): SourceLine => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
    if (fence) {
      if (marker?.startsWith(fence)) fence = null;
      return { text, heading: null, code: true };
    }
    if (marker) {
      fence = marker;
      return { text, heading: null, code: true };
    }
    const heading = /^(#{1,3})\s+\S/.exec(text);
    return { text, heading: heading ? heading[1].length : null, code: false };
  });
}

/** Heading text from a Markdown heading line, without its `#` markers. */
export function headingText(line: string) {
  return line
    .replace(/^#{1,3}\s+/, "")
    .replace(/\s+#+\s*$/, "")
    .trim();
}

/**
 * An invisible copy of the source textarea's text, laid over it with the same
 * font and wrapping, so the table of contents and minimap can find where each
 * line sits. Line `i` is the element with `data-line="i"`.
 */
export function SourceMirror({
  source,
  className,
  ref,
}: {
  source: string;
  /** Must match the textarea's font, size and wrapping. */
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        "pointer-events-none invisible absolute inset-x-0 top-0 break-words whitespace-pre-wrap",
        className,
      )}
    >
      {parseSource(source).map((line, index) => (
        // Lines have no identity beyond their place.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <Fragment key={index}>
          {index > 0 ? "\n" : null}
          <span
            data-line={index}
            className={cn(
              line.heading !== null && "text-primary",
              line.code && "text-muted-foreground",
            )}
          >
            {line.text}
          </span>
        </Fragment>
      ))}
    </div>
  );
}
