import assert from "node:assert/strict";
import { test } from "node:test";
import { gutterWidth, parseFence, withLanguage } from "./code-fence";

test("a plain language has no filename", () => {
  assert.deepEqual(parseFence("ts"), {
    language: "ts",
    meta: "",
    filename: null,
  });
  assert.deepEqual(parseFence(null), {
    language: "",
    meta: "",
    filename: null,
  });
});

test("reads a filename only when the fence names one", () => {
  assert.equal(parseFence('ts title="a b.ts"').filename, "a b.ts");
  assert.equal(parseFence("bash filename=run.sh").filename, "run.sh");
  assert.equal(parseFence("python {linenos}").filename, null);
  assert.equal(parseFence("title=x.txt").language, "");
});

test("picking a language keeps the rest of the info string", () => {
  assert.equal(
    withLanguage('ts title="a.ts"', "python"),
    'python title="a.ts"',
  );
  assert.equal(withLanguage('ts title="a.ts"', ""), 'text title="a.ts"');
  assert.equal(withLanguage("ts", ""), null);
  assert.equal(withLanguage(null, "go"), "go");
});

test("the gutter fits the widest line number", () => {
  assert.equal(gutterWidth(9), gutterWidth(99));
  assert.ok(gutterWidth(1000) > gutterWidth(999));
});
