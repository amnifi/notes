"use server";

import { z } from "zod";
import { getEffectiveAiSettings, getUserAiConfig, trustOf } from "@/lib/ai";
import { AiModelsError, listProviderModels } from "@/lib/ai-models";
import { AI_PROVIDERS, type AiProvider } from "@/lib/ai-settings";
import {
  type ChatSummary,
  deleteChat,
  getChat,
  listChats,
  type SavedChat,
  stopChatQuestions,
} from "@/lib/assistant-chats";
import type { AttachedFile } from "@/lib/assistant-picks";
import { listRecentDocs, searchContent } from "@/lib/docs";
import { listNotes } from "@/lib/notes";
import { decryptString } from "@/lib/secretbox";
import { getCurrentSession } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

const idSchema = z.string().uuid();

/** The signed-in user, unless an admin is viewing as them: chats are private. */
async function owner() {
  const { user, session } = await getCurrentSession();
  return session.impersonatedBy ? null : user;
}

/** The caller's saved assistant chats, newest first. */
export async function listAssistantChats(): Promise<ChatSummary[]> {
  const user = await owner();
  return user ? listChats(user.id) : [];
}

export async function loadAssistantChat(id: string): Promise<SavedChat | null> {
  const user = await owner();
  const parsed = idSchema.safeParse(id);
  if (!user || !parsed.success) return null;
  return getChat(user.id, parsed.data);
}

/** Saves the questions the user stopped, so they stay stopped. */
export async function stopAssistantQuestions(
  id: string,
  toolCallIds: string[],
): Promise<void> {
  const user = await owner();
  const parsed = idSchema.safeParse(id);
  const calls = z
    .array(z.string().min(1).max(200))
    .max(20)
    .safeParse(toolCallIds);
  if (!user || !parsed.success || !calls.success) return;
  await stopChatQuestions(user.id, parsed.data, calls.data);
}

export async function deleteAssistantChat(id: string): Promise<boolean> {
  const user = await owner();
  const parsed = idSchema.safeParse(id);
  if (!user || !parsed.success) return false;
  await deleteChat(user.id, parsed.data);
  return true;
}

const FILE_RESULTS = 12;

/**
 * Notes and docs to attach to a message (`/` in the composer): matches for
 * the query, or the most recently edited when it is empty.
 */
export async function findAssistantFiles(
  query: string,
): Promise<AttachedFile[]> {
  const user = await owner();
  if (!user) return [];
  const q = query.trim().slice(0, 200);
  if (q) {
    const hits = await searchContent(user.id, q, FILE_RESULTS);
    return hits.map(({ kind, id, title }) => ({ kind, id, title }));
  }
  const space = await getActiveSpace();
  const [notes, docs] = await Promise.all([
    listNotes(user.id, space, FILE_RESULTS),
    listRecentDocs(user.id, space, FILE_RESULTS),
  ]);
  return [
    ...notes.map((n) => ({ kind: "note" as const, ...n })),
    ...docs.map((d) => ({ kind: "doc" as const, ...d })),
  ]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, FILE_RESULTS)
    .map(({ kind, id, title }) => ({ kind, id, title }));
}

export type AssistantModels = {
  /** The text model from settings, used when nothing is picked. */
  fallback: { provider: AiProvider; model: string } | null;
  providers: {
    provider: AiProvider;
    models: { id: string; name: string | null }[];
    error?: string;
  }[];
};

/**
 * Text models the assistant can switch to: each provider with a key, its
 * models that write text (and can call tools, where the provider says). On
 * the server's free-only settings, only OpenRouter's free models.
 */
export async function listAssistantModels(): Promise<AssistantModels> {
  const user = await owner();
  if (!user) return { fallback: null, providers: [] };
  const [{ settings, fromApp, freeOnly }, config] = await Promise.all([
    getEffectiveAiSettings(user.id),
    getUserAiConfig(user.id),
  ]);
  const providers = await Promise.all(
    AI_PROVIDERS.filter(
      (provider) =>
        settings.providers[provider].apiKeyEncrypted &&
        (!freeOnly || provider === "openrouter"),
    ).map(async (provider) => {
      const { baseUrl, apiKeyEncrypted } = settings.providers[provider];
      try {
        const models = await listProviderModels(
          provider,
          baseUrl,
          apiKeyEncrypted ? decryptString(apiKeyEncrypted) : null,
          trustOf(fromApp.models),
        );
        return {
          provider,
          models: models
            .filter(
              (m) =>
                m.kinds.includes("text") &&
                m.tools !== false &&
                (!freeOnly || m.free),
            )
            .map(({ id, name }) => ({ id, name })),
        };
      } catch (error) {
        return {
          provider,
          models: [],
          error:
            error instanceof AiModelsError
              ? error.message
              : "Couldn't load models.",
        };
      }
    }),
  );
  const text = config.text;
  return {
    fallback: text ? { provider: text.provider, model: text.model } : null,
    providers,
  };
}
