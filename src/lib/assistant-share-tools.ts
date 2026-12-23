import { tool } from "ai";
import { z } from "zod";
import { teamAccessLevels } from "@/db/schema";
import { BATCH_MAX, batchIds, eachItem } from "@/lib/assistant-batch";
import {
  copyDocToTeam,
  docShareState,
  setDocLink,
  setDocTeamAccess,
  shareDoc,
  unshareDoc,
} from "@/lib/doc-sharing";

const id = z.string().min(1).max(100);
/** Most docs one sharing call changes. */
const SHARE_MAX = 20;

const confirmTitles = z
  .array(z.string().max(300))
  .max(BATCH_MAX)
  .describe(
    "Their titles, in the same order as ids, shown to the user when confirming.",
  );

const docUrl = (docId: string) => `/app/docs/${docId}`;
const linkUrl = (token: string | null) => (token ? `/share/${token}` : null);

/**
 * Server-only: the assistant's tools for who can open a doc (people, the
 * team, the public link) and copying a Personal doc into a team, with the
 * share dialog's rules: only a doc's author changes its access.
 */
export function shareTools(userId: string) {
  return {
    doc_sharing: tool({
      description:
        "See who can open one or more docs: the author, people it's shared with (and shares inherited from a parent doc), what the team may do, whether the public read-only link is on, whether the user can change it, and the teams a Personal doc could be copied into.",
      inputSchema: z.object({ ids: batchIds(id, SHARE_MAX) }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const state = await docShareState(userId, docId);
            if (!state)
              return { error: "No doc with that id the user can open." };
            return {
              id: docId,
              title: state.title,
              url: docUrl(docId),
              canManage: state.canManage,
              owner: state.owner,
              subDocs: state.subDocs,
              team: state.team
                ? { ...state.team, access: state.teamAccess }
                : null,
              publicLink: linkUrl(state.linkToken),
              people: state.people.map(({ name, email, role }) => ({
                name,
                email,
                role,
              })),
              inherited: state.inherited.map(({ name, email, role, from }) => ({
                name,
                email,
                role,
                from,
              })),
              ...(state.team ? {} : { teams: state.teams }),
            };
          },
        ),
    }),

    share_doc: tool({
      description:
        "Change who can open one or more docs, the same change for each: share with people by email (view or edit; they need an account and get a notification), stop sharing with people, set what the team may do (team docs only), or turn the public read-only link on or off. Access covers sub-docs too. Only the doc's author can. The user is asked to confirm once for the whole batch.",
      inputSchema: z.object({
        ids: batchIds(id, SHARE_MAX),
        titles: confirmTitles,
        add: z
          .array(
            z.object({
              email: z.string().trim().email().max(320),
              role: z.enum(["view", "edit"]),
            }),
          )
          .max(20)
          .optional()
          .describe("People to share with, or to give a new role."),
        remove: z
          .array(z.string().trim().email().max(320))
          .max(20)
          .optional()
          .describe("Emails to stop sharing with."),
        teamAccess: z
          .enum(teamAccessLevels)
          .optional()
          .describe(
            "What members of the doc's team may do: none, view or edit.",
          ),
        publicLink: z
          .boolean()
          .optional()
          .describe(
            "true turns on a link anyone can view without signing in; false turns it off.",
          ),
      }),
      execute: async ({ ids, add, remove, teamAccess, publicLink }) => {
        if (
          !add?.length &&
          !remove?.length &&
          teamAccess === undefined &&
          publicLink === undefined
        ) {
          return {
            error: "Say what to change: add, remove, teamAccess or publicLink.",
          };
        }
        return eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const state = await docShareState(userId, docId);
            if (!state)
              return { error: "No doc with that id the user can open." };
            if (!state.canManage) {
              return { error: "Only the author can change who has access." };
            }
            const problems: string[] = [];
            for (const { email, role } of add ?? []) {
              const result = await shareDoc(userId, docId, email, role);
              if (result.error) problems.push(`${email}: ${result.error}`);
            }
            for (const email of remove ?? []) {
              const person = state.people.find(
                (p) => p.email.toLowerCase() === email.toLowerCase(),
              );
              if (!person) {
                const inherited = state.inherited.find(
                  (p) => p.email.toLowerCase() === email.toLowerCase(),
                );
                problems.push(
                  inherited
                    ? `${email}: shared on the parent doc "${inherited.from}"; change it there.`
                    : `${email}: isn't shared on it.`,
                );
                continue;
              }
              await unshareDoc(userId, docId, person.userId);
            }
            if (teamAccess !== undefined) {
              const changed = await setDocTeamAccess(userId, docId, teamAccess);
              if (!changed) problems.push("teamAccess: it isn't a team doc.");
            }
            let link = state.linkToken;
            if (publicLink !== undefined) {
              const result = await setDocLink(userId, docId, publicLink);
              link = result.token;
            }
            const after = await docShareState(userId, docId);
            return {
              id: docId,
              title: state.title,
              url: docUrl(docId),
              people: (after?.people ?? []).map(({ name, email, role }) => ({
                name,
                email,
                role,
              })),
              ...(after?.team ? { teamAccess: after.teamAccess } : {}),
              publicLink: linkUrl(link),
              ...(problems.length ? { problems } : {}),
            };
          },
        );
      },
    }),

    copy_doc_to_team: tool({
      description:
        "Copy one or more of the user's own Personal docs, with their sub-docs, into a team as new top-level docs open to the team. The originals stay in Personal. Team ids come from doc_sharing (its teams).",
      inputSchema: z.object({
        ids: batchIds(id, SHARE_MAX),
        teamId: id.describe("The team to copy them into."),
      }),
      execute: async ({ ids, teamId }) =>
        eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const copied = await copyDocToTeam(userId, docId, teamId);
            if ("error" in copied) return copied;
            return {
              id: copied.id,
              copiedFrom: docId,
              title: copied.title,
              url: docUrl(copied.id),
            };
          },
        ),
    }),
  };
}
