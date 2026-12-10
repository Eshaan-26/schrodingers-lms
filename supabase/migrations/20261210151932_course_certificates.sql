ALTER TABLE capacity_private.courses ADD COLUMN certificate_mode text NOT NULL DEFAULT 'automatic'
  CHECK (certificate_mode IN ('automatic', 'review'));

CREATE TABLE capacity_private.course_certificates (
  user_id integer NOT NULL,
  course_id integer NOT NULL,
  reference text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(8), 'hex'),
  recipient text NOT NULL,
  course_title text NOT NULL,
  issuer text NOT NULL,
  completed text NOT NULL,
  issued text NOT NULL DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  approved_by integer REFERENCES capacity_private.users(id),
  share_token text UNIQUE,
  PRIMARY KEY (user_id, course_id),
  FOREIGN KEY (user_id, course_id) REFERENCES capacity_private.enrollments(user_id, course_id)
);
ALTER TABLE capacity_private.course_certificates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE capacity_private.course_certificates FROM PUBLIC, anon, authenticated;

-- Capture legacy credentials already earned under the automatic policy.
INSERT INTO capacity_private.course_certificates (user_id, course_id, recipient, course_title, issuer, completed, issued)
SELECT e.user_id,e.course_id,u.name,c.title,c.trainer,e.completed,e.completed
FROM capacity_private.enrollments e
JOIN capacity_private.users u ON u.id=e.user_id
JOIN capacity_private.courses c ON c.id=e.course_id
WHERE e.completed IS NOT NULL
ON CONFLICT (user_id, course_id) DO NOTHING;

CREATE FUNCTION capacity_private.issue_automatic_certificate() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, capacity_private
AS $trigger$
DECLARE
  course courses%ROWTYPE;
BEGIN
  SELECT * INTO course FROM courses WHERE id=NEW.course_id FOR SHARE;
  IF course.certificate_mode = 'automatic' THEN
    INSERT INTO course_certificates(user_id,course_id,recipient,course_title,issuer,completed)
    SELECT NEW.user_id,NEW.course_id,name,course.title,course.trainer,NEW.completed
    FROM users WHERE id=NEW.user_id
    ON CONFLICT(user_id,course_id) DO NOTHING;
  END IF;
  RETURN NEW;
END
$trigger$;
REVOKE ALL ON FUNCTION capacity_private.issue_automatic_certificate() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER issue_automatic_certificate
AFTER UPDATE OF completed ON capacity_private.enrollments
FOR EACH ROW WHEN (OLD.completed IS NULL AND NEW.completed IS NOT NULL)
EXECUTE FUNCTION capacity_private.issue_automatic_certificate();

DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.capacity_workspace(text,text,jsonb)'::regprocedure);
  anchor text := '    ELSE RAISE EXCEPTION ''Unknown workspace operation'' USING ERRCODE=''22023'';';
BEGIN
  IF strpos(definition, anchor) = 0 THEN
    RAISE EXCEPTION 'Expected workspace operation marker missing';
  END IF;
  EXECUTE replace(definition, anchor, $cases$
    WHEN 'course_create_with_certificate' THEN
      IF jsonb_array_length(arguments_json) <> 9 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO courses(title,category,trainer,owner,theme,duration,description,lessons,certificate_mode) VALUES (%1$L,%2$L,%3$L,%4$L,%5$L,%6$L,%7$L,%8$L,%9$L)$query$;
      writes := true;
    WHEN 'certificate_policy' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE courses SET certificate_mode=%1$L WHERE id=%2$L AND owner=%3$L$query$;
      writes := true;
    WHEN 'certificate_student_list' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT course_id,reference,recipient,course_title,issuer,completed,issued,share_token FROM course_certificates WHERE user_id=%1$L) AS t$query$;
      writes := false;
    WHEN 'certificate_review_list' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (
        SELECT e.user_id,e.course_id,u.name,c.title,e.completed,d.issued FROM enrollments e
        JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=e.user_id
        LEFT JOIN course_certificates d ON d.user_id=e.user_id AND d.course_id=e.course_id
        WHERE e.completed IS NOT NULL AND (%1$L::integer IS NULL OR c.owner=%2$L) ORDER BY e.completed DESC) AS t$query$;
      writes := false;
    WHEN 'certificate_approve' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO course_certificates(user_id,course_id,recipient,course_title,issuer,completed,approved_by)
        SELECT e.user_id,e.course_id,u.name,c.title,c.trainer,e.completed,c.owner
        FROM enrollments e JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=e.user_id
        WHERE e.user_id=%1$L AND e.course_id=%2$L AND c.owner=%3$L AND e.completed IS NOT NULL
        ON CONFLICT(user_id,course_id) DO NOTHING$query$;
      writes := true;
    WHEN 'certificate_share' THEN
      IF jsonb_array_length(arguments_json) <> 4 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE course_certificates SET share_token=CASE WHEN %1$L::text IS NULL THEN NULL ELSE coalesce(share_token,%2$L) END
        WHERE user_id=%3$L AND course_id=%4$L$query$;
      writes := true;
    WHEN 'certificate_verify' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT reference,recipient,course_title,issuer,completed,issued FROM course_certificates WHERE share_token=%1$L) AS t LIMIT 1$query$;
      writes := false;
$cases$ || anchor);
END
$migration$;
