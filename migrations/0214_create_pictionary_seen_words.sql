-- Games module: which Pictionary words the household has already been dealt.
--
-- One list for the whole household, not per user: Pictionary is pass-and-play on one
-- device, so "seen" means "this table has seen it". See the .md log.

CREATE TABLE gam_pictionary_seen (
  -- The word text itself, not an id: the built-in bank lives in code
  -- (src/lib/games/pictionary-words.ts) and has no rows to point at.
  word    TEXT NOT NULL,
  -- 'easy' | 'medium' | 'hard', validated by the module's zod schema on the way in.
  tier    TEXT NOT NULL,
  seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- Matches gam_pictionary_words' rule: one word per tier, case-insensitively.
  PRIMARY KEY (tier, word COLLATE NOCASE)
);
