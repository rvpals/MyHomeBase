// Video Library → Intake with metadata (Min, 2026-12-28). Import from here on the server.
//
// Client components must NOT import this barrel — it pulls in Node and the metadata
// sources. The screen imports the pure leaf `items.ts` directly.

export {
  addToIntakeMetadataQueue,
  intakeMetadataItemSchema,
  itemsFromRemaining,
  sameIntakeMetadataItem,
  type IntakeMetadataCandidate,
  type IntakeMetadataItem,
  type IntakeMetadataItemKind,
} from "./items";
export {
  INTAKE_METADATA_MODULE_SLUG,
  INTAKE_METADATA_SETTING_KEYS,
  getIntakeMetadataSettings,
  intakeMetadataSettingsChangeSchema,
  resolveIntakeMetadataSettings,
  setIntakeMetadataSettings,
  type IntakeMetadataSettings,
} from "./settings";
export { listIntakeMetadataInput, type IntakeMetadataListing } from "./listing";
export {
  intakeWithMetadataInputSchema,
  intakeWithMetadataJobs,
  intakeWithMetadataSteps,
  planIntakeMetadataItem,
  queueItemsFor,
  startIntakeWithMetadata,
  type IntakeWithMetadataContext,
  type IntakeWithMetadataInput,
  type IntakeWithMetadataPorts,
  type StartIntakeWithMetadataOptions,
} from "./run";
export {
  INTAKE_WORK_FOLDER_NAME,
  intakeWorkRoot,
  itemOfWorkSlot,
  openIntakeWorkFolder,
  recoverIntakeWork,
  sweepIntakeWorkRun,
  workSlotName,
} from "./work-folder";
