-- Expense: Credit Card Usage. One row is what one card's statement said was due,
-- recorded once a month: the date it was written down, the card, and the amount.
--
-- It is not a transaction and is never summed with them. A balance is the card's own
-- total for the cycle, so adding it to the transactions would count every purchase
-- twice. The screen reads this table alone.
--
-- One entry per card per calendar month of `record_date` (Min, 2026-12-28). Saving a
-- second one for the same card and month REPLACES the first, from the form and from a
-- CSV import alike. That rule lives in src/lib/expense/card-usage.ts, not in a UNIQUE
-- index: "the same month" is a substring of the date, and an index on an expression
-- would make a re-dated edit fail at the database instead of replacing cleanly.
--
-- No DB-level foreign key to exp_creditcard_accounts, per project convention. A card
-- deleted under Meta Data leaves its rows here; the screen labels them as a deleted
-- card rather than hiding money that was really owed.

CREATE TABLE exp_card_balances (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  record_date    TEXT    NOT NULL,              -- YYYY-MM-DD, the day it was recorded
  account_id     INTEGER NOT NULL,              -- exp_creditcard_accounts.id
  balance_cents  INTEGER NOT NULL,              -- the amount due; negative is a credit balance
  note           TEXT    NOT NULL DEFAULT '',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TRIGGER exp_card_balances_set_updated_at
AFTER UPDATE ON exp_card_balances
FOR EACH ROW
BEGIN
  UPDATE exp_card_balances SET updated_at = datetime('now') WHERE id = old.id;
END;

-- "This card's entry for this month" is a range scan on the date within one card.
CREATE INDEX idx_exp_card_balances_account_date
  ON exp_card_balances (account_id, record_date);
