import { z } from "zod";

/**
 * A state key: two or more lowercase dot-separated parts, each `[a-z0-9_]`.
 *
 * Namespaced so unrelated features can't collide in one flat table
 * (`journal.ics.last_event_date`, not `last_date`). Keys are effectively
 * permanent once a row exists, so the shape is enforced here rather than left
 * to each caller's taste.
 */
export const appStateKeySchema = z
  .string()
  .regex(
    /^[a-z0-9_]+(\.[a-z0-9_]+)+$/,
    "A state key is lowercase dot-separated parts, e.g. journal.ics.last_event_date",
  );

/** Non-empty: "nothing recorded" is an absent row, never a blank value. */
export const appStateValueSchema = z.string().min(1, "A state value cannot be empty");

/** A calendar date as every date column here stores it. */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date as YYYY-MM-DD");
