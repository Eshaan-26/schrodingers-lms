CREATE TABLE capacity_private.workspace_host_keys (
  name text PRIMARY KEY,
  secret_hash text NOT NULL CHECK (secret_hash ~ '^[a-f0-9]{64}$')
);
REVOKE ALL ON TABLE capacity_private.workspace_host_keys FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.capacity_workspace(workspace_secret text, operation text, arguments_json jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, capacity_private
AS $rpc$
DECLARE
  settings capacity_private.workspace_configuration%ROWTYPE;
  statement text;
  parameters text[];
  result jsonb;
  changes integer;
  writes boolean := false;
  proof text;
  stored text;
BEGIN
  SELECT * INTO settings FROM capacity_private.workspace_configuration WHERE singleton;
  IF settings.secret_hash IS NULL OR workspace_secret IS NULL OR length(workspace_secret) <> 64
    OR (extensions.digest(workspace_secret, 'sha256') IS DISTINCT FROM decode(settings.secret_hash,'hex')
      AND NOT EXISTS (SELECT 1 FROM capacity_private.workspace_host_keys h
        WHERE decode(h.secret_hash,'hex')=extensions.digest(workspace_secret,'sha256'))) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(arguments_json) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023';
  END IF;
  CASE operation
    WHEN 'password_hash' THEN
      proof := arguments_json->>0;
      IF proof IS NULL OR proof !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid password proof' USING ERRCODE='22023'; END IF;
      RETURN to_jsonb(extensions.crypt(proof,extensions.gen_salt('bf',12)));
    WHEN 'password_verify' THEN
      proof := arguments_json->>0;
      stored := arguments_json->>1;
      IF proof IS NULL OR proof !~ '^[a-f0-9]{64}$' THEN RETURN 'false'::jsonb; END IF;
      RETURN to_jsonb(coalesce(extensions.crypt(proof,coalesce(stored,settings.dummy_password_hash))=stored,false));
    WHEN 'file_write' THEN
      INSERT INTO capacity_private.file_chunks(resource_id,part,data)
        VALUES ((arguments_json->>0)::uuid,(arguments_json->>1)::integer,decode(arguments_json->>2,'base64'));
      RETURN 'true'::jsonb;
    WHEN 'file_read' THEN
      SELECT to_jsonb(replace(encode(data,'base64'),chr(10),'')) INTO result
      FROM capacity_private.file_chunks WHERE resource_id=(arguments_json->>0)::uuid AND part=(arguments_json->>1)::integer;
      RETURN result;
    WHEN 'file_delete' THEN
      DELETE FROM capacity_private.file_chunks WHERE resource_id=(arguments_json->>0)::uuid;
      RETURN 'true'::jsonb;
    WHEN 'q_5be529cbf32a71cc' THEN
      IF jsonb_array_length(arguments_json) <> 5 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO users(name,email,role,status,profile) VALUES(%1$L,%2$L,%3$L,%4$L,%5$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_8cf010940c5d3c79' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT id FROM users WHERE name = %1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_1d2c33cc890f58ea' THEN
      IF jsonb_array_length(arguments_json) <> 9 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO courses VALUES (%1$L,%2$L,%3$L,%4$L,%5$L,%6$L,%7$L,%8$L,%9$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_4794680efd048911' THEN
      IF jsonb_array_length(arguments_json) <> 6 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO questionnaires VALUES (%1$L,%2$L,(SELECT owner FROM courses WHERE id = %3$L),%4$L,%5$L,%6$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_a4821a27a4f2a966' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT id FROM users WHERE email = %1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_6b743f736af7dfb3' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO enrollments(user_id,course_id,progress) VALUES (%1$L,1,'[0]'),(%2$L,2,'[]') ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_592ee9b018a48151' THEN
      IF jsonb_array_length(arguments_json) <> 0 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO announcements(id,kind,title,body,created) VALUES (1,'Announcement','December learning calendar','Explore this month’s courses and set aside time to learn with your team.','2026-12-02'),(2,'New content','Data Literacy materials added','Read the quick guide in the trainer library before starting the course.','2026-11-28'),(3,'Achievement','Facilitation cohort graduates','Congratulations to everyone who completed the Facilitation Essentials cohort.','2026-11-24') ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_559986e53cd3ce9f' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT id FROM resources WHERE id = %1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_ba2367374f923512' THEN
      IF jsonb_array_length(arguments_json) <> 6 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO resources(id,owner,course_id,title,kind,filename,mime,size) VALUES (%1$L,(SELECT owner FROM courses WHERE id=2),2,%2$L,%3$L,%4$L,%5$L,%6$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_451194a1256f6267' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO users(name,email,password,role,status) VALUES (%1$L,%2$L,%3$L,'Admin','Approved') ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_e8dd9c40f7efd033' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = %1$L AND s.expiry > %2$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_2e659899b3222451' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$DELETE FROM sessions WHERE token = %1$L$query$;
      writes := true;
    WHEN 'q_6f21477d90b52a30' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$DELETE FROM sessions WHERE expiry <= %1$L$query$;
      writes := true;
    WHEN 'q_8bb9a8a28b183228' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO sessions VALUES (%1$L,%2$L,%3$L)$query$;
      writes := true;
    WHEN 'q_3e4e5c4be44ef130' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT * FROM users WHERE email = %1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_746706d6e0d33d72' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT count, until FROM login_limits WHERE key=%1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_255ad8a6803ae83b' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$DELETE FROM login_limits WHERE until <= %1$L$query$;
      writes := true;
    WHEN 'q_125b2df365f919ce' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO login_limits VALUES (%1$L,1,%2$L) ON CONFLICT(key) DO UPDATE SET count=count+1$query$;
      writes := true;
    WHEN 'q_d7a8f1b5779fd533' THEN
      IF jsonb_array_length(arguments_json) <> 4 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO users(name,email,password,role) VALUES (%1$L,%2$L,%3$L,%4$L)$query$;
      writes := true;
    WHEN 'q_c37f90470a23e73a' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$DELETE FROM login_limits WHERE key=%1$L$query$;
      writes := true;
    WHEN 'q_276a39b246fd61e5' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT * FROM courses WHERE id = %1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_04a54aea0f8650f8' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT * FROM enrollments WHERE user_id = %1$L AND course_id = %2$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_7c2ae2ae3843d0db' THEN
      IF jsonb_array_length(arguments_json) <> 0 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT * FROM courses ORDER BY id) AS t$query$;
      writes := false;
    WHEN 'q_48f6def2491d5fed' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT * FROM enrollments WHERE user_id = %1$L) AS t$query$;
      writes := false;
    WHEN 'q_83075f8ca52b4a8f' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT q.id,q.course_id,q.owner,q.title,q.deadline,c.category,c.title AS course,a.score,a.total FROM questionnaires q JOIN courses c ON c.id=q.course_id LEFT JOIN attempts a ON a.quiz_id=q.id AND a.user_id=%1$L ORDER BY q.deadline) AS t$query$;
      writes := false;
    WHEN 'q_845ff00e2c315790' THEN
      IF jsonb_array_length(arguments_json) <> 0 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT * FROM announcements ORDER BY created DESC,id DESC) AS t$query$;
      writes := false;
    WHEN 'q_52e52bb770bf981b' THEN
      IF jsonb_array_length(arguments_json) <> 0 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT r.*,u.name AS trainer,c.title AS course FROM resources r LEFT JOIN users u ON r.owner=u.id LEFT JOIN courses c ON c.id=r.course_id ORDER BY r.created DESC) AS t$query$;
      writes := false;
    WHEN 'q_93c797c394ebd25b' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT u.name,c.title,e.completed,e.progress,c.lessons FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE (%1$L IS NULL OR c.owner=%2$L) ORDER BY e.enrolled DESC) AS t$query$;
      writes := false;
    WHEN 'q_5faa54d29aedf81d' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT u.name,q.title,a.score,a.total,a.submitted FROM attempts a JOIN users u ON u.id=a.user_id JOIN questionnaires q ON q.id=a.quiz_id WHERE (%1$L IS NULL OR q.owner=%2$L) ORDER BY a.submitted DESC) AS t$query$;
      writes := false;
    WHEN 'q_3360032f16c30f77' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT c.title,f.rating,f.comment,f.created FROM feedback f JOIN courses c ON c.id=f.course_id WHERE (%1$L IS NULL OR c.owner=%2$L) ORDER BY f.created DESC) AS t$query$;
      writes := false;
    WHEN 'q_61842da503719a7b' THEN
      IF jsonb_array_length(arguments_json) <> 0 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM (SELECT id,name,email,role,status,profile,created FROM users ORDER BY id) AS t$query$;
      writes := false;
    WHEN 'q_c1c1bbc7859a25f9' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT * FROM resources WHERE id=%1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_6bbc1157218aa52e' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT * FROM questionnaires WHERE id=%1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_e3905735ec4282e3' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT quiz_id FROM attempts WHERE quiz_id=%1$L AND user_id=%2$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_da05911801bd7008' THEN
      IF jsonb_array_length(arguments_json) <> 4 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO attempts(quiz_id,user_id,score,total) VALUES (%1$L,%2$L,%3$L,%4$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_85f92fb003dbf8f8' THEN
      IF jsonb_array_length(arguments_json) <> 8 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO resources(id,owner,course_id,title,kind,filename,mime,size) VALUES (%1$L,%2$L,%3$L,%4$L,%5$L,%6$L,%7$L,%8$L)$query$;
      writes := true;
    WHEN 'q_0251139905b544a5' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE users SET name=%1$L,profile=%2$L WHERE id=%3$L$query$;
      writes := true;
    WHEN 'q_fbe0836ead9d86c5' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE courses SET trainer=%1$L WHERE owner=%2$L$query$;
      writes := true;
    WHEN 'q_87667a61ee38f108' THEN
      IF jsonb_array_length(arguments_json) <> 2 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO enrollments(user_id,course_id) VALUES (%1$L,%2$L) ON CONFLICT DO NOTHING$query$;
      writes := true;
    WHEN 'q_467d3950b1d6d356' THEN
      IF jsonb_array_length(arguments_json) <> 6 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE enrollments SET progress=CASE WHEN EXISTS(SELECT 1 FROM jsonb_array_elements_text(progress::jsonb) WHERE value=%1$L::text) THEN progress ELSE (progress::jsonb || jsonb_build_array(%2$L::integer))::text END, completed=CASE WHEN completed IS NOT NULL THEN completed WHEN jsonb_array_length(progress::jsonb)+(NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(progress::jsonb) WHERE value=%3$L::text))::integer >= %4$L THEN to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ELSE NULL END WHERE user_id=%5$L AND course_id=%6$L$query$;
      writes := true;
    WHEN 'q_8d881d39586157e7' THEN
      IF jsonb_array_length(arguments_json) <> 4 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO feedback(user_id,course_id,rating,comment) VALUES (%1$L,%2$L,%3$L,%4$L) ON CONFLICT(user_id,course_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,created=to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')$query$;
      writes := true;
    WHEN 'q_dbfd0d0371601575' THEN
      IF jsonb_array_length(arguments_json) <> 8 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO courses(title,category,trainer,owner,theme,duration,description,lessons) VALUES (%1$L,%2$L,%3$L,%4$L,%5$L,%6$L,%7$L,%8$L)$query$;
      writes := true;
    WHEN 'q_e00d9de8444c09bd' THEN
      IF jsonb_array_length(arguments_json) <> 5 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO questionnaires(course_id,owner,title,deadline,questions) VALUES (%1$L,%2$L,%3$L,%4$L,%5$L)$query$;
      writes := true;
    WHEN 'q_2aa74833db58f321' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$INSERT INTO announcements(kind,title,body) VALUES (%1$L,%2$L,%3$L)$query$;
      writes := true;
    WHEN 'q_15453b313c089ca1' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$SELECT to_jsonb(t) FROM (SELECT id,email FROM users WHERE id=%1$L) AS t LIMIT 1$query$;
      writes := false;
    WHEN 'q_45d47a03537b653f' THEN
      IF jsonb_array_length(arguments_json) <> 3 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$UPDATE users SET role=%1$L,status=%2$L WHERE id=%3$L$query$;
      writes := true;
    WHEN 'q_bec0175d96a7870b' THEN
      IF jsonb_array_length(arguments_json) <> 1 THEN RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023'; END IF;
      statement := $query$DELETE FROM sessions WHERE user_id=%1$L$query$;
      writes := true;
    ELSE RAISE EXCEPTION 'Unknown workspace operation' USING ERRCODE='22023';
  END CASE;
  SELECT coalesce(array_agg(parameter ORDER BY ordinal),ARRAY[]::text[]) INTO parameters
    FROM jsonb_array_elements_text(arguments_json) WITH ORDINALITY AS a(parameter,ordinal);
  IF writes THEN
    EXECUTE format(statement, VARIADIC parameters);
    GET DIAGNOSTICS changes = ROW_COUNT;
    RETURN jsonb_build_object('changes',changes);
  END IF;
  EXECUTE format(statement, VARIADIC parameters) INTO result;
  RETURN result;
END;
$rpc$;
