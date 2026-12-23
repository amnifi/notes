// Pure helpers, kept out of the "use client" doc-chrome module so server
// components (the doc page) can call them.

export function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
