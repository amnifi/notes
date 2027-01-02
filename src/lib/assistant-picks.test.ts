import assert from "node:assert/strict";
import { test } from "node:test";
import { safeValidateUIMessages } from "ai";
import {
  messageMetadataSchema,
  normalizeChatHistory,
  readMetadata,
} from "./assistant-picks";

const files = [
  { kind: "note", id: "n", title: "Meeting" },
  { kind: "doc", id: "d", title: "Agenda" },
];
const turn = (id: string, tools: string[]) => ({
  id,
  role: "user",
  parts: [{ type: "text", text: "Read my pages" }],
  metadata: { tools, files, agent: true },
});
const reply = {
  id: "reply",
  role: "assistant",
  parts: [{ type: "text", text: "Done" }],
};
const validate = (messages: unknown[]) =>
  safeValidateUIMessages({
    messages: normalizeChatHistory(messages),
    metadataSchema: messageMetadataSchema,
  });

test("saved chats retain note and doc attachments and active picks", async () => {
  const saved = turn("old", ["search", "reminders"]);
  const current = turn("new", ["create_doc"]);
  const result = await validate([saved, reply, current]);
  assert.ok(result.success);
  const expected = { tools: ["search"], files, agent: true };
  assert.deepEqual(result.data[0].metadata, expected);
  assert.deepEqual(readMetadata(saved.metadata), expected);
  assert.deepEqual(result.data[2].metadata, current.metadata);
  assert.deepEqual(saved.metadata.tools, ["search", "reminders"]);
  assert.ok(
    (await validate([turn("old", ["reminders"]), reply, current])).success,
  );
});

test("retired picks cannot activate tools and unrelated invalid history still fails", async () => {
  const retired = turn("new", ["reminders"]);
  assert.equal((await validate([retired])).success, false);
  assert.equal((await validate([retired, reply])).success, false);
  assert.equal(
    (
      await validate([
        turn("old", ["unknown", "reminders"]),
        reply,
        turn("new", []),
      ])
    ).success,
    false,
  );
});
