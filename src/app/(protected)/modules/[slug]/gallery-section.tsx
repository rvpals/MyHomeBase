import { Suspense } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { listAlbums } from "@/lib/albums";
import { listExhibitions } from "@/lib/exhibitions";
import { listFavPhotos } from "@/lib/fav-photos";
import { listFavorites as listPictureBrowserFavorites } from "@/lib/file-center";
import { countIndexedPhotos, listPhotoMagicLists } from "@/lib/photo-magic";
import { deps } from "@/lib/wiring";
import { AlbumsView } from "./gallery-albums-view";
import { getPictureBrowserSettings } from "@/lib/picture-browser";
import { pictureBrowserRoot } from "./gallery-browse-root";
import { GalleryConfigurationView } from "./gallery-configuration-view";
import { ExhibitionsView } from "./gallery-exhibitions-view";
import { MagicListView } from "./gallery-magic-view";
import { FavPhotosList } from "./gallery-fav-photos-list";
import { GalleryInstructions } from "./gallery-instructions";
import { PictureBrowserView } from "./gallery-picture-browser-view";
import { configuredPhotoRoot } from "./journal-photo-root";
import { RandomPhotoCard } from "./gallery-random-photo-card";
import { GalleryShell } from "./gallery-shell";
import {
  GALLERY_SECTION_INFO,
  type GallerySection as GallerySectionName,
} from "./gallery-sections";

// Composes one Picture Gallery section: a heading (none on the Home screen), the instruction
// card, and the section's own view. A server component, so it can read `deps` directly
// and hand plain data to the client views. Mirrors games-section.tsx.
//
// Each section loads only what it needs: Home screen reads nothing here (the photo
// draw is streamed inside its own card, below), and Favorites reads the kept list.

/** The three repositories the Magic List use-cases take. */
function magicDeps() {
  return {
    listRepo: deps.photoMagicListRepo,
    photoIndex: deps.photoIndexRepo,
    scanRuns: deps.photoMagicScanRunRepo,
  };
}

export async function GallerySection({
  section,
  isAdmin = false,
}: {
  section: GallerySectionName;
  /** Whether this reader may change the module-wide Configuration settings. */
  isAdmin?: boolean;
}) {
  const info = GALLERY_SECTION_INFO[section];

  return (
    // The one-screen shell: the hero, the spin-out menu and the tab bar, placed by
    // `GalleryShell`. See new_module_ui.md.
    <GalleryShell>
      <div>
        {/* The Home screen draws no title (the hero names the module) and has no
            controls row. `h2` elsewhere: the hero's module name is the page's `h1`. */}
        {section !== "main" && (
          <header className="mb-4">
            <h2 className="font-display text-2xl text-ink">{info.label}</h2>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        <CollapsibleCard title="Instruction">
          <GalleryInstructions section={section} />
        </CollapsibleCard>

        <div className="mt-6">
          {section === "main" && (
            // Streamed, so the SMB walk cannot hold up first paint -- the same reason
            // it was streamed on the app home screen it came from. The fallback is
            // deliberately empty rather than a skeleton: the card's height depends on
            // the photograph, so a placeholder box would be the wrong size and shift
            // the page twice instead of once.
            <Suspense fallback={null}>
              <RandomPhotoCard />
            </Suspense>
          )}
          {section === "favorites" && (
            // Read on the server so the screen paints with content instead of opening
            // onto a spinner. Every write after that goes through the list's own server
            // actions and re-reads there.
            //
            // Favourites are not per-user -- the table has no user column, because this
            // is a household's shared archive and a photograph one person keeps is one
            // everybody sees. See migrations/0073_create_fav_photo.md.
            <FavPhotosList initialFavorites={listFavPhotos(deps.favPhotoRepo)} />
          )}
          {section === "albums" && (
            // Read on the server so the grid paints with content instead of opening
            // onto a spinner, exactly as Favorites does. Only the summaries — the
            // count and cover come from SQL, so this does not touch the archive at
            // all; an album's photographs are read when one is opened.
            //
            // Albums are not per-user, matching favourites: this is a household's
            // shared archive, and an album one person makes is one everybody sees.
            <AlbumsView initialAlbums={listAlbums(deps.albumRepo)} />
          )}
          {section === "magic-list" && (
            // Both reads are pure SQL against this module's own tables — neither
            // touches the archive, so the screen paints immediately and the expensive
            // walk only happens when the reader asks for a scan.
            <MagicListView
              initialLists={listPhotoMagicLists(magicDeps())}
              initialIndexedCount={countIndexedPhotos(magicDeps())}
            />
          )}
          {section === "picture-browser" && (
            // The starting folder is read per render, so a change on the Configuration
            // section (or, when unset, the Journal's archive) shows on the next load. The
            // folder itself loads in the browser (see the view); the favorites are one
            // small SQL read.
            <PictureBrowserView
              root={pictureBrowserRoot()}
              initialFavorites={listPictureBrowserFavorites(deps.pictureBrowserFavoriteRepo)}
            />
          )}
          {section === "exhibitions" && (
            // Only the summaries, pure SQL: nothing touches the archive until an
            // exhibition is opened, and the 3D scene loads only on "Walk through".
            <ExhibitionsView initialExhibitions={listExhibitions(deps.exhibitionRepo)} />
          )}
          {section === "configuration" && (
            // Admin-only to change; everyone with the module sees what is set.
            <GalleryConfigurationView
              browseRoot={getPictureBrowserSettings(deps.moduleRepo, deps.moduleSettingsRepo).browseRoot}
              archiveRoot={configuredPhotoRoot()}
              favoriteCount={listPictureBrowserFavorites(deps.pictureBrowserFavoriteRepo).length}
              canEdit={isAdmin}
            />
          )}
        </div>
      </div>
    </GalleryShell>
  );
}
