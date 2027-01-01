-- Reversible browse index; never rewrite event IDs, watchlist references, or subscriptions.
CREATE OR REPLACE VIEW public.pnw_event_catalog WITH (security_invoker = true) AS
WITH normalized AS (
 SELECT e.*,
 lower(regexp_replace(trim(e.title),'[[:space:]]+',' ','g')) AS _title,
 lower(trim(e.town)) AS _town,
 CASE WHEN trim(coalesce(e.time,'')) ~* '^([01]?[0-9]|2[0-3]):[0-5][0-9]$|^(0?[1-9]|1[0-2]):[0-5][0-9] ?[AP]M$' THEN trim(e.time)::time::text ELSE lower(trim(coalesce(e.time,''))) END AS _time,
 lower(trim(coalesce(e.venue_location,''))) AS _venue,
 lower(regexp_replace(trim(coalesce(e.description,'')),'[[:space:]]+',' ','g')) AS _description
 FROM public.events e
), classified AS (
 SELECT n.*,
 (source_group = 'High Schools' AND
   (_title ~ '^(day [0-9]+|abcd|badc|efgh|e-plt-fgh|plt check-in|administrative day|pro d day|professional (development|developemnt) day|early dismissal|literacy [0-9]+ assessments|school(s)? (closed|open|re-?open)|classes resume|first day of semester|last (school )?day|semester [0-9]+ (start|begin)|semester turnaround day|turnaround day|non-instructional day|cross catchment registration|winter break|spring break|indigenous focus day.*no school|welcome back!|pac meeting|evening parent/guardian-teacher conferences|black excellence day|pink shirt day)'
    OR _title = 'good friday &amp; easter weekend' OR _title ~ '^(bc day|canada day|family day|easter monday|good friday|new year.s (day|eve)|victoria day)([[:space:]]*\(school closed\))?$')) AS school_notice,
 CASE WHEN source IN ('City of Ferndale (Main Calendar)','City of Ferndale (Meetings)') AND _venue <> '' THEN 'ferndale'
 WHEN source_group='High Schools' AND town='Abbotsford' AND (_title='public board meeting' OR _title LIKE 'dpac meeting%' OR _title='anxious, aggressive, and shut-down kids: practical strategies for change') AND _description <> '' THEN 'abbotsford-district'
 ELSE NULL END AS _shared
 FROM normalized n
), keyed AS (
 SELECT c.*,
 CASE
 WHEN _shared IS NOT NULL THEN 'shared:'||md5(concat_ws('|',_shared,_title,_town,event_date::text,_time,_venue,_description))
 WHEN school_notice THEN 'notice:'||md5(concat_ws('|',_title,_town,event_date::text,_time,_venue,_description,CASE WHEN _title ~ '^(pac meeting|evening parent/guardian-teacher conferences|early dismissal|day [0-9]+|abcd|badc|efgh|e-plt-fgh|plt check-in)' THEN source ELSE '' END))
 ELSE 'row:'||id::text END AS browse_key
 FROM classified c
)
SELECT id,title,town,area,region,event_date,time,category,who,frequency,price,drive_min,match_score,source,source_group,social_platform,url,image_url,description,created_at,external_id,venue_location,image_visual,
 coalesce(school_notice,false) AS school_notice,browse_key,
 min(id) OVER (PARTITION BY browse_key) AS canonical_event_id,
 CASE
 WHEN _title = '' OR _title IN ('local event','untitled','event','tbd','calendar','upcoming events') THEN 'placeholder'
 WHEN _title ~ '(^|[^a-z])(cancelled|canceled|cancellation)([^a-z]|$)' THEN 'cancelled'
 WHEN source_group='Libraries' AND _title ~ '^((all (wcls )?libraries|(.+ )?library|all branches|(.+ )?branch)[[:space:]]+(closes?|closed|closing)([^a-z]|$)|closing early([^a-z]|$)|closed (for|on|early|today)([^a-z]|$))' THEN 'closure'
 WHEN source_group IN ('High Schools','Local Colleges','Schools & Colleges') AND (_title ~ '^(christmas break|holiday break|statutory holiday|school (is )?closed|campus (is )?closed)([^a-z]|$)' OR (_title ~ '^(new year.s (day|eve)|christmas day|boxing day|family day|canada day|bc day|good friday|easter monday|victoria day)$' AND _description ~ '(^|[^a-z])(closed|statutory holiday)([^a-z]|$)')) THEN 'calendar-notice'
 WHEN source='Massey Theatre' AND _title='massey theatre' AND url ~* '/venue/massey-theatre/?([?#]|$)' THEN 'venue-placeholder'
 ELSE NULL END AS quality_reason
FROM keyed;
GRANT SELECT ON public.pnw_event_catalog TO anon, authenticated, service_role;
-- Canonical public-activity view for analytics; app uses catalog aliases after applying source preferences.
CREATE OR REPLACE VIEW public.pnw_unique_events WITH (security_invoker = true) AS
 SELECT * FROM public.pnw_event_catalog WHERE id=canonical_event_id AND NOT school_notice AND quality_reason IS NULL;
GRANT SELECT ON public.pnw_unique_events TO anon, authenticated, service_role;
