// Administration -> Configuration -> App Texture.
//
// A server component: it reads the texture library and which picture is
// selected, so the gallery starts on the real values with no
// fetch-then-populate flicker, and hands them to the client control below. The
// read is cheap — every row carries `hasImage`, never the picture's bytes
// (migrations/0113). The thumbnails come from the serving route instead.

import {
  getDashboardTexture,
  listDashboardTextures,
  MAX_DASHBOARD_TEXTURES,
} from "@/lib/dashboard-texture";
import { listModulesWithTexture } from "@/lib/module-texture";
import { listModules } from "@/lib/modules";
import {
  NAV_TEXTURE_ID_KEY,
  NAV_TEXTURE_OPACITY_KEY,
  resolveNavTextureOpacity,
} from "@/lib/nav-texture";
import { getSetting } from "@/lib/settings";
import { deps } from "@/lib/wiring";
import { PAGE_CONTAINER } from "../../../page-container";
import { DashboardTextureControl } from "./dashboard-texture-control";
import { NavTextureControl } from "./nav-texture-control";

export default function DashboardTexturePage() {
  // Every kind for the library itself (0225); the navigation picker draws behind a
  // page, so it is offered backgrounds only.
  const library = listDashboardTextures(deps.dashboardTextureRepo, "all");
  const textures = library.filter((texture) => texture.kind === "background");
  const selected = getDashboardTexture(deps.dashboardTextureRepo);

  // The navigation's own texture: two settings rows, read raw and handed to the
  // card below as resolved values. The id is left as a number the picker can
  // compare against a library row rather than resolved to a URL — this screen
  // chooses a picture, it does not draw one. A pointer at a deleted picture
  // therefore shows as "None", which is what the navigation will draw too.
  const navTextureId = Number(getSetting(deps.settingsRepo, NAV_TEXTURE_ID_KEY)?.value);
  const navTexture = {
    textureId: textures.some((texture) => texture.id === navTextureId)
      ? navTextureId
      : undefined,
    opacity: resolveNavTextureOpacity(
      getSetting(deps.settingsRepo, NAV_TEXTURE_OPACITY_KEY)?.value,
    ),
  };

  // Which modules override the app-wide picture with one of their own (0116),
  // resolved from slugs to the names the admin actually sees in the nav. A slug
  // with no matching module is dropped rather than shown raw: the texture table
  // is keyed by slug and keeps inert rows for modules that no longer exist.
  // `includeHidden` because a hidden module still renders its own screens to
  // anyone with a link, so its texture still overrides — leaving it out of this
  // notice would make the one module that ignores the setting invisible here.
  const moduleNames = new Map(
    listModules(deps.moduleRepo, { includeHidden: true }).map((appModule) => [
      appModule.slug,
      appModule.shortName,
    ]),
  );
  const overridingModules = listModulesWithTexture(deps.moduleTextureRepo)
    .map((slug) => moduleNames.get(slug))
    .filter((name): name is string => Boolean(name));

  return (
    <div className={PAGE_CONTAINER}>
      <p className="font-mono text-xs font-medium uppercase tracking-widest text-brass-dark">
        Configuration
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">App Texture</h1>
      <p className="mt-2 text-sm text-muted">
        The app&apos;s texture library: background pictures, and the wall and carpet pictures
        Video Library → Library View dresses its rooms with. Keep up to{" "}
        {MAX_DASHBOARD_TEXTURES} of each type, and choose one background to show. Each background keeps its own opacity, blur and
        layout, so switching between
        them restores the way you tuned each one. A texture sits behind the cards, so keep it
        quiet. With none chosen the app uses the color theme&apos;s plain background.
      </p>

      <DashboardTextureControl
        textures={library}
        selectedId={selected.selectedId}
        appWide={selected.appWide}
        overridingModules={overridingModules}
      />

      {/* Below the library, because it points INTO it: the gallery is where
          pictures come from, and a card asking you to pick one reads oddly above
          the thing you pick from. */}
      <div className="mt-6">
        <NavTextureControl
          textures={textures}
          textureId={navTexture.textureId}
          opacity={navTexture.opacity}
        />
      </div>
    </div>
  );
}
