"use server";

import { listPositions } from "@/lib/stock-positions";
import { listItems, listWatchLists } from "@/lib/stock-watchlist";
import { listFavoriteTickers } from "@/lib/ticker-favorites";
import {
  buildHeatMap,
  collectHeatMapTickers,
  heatMapRequestSchema,
  type HeatMap,
} from "@/lib/ticker-heatmap";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "investments";

export interface LoadHeatMapActionResult {
  ok: boolean;
  error?: string;
  map?: HeatMap;
}

/**
 * Read the tickers — held positions, every watch list, favorites — then fetch and
 * build the map. Read-only and nothing is stored, so there's no path to revalidate.
 * A map with some failed tickers is still `ok`; they're listed in `map.failures`.
 */
export async function loadHeatMapAction(input: {
  granularity: string;
}): Promise<LoadHeatMapActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  const parsed = heatMapRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid heat map request." };
  }

  try {
    const watchTickers = listWatchLists(deps.stockWatchListRepo).flatMap((list) =>
      listItems(deps.stockWatchListRepo, list.id).map((item) => item.ticker),
    );
    const tickers = collectHeatMapTickers({
      positions: listPositions(deps.stockPositionRepo),
      watchTickers,
      favoriteTickers: listFavoriteTickers(deps.tickerFavoriteRepo),
    });
    return {
      ok: true,
      map: await buildHeatMap(deps.marketDataClient, tickers, parsed.data.granularity),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to build the heat map.",
    };
  }
}
