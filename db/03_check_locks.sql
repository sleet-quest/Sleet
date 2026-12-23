-- Run after 01 and 02. Every row must say ok = true.
SELECT r.rolname AS role, x.name AS object,
       CASE WHEN x.open
            THEN has_table_privilege(r.rolname, x.name, 'SELECT')
                 AND NOT has_table_privilege(r.rolname, x.name, 'INSERT, UPDATE, DELETE')
            ELSE NOT (has_schema_privilege(r.rolname, 'sleet', 'USAGE')
                 OR has_table_privilege(r.rolname, x.name, 'SELECT, INSERT, UPDATE, DELETE'))
       END AS ok
FROM pg_roles r
CROSS JOIN (
  SELECT format('sleet.%I', tablename) AS name, false AS open FROM pg_tables WHERE schemaname = 'sleet'
  UNION ALL VALUES ('public.sleet_agents', true), ('public.sleet_flakes', true)
) x
WHERE r.rolname IN ('authenticated', 'anonymous')
ORDER BY ok, role, object;
