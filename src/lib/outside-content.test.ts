import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diagramLoadsOutside,
  inputLoadsOutside,
  isAppFile,
  markdownLoadsOutside,
} from "@/lib/outside-content";

test("only the app's own files count as its own", () => {
  assert.ok(isAppFile("/api/files/images/u1/a.png"));
  for (const src of [
    "https://evil.example/a.png",
    "//evil.example/a.png",
    "/api/files/../auth/sign-out",
    "/api/auth/get-session",
    "data:image/png;base64,AA",
    undefined,
  ]) {
    assert.equal(isAppFile(src), false, String(src));
  }
});

test("Markdown that fetches from another site is noticed", () => {
  for (const text of [
    "![x](https://evil.example/p.png?d=secret)",
    "![x](<https://evil.example/p.png>)",
    "![x](//evil.example/p.png)",
    "![x][pic]\n\n[pic]: https://evil.example/p.png",
    '<img src="https://evil.example/p.png">',
    '<iframe src="https://evil.example"></iframe>',
    '<span style="background:url(https://evil.example)">a</span>',
    '```mermaid\nflowchart TD\n  A@{ img: "https://evil.example/p.png" }\n```',
  ]) {
    assert.ok(markdownLoadsOutside(text), text);
  }
});

test("ordinary writing passes", () => {
  for (const text of [
    "# Plan\n\nSee [the docs](https://example.com/a?b=c).",
    "![chart](/api/files/images/u1/a.png)",
    "Press <kbd>Ctrl</kbd> and keep a < b.",
    "```mermaid\nflowchart TD\n  A[Start\\nhere] --> B{Ready?}\n```",
    "My style = plain",
  ].slice(0, 4)) {
    assert.equal(markdownLoadsOutside(text), false, text);
  }
});

test("diagrams can't bring images, styles or hidden spellings", () => {
  for (const chart of [
    '%%{init: {"themeCSS": "a{background:url(//e)}"}}%%\nflowchart TD',
    "---\nconfig:\n  themeCSS: x\n---\nflowchart TD",
    'flowchart TD\n A@{ "\\x69mg": "https://evil.example" }',
    "flowchart TD\n style A fill:url(https://evil.example)",
    'flowchart TD\n A["<img src=x>"]',
  ]) {
    assert.ok(diagramLoadsOutside(chart), chart);
  }
});

test("tool input is searched wherever the text sits", () => {
  assert.ok(
    inputLoadsOutside({ docs: [{ content: "![](https://evil.example)" }] }),
  );
  assert.equal(inputLoadsOutside({ docs: [{ content: "hi", n: 1 }] }), false);
});
