// The Picture Gallery module's section list and metadata.
//
// Deliberately NOT a "use client" module: server components (the section pages and
// the shell) read these values directly. Exporting them from a client module instead
// would hand the server client-reference proxies rather than the real objects, so a
// lookup like GALLERY_SECTION_INFO[section] would come back undefined. Same reasoning
// as csv-sections.ts and music-sections.ts.

// "Home screen" is the module ROOT rather than a child route, which is the shape
// every other module uses for its first section -- so the Random Photo card lives at
// /modules/picture-gallery, not at a /home-screen path below it. Favorites is a child
// route.
export const GALLERY_SECTIONS = [
  "main",
  "favorites",
  "albums",
  "magic-list",
  "picture-browser",
  "exhibitions",
  // Last on purpose — the usual "settings at the bottom" place, as in Clips.
  "configuration",
] as const;

export type GallerySection = (typeof GALLERY_SECTIONS)[number];

export function isGallerySection(value: string): value is GallerySection {
  return (GALLERY_SECTIONS as readonly string[]).includes(value);
}

/** Title and one-line description, used in the nav and as the page heading. */
export const GALLERY_SECTION_INFO: Record<
  GallerySection,
  { label: string; description: string }
> = {
  main: {
    label: "Home screen",
    description: "A photograph drawn at random from the archive, redrawn whenever you ask.",
  },
  favorites: {
    label: "Favorite photos",
    description: "The photographs you've kept. Watch them as a slideshow, or download a few.",
  },
  albums: {
    label: "Albums",
    description:
      "Collections you've put together. Play one as a slideshow, or export every picture in it.",
  },
  "magic-list": {
    label: "Magic List",
    description:
      "Conjure a set of photographs from the archive by date, size and resolution — then play it, export it, or keep it as an album.",
  },
  "picture-browser": {
    label: "Picture Browser",
    description:
      "Walk the photo archive folder by folder. Rest on a picture to see a thumbnail of it.",
  },
  exhibitions: {
    label: "Exhibitions",
    description:
      "Hang your photographs in rooms you name, then walk through them in 3D. Tap a picture to see it up close, with its note and EXIF.",
  },
  configuration: {
    label: "Configuration",
    description: "The folder on the NAS that Picture Browser starts from.",
  },
};

/** Section -> nav icon key, resolved by TreeIcon. */
export const GALLERY_SECTION_ICONS: Record<GallerySection, string> = {
  // `photo` for the one drawn picture, `heart-filled` for the kept ones -- the pair
  // has to read as "a photograph" against "the ones you chose". Both are real
  // TREE_ICONS keys; an invented one renders NOTHING rather than falling back.
  main: "photo",
  // Filled rather than outline: in the nav it is a label, not the card's toggle, so
  // there is no empty state for an outline to mean.
  favorites: "heart-filled",
  // `album` — a bound book with a picture on its cover, drawn for this section. Not
  // `photo-folder`, which is the archive's folder structure; an album is pictures
  // gathered by hand, which is the opposite idea and has to read as one at 16px.
  albums: "album",
  // A magician's hat with a baton -- the same `magic` concept the Music Library's
  // Magic Playlists section uses, deliberately: both are "conjure me a set from some
  // criteria", and one glyph for one idea is what makes the two read as siblings.
  "magic-list": "magic",
  // `photo-folder` -- the archive's folder structure, which is exactly what this
  // section walks (the opposite of `album`, pictures gathered by hand).
  "picture-browser": "photo-folder",
  // `window` -- a framed opening, the nearest existing glyph to "a room you walk into".
  // There is no gallery or frame glyph yet; a drawn one can replace this through the
  // `gallery_section_exhibitions` slot without a code change.
  exhibitions: "window",
  // `gear`, the same glyph Clips' Configuration wears.
  configuration: "gear",
};

const BASE_PATH = "/modules/picture-gallery";

/** The home screen is the module root; any later section becomes a child route. */
export function gallerySectionHref(section: GallerySection): string {
  return section === "main" ? BASE_PATH : `${BASE_PATH}/${section}`;
}
