CREATE INDEX IF NOT EXISTS login_limits_expiry ON capacity_private.login_limits(until);
CREATE INDEX IF NOT EXISTS sessions_user ON capacity_private.sessions(user_id);

CREATE FUNCTION capacity_private.revoke_password_sessions() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, capacity_private
AS $trigger$
BEGIN
  DELETE FROM sessions WHERE user_id=NEW.id;
  RETURN NEW;
END
$trigger$;
REVOKE ALL ON FUNCTION capacity_private.revoke_password_sessions() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER revoke_password_sessions
AFTER UPDATE OF password ON capacity_private.users
FOR EACH ROW WHEN (OLD.password IS DISTINCT FROM NEW.password)
EXECUTE FUNCTION capacity_private.revoke_password_sessions();

DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.capacity_workspace(text,text,jsonb)'::regprocedure);
  anchor text := '    ELSE RAISE EXCEPTION ''Unknown workspace operation'' USING ERRCODE=''22023'';';
BEGIN
  IF strpos(definition, anchor) = 0 THEN
    RAISE EXCEPTION 'Expected workspace operation marker missing';
  END IF;
  EXECUTE replace(definition, anchor, $cases$
    WHEN 'consume_auth_budget' THEN
      IF jsonb_array_length(arguments_json) <> 8 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$WITH consumed AS (
        INSERT INTO login_limits(key,count,until) VALUES (%1$L,1,%2$L),(%3$L,1,%4$L),(%5$L,1,%6$L)
        ON CONFLICT(key) DO UPDATE SET count=CASE WHEN login_limits.until <= %7$L THEN 1 ELSE least(login_limits.count+1,1000) END,
        until=CASE WHEN login_limits.until <= %8$L THEN excluded.until ELSE login_limits.until END
        RETURNING key,count
      ) SELECT coalesce(jsonb_agg(to_jsonb(consumed)),'[]'::jsonb) FROM consumed$query$;
      writes := false;
    WHEN 'signup_without_disclosure' THEN
      IF jsonb_array_length(arguments_json) <> 4 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO users(name,email,password,role) VALUES (%1$L,%2$L,%3$L,%4$L) ON CONFLICT(email) DO NOTHING$query$;
      writes := true;
    WHEN 'session_for_current_password' THEN
      IF jsonb_array_length(arguments_json) <> 5 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO sessions(token,user_id,expiry) SELECT %1$L,id,%2$L::bigint FROM users
        WHERE id=%3$L AND password=%4$L AND role=%5$L AND status='Approved' FOR SHARE$query$;
      writes := true;
    WHEN 'change_password' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE users SET password=%1$L WHERE id=%2$L AND password=%3$L AND status='Approved'$query$;
      writes := true;
$cases$ || anchor);
END
$migration$;
