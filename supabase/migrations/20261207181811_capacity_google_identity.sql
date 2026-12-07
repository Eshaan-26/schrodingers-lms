ALTER TABLE capacity_private.users ADD COLUMN google_subject text UNIQUE
  CHECK (google_subject IS NULL OR google_subject ~ '^[A-Za-z0-9_-]{1,128}$');

DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.capacity_workspace(text,text,jsonb)'::regprocedure);
  anchor text := '    ELSE RAISE EXCEPTION ''Unknown workspace operation'' USING ERRCODE=''22023'';';
BEGIN
  IF strpos(definition, anchor) = 0 THEN
    RAISE EXCEPTION 'Expected workspace operation marker missing';
  END IF;
  EXECUTE replace(definition, anchor, $cases$
    WHEN 'google_find' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT * FROM users WHERE google_subject=%1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'google_link' THEN
      IF jsonb_array_length(arguments_json) <> 4 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE users SET google_subject=%1$L WHERE id=%2$L AND email=%3$L AND status='Approved' AND (google_subject IS NULL OR google_subject=%4$L)$query$;
      writes := true;
    WHEN 'google_register' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO users(name,email,role,google_subject) VALUES (%1$L,%2$L,'Trainee',%3$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
$cases$ || anchor);
END
$migration$;
