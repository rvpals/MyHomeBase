# Migration 0218: Expense, Credit Card Usage

**Date:** 2026-12-28
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `exp_card_balances` | `id`, `record_date`, `account_id`, `balance_cents`, `note`, `created_at`, `updated_at`. Indexed on (`account_id`, `record_date`) |

Backs the new **Expense → Credit Card Usage** screen. Once a month you record what each
card's statement says is due. The screen totals those amounts by month, across every
card, and charts the trend as one monthly total or one line per card. A CSV of entries
for several cards and months can be imported, and its mapping saved, like transactions.

## Decisions (Min, 2026-12-28)

- **Fields:** Date (the day it was recorded), Card (one of the cards under Meta Data),
  Balance Amount. A free-text note rides along.
- **One entry per card per month, and a newer one replaces the older.** Months come from
  the record date. This applies to the form and to CSV import alike, and it is enforced
  in `src/lib/expense/card-usage.ts`, not by an index.
- **The CSV names the card in a column**, and a file can hold several cards and months.
  A name matches a card case-insensitively. An unknown name skips the row; it never
  creates a card.
- Saved mappings live in the shared `csv_named_mappings` table under the new import type
  **`CardBalance`**, which is permanent.

## Rollback

`DROP TABLE exp_card_balances;`. This loses every recorded balance. Transactions and cards
aren't affected. Saved `CardBalance` mappings stay in `csv_named_mappings` until deleted.
