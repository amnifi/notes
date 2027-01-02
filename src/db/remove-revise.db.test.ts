import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Client } from "pg";
import journal from "../../drizzle/meta/_journal.json";

const url = process.env.TEST_DATABASE_URL;

test("migration 0028 preserves notes, doc trees, pins, shares and category links", {
  skip: !url,
}, async () => {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("BEGIN");
    // Replay the real pre-removal schema without touching the migrated test tables.
    const schema = `"migration_${randomUUID()}"`;
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET LOCAL search_path TO ${schema}`);
    for (const entry of journal.entries) {
      if (entry.idx >= 28) break;
      const sql = await readFile(`drizzle/${entry.tag}.sql`, "utf8");
      await client.query(sql.replaceAll('"public".', `${schema}.`));
    }
    await client.query(`
      INSERT INTO "user"(id,name,email) VALUES ('u','Owner','owner@example.org'),('v','Viewer','viewer@example.org');
      INSERT INTO note(id,user_id,title,content,deleted_at) VALUES
        ('n','u','Note','**important**',NULL),('trash','u','Deleted','recoverable',now());
      INSERT INTO doc(id,user_id,title,content,parent_id,is_folder) VALUES
        ('folder','u','Folder','',NULL,true),('d','u','Doc','## Details','folder',false);
      INSERT INTO doc_share(id,doc_id,user_id,role) VALUES ('share','d','v','edit');
      INSERT INTO star(item_id,user_id,kind) VALUES ('n','u','note'),('d','u','doc');
      INSERT INTO reminder(id,user_id,title,note_id,doc_id) VALUES
        ('r','u','Test','n',NULL),('s','u','Test',NULL,'d');
      INSERT INTO reminder_settings(user_id) VALUES ('u');
      INSERT INTO reminder_occurrence(id,user_id,reminder_id,occurs_at) VALUES ('o','u','r',now());
      INSERT INTO category(id,user_id,name) VALUES ('c','u','Test');
      INSERT INTO item_category(id,user_id,category_id,note_id,doc_id,reminder_id) VALUES
        ('1','u','c','n',NULL,NULL),('2','u','c',NULL,'d',NULL),('3','u','c',NULL,NULL,'r');
    `);
    const snapshot = async () => {
      const tables = [
        "note",
        "doc",
        "star",
        "doc_share",
        "category",
        "item_category",
      ];
      const data: Record<string, { id?: string }[]> = {};
      for (const table of tables) {
        const { rows } = await client.query(`
          SELECT to_jsonb(t) - 'reminder_id' AS data FROM ${table} t ORDER BY data
        `);
        data[table] = rows.map((row) => row.data);
      }
      return data;
    };
    const before = await snapshot();
    before.item_category = before.item_category.filter(
      (link) => link.id !== "3",
    );
    await client.query(
      await readFile("drizzle/0028_remove_revise.sql", "utf8"),
    );
    assert.deepEqual(await snapshot(), before);
    const remaining = await client.query(`
      SELECT table_name FROM information_schema.columns WHERE table_schema=current_schema()
      AND (table_name IN ('reminder','reminder_settings','reminder_occurrence') OR column_name='reminder_id')
    `);
    assert.deepEqual(remaining.rows, []);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
