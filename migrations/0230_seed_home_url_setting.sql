-- The application's HOME URL: the address the Synology NAS is reached at from outside,
-- which links the app hands out (a shared exhibition) are built on. See
-- 0230_seed_home_url_setting.md. Blank until an admin sets it.
INSERT OR IGNORE INTO sys_app_settings (key, value, description)
VALUES (
  'home_url',
  '',
  'The address this application is reached at from outside (e.g. https://home.example.com). Links the app hands out, like a shared exhibition, start with it. Blank = not set.'
);
