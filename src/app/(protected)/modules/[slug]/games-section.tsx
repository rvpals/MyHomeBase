import { CollapsibleCard } from "@/components/collapsible-card";
import {
  arrowBestScores,
  countCustomWords,
  countSeenWords,
  listCustomWords,
  listGames,
  listPlayableWords,
  listSeenWords,
  listTopScores,
  PICTIONARY_TIERS,
  type PictionaryTier,
  type PictionaryWord,
} from "@/lib/games";
import { deps } from "@/lib/wiring";
import { GamesArcadeView } from "./games-arcade-view";
import { GamesConfigurationView } from "./games-configuration-view";
import { GamesInstructions } from "./games-instructions";
import { GamesScoresView } from "./games-scores-view";
import { GamesShell } from "./games-shell";
import { GAMES_SECTION_INFO, type GamesSection as GamesSectionName } from "./games-sections";

// Composes one Games section: a heading (none on the Arcade), the instruction card, and
// the section's own view. A server component, so it can read `deps` directly and hand
// plain data to the client views. Mirrors csv-section.tsx.
//
// Each section loads only what it needs: Arcade reads the catalogue, each game's best
// score and Pictionary's word pool; Scores reads the board; Configuration reads the
// custom word bank.

const TOP_SCORE_LIMIT = 100;

export async function GamesSection({
  section,
  openGameKey,
}: {
  section: GamesSectionName;
  /**
   * A game to open on load (`/modules/games?game=<key>`), raw from the URL — the home
   * screen's Games card links each game here. Only a playable key opens anything;
   * `GamesArcadeView` matches it against the list it was handed.
   */
  openGameKey?: string;
}) {
  const info = GAMES_SECTION_INFO[section];

  /*
    Pictionary's word pool, per tier — the built-in bank joined with whatever this
    household imported. Resolved here because a client component cannot read `deps`,
    and per tier because the session picks its tier after this has already loaded.

    All three tiers are read rather than only the chosen one: the pick happens in the
    browser, and fetching on change would mean a round trip between choosing "hard" and
    being able to start. The whole bank is a few hundred short strings.
  */
  const wordPool =
    section === "main"
      ? (Object.fromEntries(
          PICTIONARY_TIERS.map((tier) => [
            tier,
            listPlayableWords(deps.pictionaryWordsRepo, tier),
          ]),
        ) as Record<PictionaryTier, readonly PictionaryWord[]>)
      : ({} as Record<PictionaryTier, readonly PictionaryWord[]>);

  // Which words the household has already been dealt, per tier, so a new session deals
  // unseen ones first. Read for every tier for the same reason the pool is.
  const seenWords: Record<PictionaryTier, readonly string[]> = { easy: [], medium: [], hard: [] };
  if (section === "main") {
    for (const tier of PICTIONARY_TIERS) {
      seenWords[tier] = listSeenWords(deps.pictionarySeenRepo, tier);
    }
  }

  return (
    // The one-screen shell: the hero, the spin-out menu and the tab bar, placed by
    // `GamesShell`. See new_module_ui.md.
    <GamesShell>
      <div>
        {/* The Arcade draws no title (the hero names the module) and has no controls
            row (its view switch lives inside `GamesArcadeView`), so it starts straight
            at the Instruction card. `h2` elsewhere: the hero's module name is the
            page's `h1`. */}
        {section !== "main" && (
          <header className="mb-4">
            <h2 className="font-display text-2xl text-ink">{info.label}</h2>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        <CollapsibleCard title="Instruction">
          <GamesInstructions section={section} />
        </CollapsibleCard>

        <div className="mt-6">
          {/* Arrow Clearing is one card but three scoreboards, so its per-tier bests
              are read alongside the catalogue — see `arrowBestScores`. */}
          {section === "main" && (
            <GamesArcadeView
              games={listGames(deps.gamesRepo)}
              arrowBests={arrowBestScores(deps.gamesRepo)}
              wordPool={wordPool}
              seenWords={seenWords}
              initialOpenKey={openGameKey}
            />
          )}
          {section === "scores" && (
            <GamesScoresView
              scores={listTopScores(deps.gamesRepo, { limit: TOP_SCORE_LIMIT })}
            />
          )}
          {section === "configuration" && (
            <GamesConfigurationView
              words={listCustomWords(deps.pictionaryWordsRepo)}
              wordCounts={countCustomWords(deps.pictionaryWordsRepo)}
              seenCounts={countSeenWords(deps.pictionarySeenRepo, deps.pictionaryWordsRepo)}
            />
          )}
        </div>
      </div>
    </GamesShell>
  );
}
