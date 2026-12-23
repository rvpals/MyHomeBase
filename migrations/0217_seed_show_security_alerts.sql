INSERT OR IGNORE INTO sys_app_settings (key, value, description)
VALUES (
  'show_security_alerts',
  'true',
  'Whether admins see the home-screen banners for unreviewed failed sign-ins and suspicious site visits. Off hides the banners only; the logs keep recording.'
);
