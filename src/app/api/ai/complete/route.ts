import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getEffectiveAiSettings, getUserAiConfig } from "@/lib/ai";
import { AiTextError, generateText } from "@/lib/ai-text";
import { auth } from "@/lib/auth";
import { secretboxConfigured } from "@/lib/secretbox";
import { overUsageLimit } from "@/lib/usage-limit";

/** A suggestion is a few words to a sentence; more would only be cut. */
const MAX_TOKENS = 60;

const bodySchema = z.object({
  /** The text up to the cursor; the browser sends only its tail. */
  before: z.string().min(1).max(4000),
  after: z.string().max(1000).optional(),
  title: z.string().max(300).optional(),
});

const SYSTEM = [
  "You are the autocomplete of a notes app.",
  "The user is typing; continue their text at <cursor/> with what they would most likely write next: a few words, at most the rest of the sentence.",
  "Match their language, tone and formatting. Don't repeat text that is already there, and don't add facts you can't infer.",
  "Start with a space when the continuation begins a new word.",
  "Reply with the continuation only: no quotes, no explanation. Reply with nothing if no continuation fits.",
].join(" ");

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

/**
 * One inline suggestion for the editor, from the user's autocomplete model
 * (or their text model). Not a server action: those run one at a time, and
 * a suggestion must never hold up a note's save.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return error("Not signed in", 401);
  // Keys belong to their owner: viewing as someone can't spend theirs.
  if (session.session.impersonatedBy || !secretboxConfigured()) {
    return error("Autocomplete isn't available.", 403);
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Invalid request", 400);
  const { before, after, title } = parsed.data;

  const [settings, config] = await Promise.all([
    getEffectiveAiSettings(session.user.id).then((r) => r.settings),
    getUserAiConfig(session.user.id),
  ]);
  const target = config.autocomplete;
  if (!settings.features.autocomplete || !target) {
    return error("Autocomplete is off.", 403);
  }
  const over = await overUsageLimit(session.user.id, "autocomplete");
  if (over) return error(over, 429);

  const context = [
    title ? `<title>${title}</title>` : null,
    `<text>${before}<cursor/>${after ?? ""}</text>`,
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const text = await generateText(
      target,
      { system: SYSTEM, user: context },
      { maxTokens: MAX_TOKENS, signal: request.signal, partial: true },
    );
    return NextResponse.json(
      { text },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (cause) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return error(
      cause instanceof AiTextError
        ? cause.message
        : "Couldn't get a suggestion.",
      502,
    );
  }
}
