// Picture Gallery → Picture Browser's own settings. The browsing itself is File
// Center's (`@/lib/file-center`), pointed at the folder resolved here.
export {
  PICTURE_BROWSER_SETTING_KEYS,
  PICTURE_GALLERY_MODULE_SLUG,
  checkPictureBrowserRoot,
  effectivePictureBrowserRoot,
  getPictureBrowserSettings,
  pictureBrowserRootSchema,
  resolvePictureBrowserSettings,
  setPictureBrowserRoot,
  type PictureBrowserRootCheck,
  type PictureBrowserSettings,
} from "./settings";
