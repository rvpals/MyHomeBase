INSERT OR IGNORE INTO sys_app_settings (key, value, description)
VALUES (
  'allow_public_signup',
  'false',
  'Whether visitors can create their own account from the sign-in page, and whether an unknown Google account gets one on first sign-in. Off: only an admin (or the create-user CLI) makes accounts.'
);
