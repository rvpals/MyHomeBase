import { CollapsibleCard } from "@/components/collapsible-card";
import { Comments } from "@/components/comments";
import { MusicConfigurationView } from "./music-configuration-view";
import { MusicLibraryView } from "./music-library-view";
import { MagicInstructions } from "./music-magic-instructions";
import { MusicMagicView } from "./music-magic-view";
import { MusicPlayerView } from "./music-player-view";
import { MusicQueueView } from "./music-queue-view";
import { MusicScanView } from "./music-scan-view";
import { MusicShell } from "./music-shell";
import { MUSIC_SECTION_INFO, type MusicSection } from "./music-sections";

// Composes one Music Library section: a heading (none on the Library, which opens on a
// small intro card instead), and the section's own view. A server component, so it can
// read `deps` directly and hand plain data to the client views. Mirrors
// attendance-section.tsx.

export async function MusicSection({ section }: { section: MusicSection }) {
  const info = MUSIC_SECTION_INFO[section];

  return (
    // The one-screen shell: the hero, the spin-out menu and the tab bar, placed by
    // `MusicShell`. See new_module_ui.md.
    <MusicShell>
      <div>
        {/* The Library draws no title (the hero names the module) and has no controls
            row. `h2` elsewhere: the hero's module name is the page's `h1`. */}
        {section !== "main" && (
          <header className="mb-4">
            <h2 className="flex items-center gap-2 font-display text-2xl text-ink">
              {info.label}
              {/* Magic Playlist only: its guidance rides beside the title as a chip rather
                  than filling a card above the builder. Same call as the attendance home
                  screen -- the criteria builder is why a reader is here, and after the first
                  visit the copy is read once and then in the way. The other sections have no
                  instruction card to move. */}
              {section === "magic" && (
                <Comments title="Instruction" content={<MagicInstructions />} />
              )}
            </h2>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        {/* With the title gone, the Library would open straight on the track list, so it
            gets the small intro card every other one-screen Home screen opens on. Closed
            by default (CollapsibleCard remembers a reader who opens it). */}
        {section === "main" && (
          <div className="mb-4">
            <CollapsibleCard title="Instruction">
              <div className="space-y-2 text-sm text-ink">
                <p>{info.description}</p>
                <p className="text-muted">
                  The strip above the list switches between nine views of the same catalog.
                  A grouping view (artist, genre, year, folder) asks for a group first, then
                  shows its tracks. The
                  view you are on stays in the address, so a reload or a bookmark returns to
                  it. New music comes in through Scan Music.
                </p>
              </div>
            </CollapsibleCard>
          </div>
        )}

        {section === "main" && <MusicLibraryView />}
        {section === "magic" && <MusicMagicView />}
        {section === "player" && <MusicPlayerView />}
        {section === "queue" && <MusicQueueView />}
        {section === "scan" && <MusicScanView />}
        {section === "configuration" && <MusicConfigurationView />}
      </div>
    </MusicShell>
  );
}
