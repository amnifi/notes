/** The selection edits the editor's AI menu offers, with their prompts. */
export const AI_EDITS = {
  fix: {
    label: "Fix spelling & grammar",
    prompt:
      "Fix spelling, grammar and punctuation. Change nothing else: keep the wording, tone and meaning.",
  },
  improve: {
    label: "Improve writing",
    prompt:
      "Rewrite it to read more clearly and smoothly, keeping the meaning and roughly the same length.",
  },
  shorter: {
    label: "Make shorter",
    prompt: "Make it more concise, keeping the key points.",
  },
  longer: {
    label: "Make longer",
    prompt: "Expand it with more detail and explanation, staying on topic.",
  },
  professional: {
    label: "More professional",
    prompt: "Rewrite it in a clear, professional tone.",
  },
  casual: {
    label: "More casual",
    prompt: "Rewrite it in a friendly, casual tone.",
  },
  /** The home composer's one-click cleanup of a quick note. */
  tidy: {
    label: "Tidy up note",
    prompt: [
      "This is a quick note jotted down in a hurry. Turn it into a clean, easy-to-scan note.",
      "Start with a short title line, '# Title', of at most eight words.",
      "Fix spelling, grammar and punctuation.",
      "Split run-on thoughts into short paragraphs or bullet points.",
      "Turn anything the writer has to do into to-do items: '- [ ] task'.",
      "Keep every fact, name, date, number and link; don't add anything new.",
      "Keep the writer's voice and language. Keep it short: a quick note stays a quick note.",
    ].join(" "),
  },
  custom: { label: "Custom", prompt: "" },
} as const;

export type AiEdit = keyof typeof AI_EDITS;
