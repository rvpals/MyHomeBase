// Imported from the settings/types files directly rather than from `@/lib/backup`:
// that index re-exports the runner, which reaches into the composition root.
import {
  BACKUP_SETTING_KEYS,
  DEFAULT_INTERVAL_COUNT as DEFAULT_BACKUP_INTERVAL_COUNT,
  DEFAULT_INTERVAL_UNIT as DEFAULT_BACKUP_INTERVAL_UNIT,
  DEFAULT_KEEP_COUNT,
  DEFAULT_START_TIME,
} from "@/lib/backup/settings";
import { NO_FOLDER } from "@/lib/backup/types";
// Imported from the settings file directly rather than from `@/lib/hello-world`,
// for the same reason as the backup keys above: that index re-exports the runner,
// which reaches into the composition root.
import {
  DEFAULT_INTERVAL_COUNT,
  DEFAULT_INTERVAL_UNIT,
  DEFAULT_MESSAGE,
  HELLO_WORLD_SETTING_KEYS,
} from "@/lib/hello-world/settings";
import {
  DEFAULT_SYSTEM_LOG_DEBUG,
  DEFAULT_SYSTEM_LOG_MAX_ROWS,
  DEFAULT_SYSTEM_LOG_OPERATIONAL,
  SYSTEM_LOG_SETTING_KEYS,
} from "@/lib/system-log/schema";
import { systemLogBooleanValue } from "@/lib/system-log/settings";
// The leaf, not `@/lib/code-test`: that index re-exports Node-only probes.
import { VR_VIDEO_ROOT_DESCRIPTION, VR_VIDEO_ROOT_SETTING_KEY } from "@/lib/code-test/vr-video-settings";
import {
  DEFAULT_RESIZE_ORIGINALS,
  PHOTO_THUMBNAIL_SETTING_KEYS,
  photoThumbnailResizeValue,
} from "@/lib/journal-photos/thumbnail-settings";
import {
  CONTROL_CENTER_SETTING_KEY,
  HOME_WIDGETS_SETTING_KEY,
  controlCenterConfigToValue,
  defaultControlCenterConfig,
  defaultHomeWidgets,
  homeWidgetsToValue,
} from "@/lib/home-dashboard";
import {
  DEFAULT_NAV_TEXTURE_OPACITY,
  NAV_TEXTURE_ID_KEY,
  NAV_TEXTURE_OPACITY_KEY,
  NO_NAV_TEXTURE,
} from "@/lib/nav-texture";
import {
  DEFAULT_ALLOW_PUBLIC_SIGNUP,
  PUBLIC_SIGNUP_SETTING_KEY,
  publicSignupValue,
} from "@/lib/user/signup-settings";
import { DEFAULT_BORDER_WIDTHS, borderWidthsToValue } from "./border-widths";
import {
  DEFAULT_SHOW_SECURITY_ALERTS,
  SECURITY_ALERTS_DESCRIPTION,
  SECURITY_ALERTS_SETTING_KEY,
  securityAlertsValue,
} from "./security-alerts";
import {
  DEFAULT_HOME_SCREEN_LAYOUT,
  HOME_SCREEN_LAYOUT_DESCRIPTION,
  HOME_SCREEN_LAYOUT_SETTING_KEY,
  homeScreenLayoutValue,
} from "./home-screen-layout";
import { DEFAULT_SCRIPT_FONT, SCRIPT_FONT_SETTING_KEYS } from "./script-fonts";
import { DEFAULT_CHROME_STYLE } from "./chrome-style";
import { DEFAULT_ICON_SET_ID } from "./icon-sets";
import {
  DEFAULT_HTTP_TIMEOUT_SECONDS,
  HTTP_TIMEOUT_DESCRIPTION,
  HTTP_TIMEOUT_SETTING_KEY,
  httpTimeoutValue,
} from "./http-timeout";
import { HOME_URL_DESCRIPTION, HOME_URL_SETTING_KEY } from "./home-url";
import { DEFAULT_COLOR_THEME_ID } from "./themes";
import type { Setting } from "./types";

// Mirrors the seed INSERTs in migrations/0002_create_app_settings.sql,
// migrations/0004_seed_color_theme_setting.sql,
// migrations/0023_seed_icon_set_setting.sql,
// migrations/0067_seed_home_widgets_setting.sql, and
// migrations/0121_seed_chrome_style_setting.sql, and
// migrations/0122_seed_border_widths_setting.sql, and
// migrations/0188_seed_control_center_config.sql, and
// migrations/0204_seed_http_request_timeout.sql.
// "Reset to Default" restores the table to exactly this list — keep both in sync.
export const DEFAULT_APP_SETTINGS: Setting[] = [
  {
    key: "application_name",
    value: "MyHomeBase",
    description: "Displayed as the application's name throughout the UI.",
  },
  {
    key: "color_theme",
    value: DEFAULT_COLOR_THEME_ID,
    description: "Selected color theme for the application.",
  },
  {
    key: "icon_set",
    value: DEFAULT_ICON_SET_ID,
    description: "Selected module icon set for the application.",
  },
  {
    // The bevel on the utility header and the navigation tree — see
    // migrations/0121. Imported rather than spelled out so this default can't
    // drift from the catalogue in ./chrome-style.
    key: "chrome_style",
    value: DEFAULT_CHROME_STYLE,
    description: "Border treatment for the utility header and the navigation tree.",
  },
  {
    // All three axes at 1px — the weight the app used before the setting existed.
    // Encoded rather than spelled out so this default can't drift from the
    // catalogue in ./border-widths. See migrations/0122.
    key: "border_widths",
    value: borderWidthsToValue(DEFAULT_BORDER_WIDTHS),
    description:
      "Border weights in pixels: the chrome outline, the navigation dividers, and every other border.",
  },
  {
    // Every home screen card visible, in catalogue order. The encoding and the id
    // list belong to src/lib/home-dashboard — see migrations/0067. Imported rather
    // than spelled out so this default can't drift from the catalogue.
    key: HOME_WIDGETS_SETTING_KEY,
    value: homeWidgetsToValue(defaultHomeWidgets()),
    description:
      'Which home screen cards are drawn and in what order. A "-" prefix hides one.',
  },
  {
    // Encoded rather than spelled out so it can't drift from the catalogue in
    // `@/lib/home-dashboard/control-center`. See migrations/0188.
    key: CONTROL_CENTER_SETTING_KEY,
    value: controlCenterConfigToValue(defaultControlCenterConfig()),
    description:
      "MyHomeBase Control Center: how many rows each system panel lists, and whether Media draws a random photo.",
  },
  {
    // The navigation's background picture, off by default: a fresh install draws
    // a plain column, exactly as it did before the setting existed.
    //
    // These two have NO seed migration, unlike every entry above. They do not
    // need one -- `updateAll` upserts, so saving works against a table that has
    // never held these keys -- but they are listed here because "Reset to
    // Default" rebuilds this table from exactly this array, and a key missing
    // from it would come back absent rather than off. Absent happens to resolve
    // to the same thing here, which is why this is tidiness rather than a bug.
    key: NAV_TEXTURE_ID_KEY,
    value: NO_NAV_TEXTURE,
    description:
      "The app texture library picture drawn behind the navigation, or 0 for none.",
  },
  {
    key: NAV_TEXTURE_OPACITY_KEY,
    value: String(DEFAULT_NAV_TEXTURE_OPACITY),
    description: "How strongly the navigation's background picture is drawn, from 0 to 1.",
  },
  {
    // The Data backup job — see migrations/0134. Off with no folders, so an install
    // that upgrades into the feature never starts writing archives somewhere nobody
    // chose. Unlike the nav-texture pair above, these MUST be listed here: a reader
    // who presses "Reset to Default" with a backup configured should get the job
    // switched off, not a table missing the switch entirely.
    key: BACKUP_SETTING_KEYS.enabled,
    value: "false",
    description:
      'Whether the scheduled Data backup runs. A manual "Run backup now" ignores this.',
  },
  {
    // `NO_FOLDER`, not "": `settingUpdateSchema` rejects an empty value.
    key: BACKUP_SETTING_KEYS.attachmentRoot,
    value: NO_FOLDER,
    description: 'Folder that attachment files are backed up into. "none" means not set.',
  },
  {
    key: BACKUP_SETTING_KEYS.documentRoot,
    value: NO_FOLDER,
    description: 'Folder that Document Library files are backed up into. "none" means not set.',
  },
  {
    key: BACKUP_SETTING_KEYS.databaseRoot,
    value: NO_FOLDER,
    description:
      'Folder that compressed database archives are written to. "none" means not set.',
  },
  {
    key: BACKUP_SETTING_KEYS.keepCount,
    value: String(DEFAULT_KEEP_COUNT),
    description:
      "How many database archives to keep. Older ones are deleted after a successful backup.",
  },
  {
    // The cadence is a count plus a unit since migrations/0138, replacing a fixed
    // hourly/daily/weekly/monthly enum. The superseded `backup_interval` key is
    // deliberately absent from this list: "Reset to Default" should not resurrect a
    // key nothing reads.
    key: BACKUP_SETTING_KEYS.intervalCount,
    value: String(DEFAULT_BACKUP_INTERVAL_COUNT),
    description:
      'How many of the interval unit between backups. With the unit, "every 1 day".',
  },
  {
    key: BACKUP_SETTING_KEYS.intervalUnit,
    value: DEFAULT_BACKUP_INTERVAL_UNIT,
    description:
      "The interval unit: second, minute, hour, day or week. Under a minute runs once a minute -- the scheduler checks every 60s.",
  },
  {
    key: BACKUP_SETTING_KEYS.startTime,
    value: DEFAULT_START_TIME,
    description:
      "The time of day the schedule is anchored to, as HH:MM in the server's local time.",
  },
  {
    // The "Hello, world!" job — see migrations/0136. Off by default, for the same
    // reason as the backup keys above: an install that upgrades into the job must
    // not start writing run rows nobody asked for. Listed here so "Reset to
    // Default" leaves the job switched off rather than dropping its keys.
    key: HELLO_WORLD_SETTING_KEYS.enabled,
    value: "false",
    description:
      'Whether the scheduled "Hello, world!" job runs. A manual "Run now" ignores this.',
  },
  {
    key: HELLO_WORLD_SETTING_KEYS.message,
    value: DEFAULT_MESSAGE,
    description:
      "Filed as the title of the message each run puts in the queue (sys_messages).",
  },
  {
    // A count and a unit rather than resolved minutes: that is what the reader
    // typed, and 60 minutes is equally "1 hour" and "60 minutes" on the way back.
    key: HELLO_WORLD_SETTING_KEYS.intervalCount,
    value: String(DEFAULT_INTERVAL_COUNT),
    description: 'How many of the interval unit between runs. With the unit, "every 1 minute".',
  },
  {
    key: HELLO_WORLD_SETTING_KEYS.intervalUnit,
    value: DEFAULT_INTERVAL_UNIT,
    description:
      "The interval unit: second, minute, hour, day or week. Under a minute runs once a minute — the scheduler checks every 60s.",
  },
  {
    // The two decorative script faces — see migrations/0137. Both default to
    // Great Vibes, which is what the Daily Quote and the Journal's handwriting
    // sheet both wore before either was configurable, so "Reset to Default"
    // puts the app back to the look it shipped with rather than to no face.
    key: SCRIPT_FONT_SETTING_KEYS.dailyQuote,
    value: DEFAULT_SCRIPT_FONT,
    description:
      "The script face the Daily Quote card on the home screen is written in. One of the ids in src/lib/settings/script-fonts.ts.",
  },
  {
    key: SCRIPT_FONT_SETTING_KEYS.journalHandwriting,
    value: DEFAULT_SCRIPT_FONT,
    description:
      "The script face the Journal entry form uses when Handwriting is switched on. One of the ids in src/lib/settings/script-fonts.ts.",
  },
  {
    // The two system-log switches and the row cap — see migrations/0167 and 0168.
    //
    // BOTH OFF. "Reset to Default" must switch the log off rather than leave an
    // install writing a line per document because somebody was debugging last week.
    key: SYSTEM_LOG_SETTING_KEYS.debugEnabled,
    value: systemLogBooleanValue(DEFAULT_SYSTEM_LOG_DEBUG),
    description:
      "Whether DEBUG lines are written to the system log (sys_system_log). Verbose: planted at specific places while something is being diagnosed.",
  },
  {
    key: SYSTEM_LOG_SETTING_KEYS.operationalEnabled,
    value: systemLogBooleanValue(DEFAULT_SYSTEM_LOG_OPERATIONAL),
    description:
      "Whether OPERATIONAL lines are written to the system log (sys_system_log). Routine activity, such as a scheduled job triggering and finishing.",
  },
  {
    key: SYSTEM_LOG_SETTING_KEYS.maxRows,
    value: String(DEFAULT_SYSTEM_LOG_MAX_ROWS),
    description:
      "How many lines the system log keeps. The oldest are deleted once it grows past this.",
  },
  {
    // The server-side photo resize switch — see migrations/0185.
    //
    // ON, unlike the system-log switches above: resizing is what ships, and the
    // switch exists to turn it OFF when the server struggles. "Reset to Default"
    // should hand back the shipped behaviour, not the escape hatch. Listed here for
    // the same reason as the backup keys — a reader who resets should get the switch
    // back, not a table missing it.
    key: PHOTO_THUMBNAIL_SETTING_KEYS.resizeOriginals,
    value: photoThumbnailResizeValue(DEFAULT_RESIZE_ORIGINALS),
    description:
      "Whether the server shrinks a photo with sharp to make a strip thumbnail. Only affects photos with no embedded EXIF preview; with it off those fall back to the original as-is.",
  },
  {
    // The public-signup switch — see migrations/0190.
    //
    // OFF, and "Reset to Default" must put it back off: a reset that reopened the
    // register form to the internet would be a security change hiding inside a
    // cosmetic button.
    key: PUBLIC_SIGNUP_SETTING_KEY,
    value: publicSignupValue(DEFAULT_ALLOW_PUBLIC_SIGNUP),
    description:
      "Whether visitors can create their own account from the sign-in page, and whether an unknown Google account gets one on first sign-in. Off: only an admin (or the create-user CLI) makes accounts.",
  },
  {
    // The home-screen security banners switch — see migrations/0217. ON: a reset
    // should bring the warnings back, never silence them.
    key: SECURITY_ALERTS_SETTING_KEY,
    value: securityAlertsValue(DEFAULT_SHOW_SECURITY_ALERTS),
    description: SECURITY_ALERTS_DESCRIPTION,
  },
  {
    // Which home screen `/` draws — see migrations/0220. Classic: a reset goes back
    // to the original screen, the known-good fallback.
    key: HOME_SCREEN_LAYOUT_SETTING_KEY,
    value: homeScreenLayoutValue(DEFAULT_HOME_SCREEN_LAYOUT),
    description: HOME_SCREEN_LAYOUT_DESCRIPTION,
  },
  {
    // Code Tester → VR Video's folder — see migrations/0192. Blank = the card is off;
    // a reset switches it off rather than guessing a folder on the server.
    key: VR_VIDEO_ROOT_SETTING_KEY,
    value: "",
    description: VR_VIDEO_ROOT_DESCRIPTION,
  },
  {
    // The outside-service request timeout — see migrations/0204. 0 = no timeout, which
    // is how those clients behaved before the setting existed.
    key: HTTP_TIMEOUT_SETTING_KEY,
    value: httpTimeoutValue(DEFAULT_HTTP_TIMEOUT_SECONDS),
    description: HTTP_TIMEOUT_DESCRIPTION,
  },
  {
    // The address the NAS answers on from outside — see migrations/0230. Blank = not
    // set: shared links say to set it rather than guessing an address.
    key: HOME_URL_SETTING_KEY,
    value: "",
    description: HOME_URL_DESCRIPTION,
  },
  {
    // Blank means "nothing to show" — see migrations/0041.
    key: "STARTUP_MESSAGE",
    value: "",
    description:
      "If the value is not blank, display this message when the application home screen is reached.",
  },
];
