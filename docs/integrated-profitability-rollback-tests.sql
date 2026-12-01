-- Run only in a disposable environment or within an explicitly rolled-back test transaction.
BEGIN;

DO $test$
DECLARE day date:=(statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
 before_money numeric;after_money numeric;wallet numeric;after_wallet numeric;cfg private.autonomous_economy_config%rowtype;
 result jsonb;repeated jsonb;cycle jsonb;cycle2 jsonb;new_count integer;candidate record;startup jsonb;d jsonb;diag_count integer:=0;item record;new_id uuid;before_ops bigint;after_ops bigint;before_tx bigint;after_tx bigint;before_market numeric;after_market numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('govrp:stock-market'));
 PERFORM pg_advisory_xact_lock(hashtextextended('govrp:company-economy',0));
 SELECT (SELECT sum(balance) FROM public.accounts)+(SELECT treasury_balance FROM public.government_finances WHERE id=1) INTO before_money;
 SELECT balance INTO wallet FROM public.accounts WHERE account_kind='population';
 SELECT balance INTO before_market FROM public.accounts WHERE account_kind='national_market';
 SELECT * INTO cfg FROM private.autonomous_economy_config WHERE id=true;
 -- Verify financial series against the ledger for every active player company.
 FOR item IN SELECT id,employees FROM public.businesses WHERE status='active' AND control_kind='player' LOOP
  d:=private.company_profitability_diagnostic(item.id);
  IF d->>'model'<>'integrated_profitability_v1' OR (d->>'active_staff')::int<>item.employees OR jsonb_array_length(d->'daily')<1 OR jsonb_array_length(d->'daily')>14 THEN RAISE EXCEPTION 'Diagnostic failed for %',item.id;END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(d->'daily') x WHERE (x->>'net_result')::numeric<>(x->>'revenue')::numeric-(x->>'expenses')::numeric) THEN RAISE EXCEPTION 'Ledger mismatch';END IF;
  IF (SELECT coalesce(sum(amount) FILTER(WHERE type='revenue'),0) FROM public.business_transactions WHERE business_id=item.id AND accounting_date=day)<>(d->'daily'->0->>'revenue')::numeric THEN RAISE EXCEPTION 'Today revenue mismatch';END IF;
  diag_count:=diag_count+1;
 END LOOP;
 IF diag_count=0 THEN RAISE EXCEPTION 'No player diagnostic coverage';END IF;
 IF private.npc_startup_plan('papel_celulose','AC',day,0) IS NOT NULL THEN RAISE EXCEPTION 'Zero demand permitted';END IF;
 SELECT * INTO candidate FROM private.autonomous_entry_candidates() WHERE inputs_available ORDER BY capital_required LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'No funded candidate for live rollback opening';END IF;
 startup:=private.npc_startup_plan(candidate.business_type_id,candidate.region_code,day,private.company_entry_demand(candidate.resource_code,day));
 IF startup IS NULL OR (startup->>'daily_margin')::numeric<=0 OR (startup->>'capital_required')::numeric>trunc(wallet*(1-cfg.population_reserve_ratio),2) THEN RAISE EXCEPTION 'Plan viability/reserve failed';END IF;
 IF (startup->>'staff')::int>=(SELECT min_employees FROM public.business_types WHERE id=candidate.business_type_id) THEN RAISE EXCEPTION 'No smaller startup validated';END IF;
 IF NOT EXISTS(SELECT 1 FROM private.autonomous_economy_runs WHERE operation_date=day AND created_count=0) THEN RAISE EXCEPTION 'Unsafe to replay existing actual entry in test';END IF;
 DELETE FROM private.autonomous_economy_runs WHERE operation_date=day AND created_count=0;
 result:=private.manage_autonomous_enterprises(day);
 repeated:=private.manage_autonomous_enterprises(day);
 IF (result->>'entries')::int<1 OR (result->>'entries')::int>cfg.max_entries_per_day OR NOT coalesce((repeated->>'idempotent')::boolean,false) THEN RAISE EXCEPTION 'NPC real creation/idempotency failed';END IF;
 SELECT balance INTO after_wallet FROM public.accounts WHERE account_kind='population';
 IF wallet-after_wallet<>(result->>'capital_transferred')::numeric OR after_wallet<wallet*cfg.population_reserve_ratio THEN RAISE EXCEPTION 'Population reserve conservation failed';END IF;
 SELECT count(*) INTO new_count FROM public.businesses WHERE metadata->>'startup_model'='integrated_profitability_v1' AND created_at>=day::timestamp AT TIME ZONE 'America/Sao_Paulo';
 IF new_count<>(result->>'entries')::int THEN RAISE EXCEPTION 'Startup count mismatch';END IF;
 IF EXISTS(SELECT 1 FROM public.businesses b WHERE metadata->>'startup_model'='integrated_profitability_v1' AND (b.cnpj_document_id IS NULL OR b.employees<>(SELECT count(*) FROM public.business_employees e WHERE e.business_id=b.id AND e.fired_at IS NULL) OR b.employees<>(b.metadata->'startup_plan'->>'staff')::int)) THEN RAISE EXCEPTION 'Startup registration/staff mismatch';END IF;
 -- Existing engine processes newly created companies; earlier production and household
 -- consumption are not repeated. This validates interaction with the real supply pipeline.
 cycle:=private.run_company_economy();
 SELECT count(*) INTO before_ops FROM public.business_daily_operations;
 SELECT count(*) INTO before_tx FROM public.transactions;
 cycle2:=private.run_company_economy();
 SELECT count(*) INTO after_ops FROM public.business_daily_operations;
 SELECT count(*) INTO after_tx FROM public.transactions;
 IF before_ops<>after_ops OR before_tx<>after_tx THEN RAISE EXCEPTION 'Repeated integrated engine mutated transactions/production';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.businesses b JOIN public.business_daily_operations o ON o.business_id=b.id WHERE b.metadata->>'startup_model'='integrated_profitability_v1' AND o.operation_date=day AND o.metadata->>'profitability_model'='integrated_profitability_v1' AND o.produced_quantity>0) THEN RAISE EXCEPTION 'New NPC did not complete physical production';END IF;
 SELECT (SELECT sum(balance) FROM public.accounts)+(SELECT treasury_balance FROM public.government_finances WHERE id=1) INTO after_money;
 IF before_money<>after_money OR EXISTS(SELECT 1 FROM public.accounts WHERE balance<0) OR EXISTS(SELECT 1 FROM public.business_inventory WHERE quantity<0) OR EXISTS(SELECT 1 FROM public.national_market_stock WHERE quantity<0) THEN RAISE EXCEPTION 'Integrated monetary or inventory integrity failed';END IF;
 SELECT balance INTO after_market FROM public.accounts WHERE account_kind='national_market';
 IF before_market<>after_market THEN RAISE EXCEPTION 'Already completed market cycle changed';END IF;
 IF has_function_privilege('anon','private.company_profitability_diagnostic(uuid)','EXECUTE') OR has_function_privilege('authenticated','private.npc_startup_plan(text,text,date,numeric)','EXECUTE') THEN RAISE EXCEPTION 'Private helper leaked';END IF;
END $test$;
SELECT 'integrated_entry_production_panel_conservation_passed' result,
 (SELECT count(*) FROM public.businesses WHERE metadata->>'startup_model'='integrated_profitability_v1') pilot_count,
 (SELECT jsonb_agg(jsonb_build_object('name',b.name,'employees',b.employees,'plan',b.metadata->'startup_plan','produced',o.produced_quantity,'input_cost',o.input_cost,'payroll',o.payroll_accrued)) FROM public.businesses b JOIN public.business_daily_operations o ON o.business_id=b.id AND o.operation_date=current_date WHERE b.metadata->>'startup_model'='integrated_profitability_v1') pilots,
 private.economy_accounting_reconciliation_snapshot() audit;

ROLLBACK;
