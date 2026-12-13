import { z } from "zod";

export const HEAT_MAP_GRANULARITIES = ["hour", "month", "year"] as const;

/**
 * The boundary shape for building a heat map.
 *
 * Only the granularity crosses the boundary — the ticker list is read on the server
 * from the positions, watch lists and favorites, so a caller can't widen the map to
 * arbitrary symbols and turn one click into an unbounded run of provider calls.
 */
export const heatMapRequestSchema = z.object({
  granularity: z.enum(HEAT_MAP_GRANULARITIES),
});

export type HeatMapRequest = z.infer<typeof heatMapRequestSchema>;
