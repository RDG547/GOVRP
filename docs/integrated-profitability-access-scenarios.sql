-- Run only in rollback transaction on test database.
BEGIN;

DO $test$
DECLARE owner_id uuid; other_id uuid; bid uuid; result jsonb; rejected boolean:=false; demand numeric; plan jsonb; a record;
BEGIN
 SELECT id,b.owner_id INTO bid,owner_id FROM public.businesses b WHERE b.control_kind='player' AND b.status='active' AND b.owner_id IS NOT NULL ORDER BY b.id LIMIT 1;
 SELECT p.id INTO other_id FROM public.profiles p WHERE p.id<>owner_id AND NOT private.can_manage_company(bid,p.id) LIMIT 1;
 IF bid IS NULL OR other_id IS NULL THEN RAISE EXCEPTION 'Auth test coverage unavailable';END IF;
 PERFORM set_config('request.jwt.claim.sub',owner_id::text,true);
 result:=public.get_company_management(bid);
 IF result->'profitability_diagnostic'->>'model'<>'integrated_profitability_v1' OR result->'workforce_diagnostic' IS NULL THEN RAISE EXCEPTION 'Owner RPC missing diagnostics';END IF;
 PERFORM set_config('request.jwt.claim.sub',other_id::text,true);
 BEGIN PERFORM public.get_company_management(bid);
 EXCEPTION WHEN insufficient_privilege THEN rejected:=true;END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unauthorized access to profitability panel';END IF;
 PERFORM set_config('request.jwt.claim.sub','',true);
END $test$;
SELECT scenario, round(demand,3) demand, private.npc_startup_plan('papel_celulose','AC',current_date,demand) plan
FROM (SELECT label scenario,private.company_entry_demand('paper',current_date)*factor demand FROM (VALUES('zero',0::numeric),('low',.5),('current',1),('high',2)) x(label,factor))y;

ROLLBACK;
