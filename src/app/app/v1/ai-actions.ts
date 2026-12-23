"use server";

import { z } from "zod";
import { getUserAiConfig } from "@/lib/ai";
import { AI_EDITS, type AiEdit } from "@/lib/ai-edits";
import { AiTextError, generateText } from "@/lib/ai-text";
import { secretboxConfigured } from "@/lib/secretbox";
import { getCurrentSession } from "@/lib/session";
import { overUsageLimit } from "@/lib/usage-limit";

type AiEditResult =
  | { ok: true; text: string }
  /** `setup` when the fix is picking a model in AI settings. */
  | { ok: false; error: string; setup: boolean };

const SELECTION_MAX = 20_000;
const INSTRUCTION_MAX = 500;

const inputSchema = z.object({
  edit: z.enum(Object.keys(AI_EDITS) as [AiEdit, ...AiEdit[]]),
  text: z.string().trim().min(1).max(SELECTION_MAX),
  instruction: z.string().trim().max(INSTRUCTION_MAX).optional(),
});

const SYSTEM = [
  "You edit a passage the user selected in their notes app.",
  "The passage is Markdown. Keep its Markdown structure (headings, lists, links, code, emphasis) unless the task says otherwise.",
  "Keep the passage's language. Don't add facts.",
  "Reply with the edited passage only: no preamble, no explanation, no surrounding quotes or code fences.",
].join(" ");

/** A model that wraps its whole answer in a fence or quotes gets it unwrapped. */
function unwrap(text: string): string {
  const trimmed = text.trim();
  const fence = /^```(?:markdown|md)?\n([\s\S]*?)\n```$/.exec(trimmed);
  return fence ? fence[1].trim() : trimmed;
}

/** Rewrites a selection with the caller's own text model. */
export async function editSelection(input: {
  edit: string;
  text: string;
  instruction?: string;
}): Promise<AiEditResult> {
  const { user, session } = await getCurrentSession();
  // Keys belong to their owner: viewing as someone can't spend theirs.
  if (session.impersonatedBy) {
    return {
      ok: false,
      error: "AI isn't available while viewing as someone.",
      setup: false,
    };
  }
  if (!secretboxConfigured()) {
    return {
      ok: false,
      error: "AI isn't available on this server yet.",
      setup: false,
    };
  }

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        input.text.length > SELECTION_MAX
          ? "That selection is too long for AI. Select less text."
          : "Select some text first.",
      setup: false,
    };
  }
  const { edit, text, instruction } = parsed.data;
  if (edit === "custom" && !instruction) {
    return { ok: false, error: "Say how to change the text.", setup: false };
  }

  const target = (await getUserAiConfig(user.id)).text;
  if (!target) {
    return {
      ok: false,
      error: "Pick a text model in AI settings to edit with AI.",
      setup: true,
    };
  }

  const over = await overUsageLimit(user.id, "aiEdit");
  if (over) return { ok: false, error: over, setup: false };

  const task =
    edit === "custom" ? (instruction as string) : AI_EDITS[edit].prompt;
  try {
    const result = await generateText(target, {
      system: SYSTEM,
      user: `Task: ${task}\n\n<passage>\n${text}\n</passage>`,
    });
    return { ok: true, text: unwrap(result) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AiTextError
          ? error.message
          : "Couldn't get an answer from the AI.",
      setup: false,
    };
  }
}
