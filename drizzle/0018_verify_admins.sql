-- Sign-in now needs a verified account (Better Auth's email_verified). Admins
-- are verified here so they can always get in to verify everyone else.
UPDATE "user" SET "email_verified" = true
WHERE "email_verified" = false
  AND "role" ~ '(^|,)\s*admin\s*(,|$)';
