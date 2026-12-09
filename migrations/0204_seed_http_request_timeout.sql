INSERT OR IGNORE INTO sys_app_settings (key, value, description)
VALUES (
  'http_request_timeout_seconds',
  '0',
  'Seconds a request to an outside service (Google sign-in, geocoding, lyrics, song stories, weather, YouTube) may take before it is abandoned. 0 = no timeout.'
);
