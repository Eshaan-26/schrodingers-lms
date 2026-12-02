DO $fix$
DECLARE definition text;
BEGIN
  definition := pg_get_functiondef('public.capacity_workspace(text,text,jsonb)'::regprocedure);
  IF position('DO UPDATE SET count=count+1' IN definition) = 0 THEN
    RAISE EXCEPTION 'Expected login rate-limit statement missing';
  END IF;
  EXECUTE replace(definition, 'DO UPDATE SET count=count+1', 'DO UPDATE SET count=login_limits.count+1');
END
$fix$;
