-- New sessions need a verified account, but ones signed in before that rule
-- would live on. End them; admins were verified in 0018 and keep theirs.
DELETE FROM "session"
WHERE "user_id" IN (SELECT "id" FROM "user" WHERE "email_verified" = false);
