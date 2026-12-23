-- review_sets used to hold only the user's own sets, with the app's presets
-- shown beside them. It is now the whole list (null = the presets), so put
-- the presets back in front of any saved list, skipping names already there
-- and keeping every saved set within the 20-set cap.
UPDATE "reminder_settings" AS rs
SET "review_sets" = (
  SELECT coalesce(jsonb_agg(item.value ORDER BY item.part, item.ord), '[]'::jsonb)
  FROM (
    SELECT 0 AS part, p.ord, p.value
    FROM jsonb_array_elements(
      '[{"name":"Exam soon","days":[1,2,4,7]},{"name":"Doubling","days":[1,2,4,8,16,32]},{"name":"Standard","days":[1,4,14,30]},{"name":"Steady","days":[1,3,7,14,30,60]},{"name":"Long-term","days":[1,7,30,90]},{"name":"Lifelong","days":[1,7,30,90,180,365]}]'::jsonb
    ) WITH ORDINALITY AS p(value, ord)
    WHERE NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(rs."review_sets") AS o(value)
      WHERE lower(o.value->>'name') = lower(p.value->>'name')
    )
    UNION ALL
    SELECT 1 AS part, o.ord, o.value
    FROM jsonb_array_elements(rs."review_sets") WITH ORDINALITY AS o(value, ord)
  ) AS item
  WHERE item.part = 1
    OR item.ord <= 20 - jsonb_array_length(rs."review_sets")
)
WHERE rs."review_sets" IS NOT NULL
  AND jsonb_typeof(rs."review_sets") = 'array';
