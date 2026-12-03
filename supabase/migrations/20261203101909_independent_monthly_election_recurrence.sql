
CREATE OR REPLACE FUNCTION private.ensure_monthly_recurring_elections()
RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 cfg jsonb; plans jsonb; entry record; plan jsonb; previous public.elections%ROWTYPE;
 next_id uuid; next_start timestamptz; next_end timestamptz; next_vote_start timestamptz; next_vote_end timestamptz;
 seq integer; created uuid[]:=ARRAY[]::uuid[]; changed boolean:=false; moment timestamptz:=clock_timestamp();
BEGIN
 -- Serialize the scheduler and API synchronization against the same plan row.
 SELECT value INTO cfg FROM public.system_settings WHERE key='automatic_elections' FOR UPDATE;
 IF NOT FOUND OR jsonb_typeof(cfg->'plans') IS DISTINCT FROM 'object' THEN RETURN created; END IF;
 plans:=cfg->'plans';
 FOR entry IN SELECT key,value FROM jsonb_each(plans) LOOP
  plan:=entry.value;
  IF coalesce(plan->>'enabled','false')<>'true' THEN CONTINUE; END IF;
  BEGIN
   SELECT * INTO previous FROM public.elections WHERE id=coalesce(nullif(plan->>'last_election_id',''),nullif(plan->>'root_election_id',''),entry.key)::uuid;
   IF NOT FOUND OR previous.extraordinary OR previous.archived_at IS NOT NULL OR previous.status IN ('Cancelled','Canceled','Archived') OR moment<previous.voting_end_date THEN CONTINUE; END IF;
   -- Regular monthly calendar in Brasilia; never derive dates from extraordinary elections.
   next_start:=((previous.candidacy_start_date AT TIME ZONE 'America/Sao_Paulo')+interval '1 month') AT TIME ZONE 'America/Sao_Paulo';
   next_end:=((previous.candidacy_end_date AT TIME ZONE 'America/Sao_Paulo')+interval '1 month') AT TIME ZONE 'America/Sao_Paulo';
   next_vote_start:=((previous.voting_start_date AT TIME ZONE 'America/Sao_Paulo')+interval '1 month') AT TIME ZONE 'America/Sao_Paulo';
   next_vote_end:=((previous.voting_end_date AT TIME ZONE 'America/Sao_Paulo')+interval '1 month') AT TIME ZONE 'America/Sao_Paulo';
   IF next_vote_end<=moment THEN RAISE WARNING 'Recurring election plan % needs review: missed an entire calendar cycle',entry.key; CONTINUE; END IF;
   seq:=coalesce(nullif(plan->>'sequence','')::integer,substring(previous.name from '^[0-9]+')::integer,1)+1;
   SELECT id INTO next_id FROM public.elections WHERE election_type_id=previous.election_type_id AND NOT extraordinary AND archived_at IS NULL
    AND candidacy_start_date=next_start AND voting_start_date=next_vote_start ORDER BY created_at,id LIMIT 1;
   IF NOT FOUND THEN
    INSERT INTO public.elections(name,description,election_type_id,seats_available,candidacy_start_date,candidacy_end_date,voting_start_date,voting_end_date,extraordinary,election_mode,quorum_min_votes)
    VALUES(seq||'ª '||regexp_replace(previous.name,'^[0-9]+[ªº]?[[:space:]]+',''),
     regexp_replace(coalesce(previous.description,''),'^[0-9]+[ªº]',seq||'ª'),previous.election_type_id,previous.seats_available,
     next_start,next_end,next_vote_start,next_vote_end,false,'direct',previous.quorum_min_votes)
    RETURNING id INTO next_id;
    created:=array_append(created,next_id);
   END IF;
   plan:=plan||jsonb_build_object('last_election_id',next_id,'root_election_id',coalesce(plan->>'root_election_id',entry.key),'sequence',seq,'updated_at',moment,
    'generated_election_ids',CASE WHEN coalesce(plan->'generated_election_ids','[]'::jsonb) @> jsonb_build_array(next_id) THEN coalesce(plan->'generated_election_ids','[]'::jsonb) ELSE coalesce(plan->'generated_election_ids','[]'::jsonb)||jsonb_build_array(next_id) END);
   plans:=jsonb_set(plans,ARRAY[entry.key],plan);
   changed:=true;
  EXCEPTION WHEN OTHERS THEN
   RAISE WARNING 'Recurring election plan %: % (%)',entry.key,SQLERRM,SQLSTATE;
  END;
 END LOOP;
 IF changed THEN
  UPDATE public.system_settings SET value=cfg||jsonb_build_object('plans',plans,'updated_at',moment) WHERE key='automatic_elections';
 END IF;
 RETURN created;
END $$;
REVOKE ALL ON FUNCTION private.ensure_monthly_recurring_elections() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.ensure_monthly_recurring_elections()
RETURNS uuid[] LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Serviço não autorizado.' USING errcode='42501'; END IF;
 RETURN private.ensure_monthly_recurring_elections();
END $$;
REVOKE ALL ON FUNCTION public.ensure_monthly_recurring_elections() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_monthly_recurring_elections() TO service_role;
SELECT cron.schedule('govrp-monthly-recurring-elections','5 9 * * *','SELECT private.ensure_monthly_recurring_elections();');
