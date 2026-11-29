
-- Integrated profitability and small-scale autonomous entry.
-- No retroactive accounting, wage, tax, balance or population-reserve changes.
CREATE OR REPLACE FUNCTION private.npc_startup_plan(p_type text,p_region text,p_day date,p_demand numeric)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE t public.business_types%rowtype;r public.business_recipes%rowtype;g public.economic_regions%rowtype;e public.economic_resources%rowtype;
 wage numeric;staff int;cap numeric;qty numeric;fixed numeric;variable numeric;inp record;offer record;q jsonb;legal jsonb;fee numeric;ok boolean;lo numeric;hi numeric;mid numeric;price numeric;net numeric;step int;capital numeric;
BEGIN
 SELECT * INTO t FROM public.business_types WHERE id=p_type AND is_active;
 SELECT * INTO r FROM public.business_recipes WHERE business_type_id=t.id ORDER BY id LIMIT 1;
 SELECT * INTO g FROM public.economic_regions WHERE code=p_region;
 SELECT * INTO e FROM public.economic_resources WHERE code=r.output_resource;
 SELECT min(base_weekly_salary) INTO wage FROM public.business_role_templates WHERE business_type_id=t.id AND NOT can_manage;
 IF t.id IS NULL OR r.id IS NULL OR g.code IS NULL OR coalesce(wage,0)<=0 OR coalesce(p_demand,0)<=0 OR e.base_price<=0 OR r.output_quantity<=0 THEN RETURN NULL;END IF;
 legal:=public.quote_legal_levies('license',0,true,t.economic_sector_id,t.id,NULL,g.code);
 IF coalesce((legal->>'restricted')::boolean,true) THEN RETURN NULL;END IF;
 fee:=coalesce((legal->>'buyer_tax')::numeric,0);
 FOR staff IN 1..least(100,greatest(1,t.min_employees)) LOOP
  cap:=t.base_daily_capacity*staff/greatest(t.min_employees,1)::numeric*1.12*(.65+(g.roads+g.energy+g.telecom+g.industry+g.ports+g.airports)/2000);
  qty:=trunc(least(p_demand,cap*r.output_quantity*.75),3);
  IF qty<=0 THEN CONTINUE;END IF;
  fixed:=round(wage*staff/7+private.company_utilization_overhead(t.daily_overhead*(1.25-(g.energy+g.roads)/400),qty/r.output_quantity,cap),2);
  variable:=0;ok:=true;
  FOR inp IN SELECT key code,value::numeric*qty/r.output_quantity quantity FROM jsonb_each_text(r.inputs) WHERE value::numeric>0 LOOP
   SELECT i.selling_price,b.economic_sector_id,b.region_code INTO offer
   FROM public.business_inventory i JOIN public.businesses b ON b.id=i.business_id JOIN public.economic_resources er ON er.code=i.resource_code
   WHERE i.resource_code=inp.code AND b.status='active' AND b.operational_status<>'closed' AND i.available_for_sale AND i.selling_price>0 AND i.selling_price<=3*er.base_price
   AND private.unreserved_company_stock(b.id,i.resource_code,p_day)>=inp.quantity ORDER BY i.selling_price,b.id LIMIT 1;
   IF NOT FOUND THEN ok:=false;EXIT;END IF;
   q:=public.quote_legal_levies('purchase',round(inp.quantity*offer.selling_price,2),true,offer.economic_sector_id,'Insumos',NULL,offer.region_code);
   IF coalesce((q->>'restricted')::boolean,true) OR (q->>'total_debited') IS NULL THEN ok:=false;EXIT;END IF;
   variable:=variable+(q->>'total_debited')::numeric;
  END LOOP;
  IF NOT ok THEN CONTINUE;END IF;
  lo:=e.base_price;hi:=round(e.base_price*3,2);
  q:=public.quote_legal_levies('purchase',round(qty*hi,2),true,t.economic_sector_id,e.name,NULL,g.code);
  IF coalesce((q->>'restricted')::boolean,true) OR coalesce((q->>'net_amount')::numeric,0)<(fixed+variable)*1.10 THEN CONTINUE;END IF;
  FOR step IN 1..18 LOOP
   mid:=round((lo+hi)/2,4);
   q:=public.quote_legal_levies('purchase',round(qty*mid,2),true,t.economic_sector_id,e.name,NULL,g.code);
   IF NOT coalesce((q->>'restricted')::boolean,true) AND coalesce((q->>'net_amount')::numeric,0)>=(fixed+variable)*1.10 THEN hi:=mid;ELSE lo:=mid;END IF;
  END LOOP;
  price:=ceil(hi*100)/100;
  q:=public.quote_legal_levies('purchase',round(qty*price,2),true,t.economic_sector_id,e.name,NULL,g.code);
  net:=coalesce((q->>'net_amount')::numeric,0);
  IF price>e.base_price*3 OR coalesce((q->>'restricted')::boolean,true) OR net<(fixed+variable)*1.10 THEN CONTINUE;END IF;
  capital:=ceil((fee+7*fixed+3*variable)*100)/100;
  RETURN jsonb_build_object('staff',staff,'daily_output',qty,'capacity',round(cap*r.output_quantity,3),'daily_cost',round(fixed+variable,2),'daily_net_sales',net,'daily_margin',round(net-fixed-variable,2),'capital_required',capital,'unit_price',price,'price_multiplier',price/e.base_price,'legal_fee',fee,'input_daily_cost',round(variable,2),'fixed_daily_cost',fixed,'demand',p_demand,'forecast_not_guarantee',true);
 END LOOP;
 RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION private.npc_startup_plan(text,text,date,numeric) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.autonomous_entry_candidates()
 RETURNS TABLE(business_type_id text,resource_code text,region_code text,capital_required numeric,estimated_daily_cost numeric,estimated_daily_net_sales numeric,inputs_available boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 WITH day AS (SELECT (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date d),
 region AS (SELECT code FROM public.economic_regions ORDER BY population DESC,code LIMIT 1),
 gaps AS MATERIALIZED (SELECT g.* FROM day CROSS JOIN LATERAL private.essential_supply_gaps(day.d) g),
 eligible AS MATERIALIZED (
 SELECT t.id,r.output_resource,region.code region_code,coalesce(g.priority,0) priority,coalesce(g.depth,0) depth,day.d,
 private.company_entry_demand(r.output_resource,day.d) demand
 FROM public.business_types t JOIN public.business_recipes r ON r.business_type_id=t.id CROSS JOIN day CROSS JOIN region LEFT JOIN gaps g ON g.resource_code=r.output_resource
 WHERE t.is_active AND t.base_daily_capacity>0
 AND (g.resource_code IS NOT NULL OR EXISTS(SELECT 1 FROM public.businesses b JOIN public.business_recipes consumer ON consumer.business_type_id=b.business_type_id WHERE b.status='active' AND consumer.inputs ? r.output_resource))
 AND (NOT EXISTS(SELECT 1 FROM public.businesses b JOIN public.business_recipes producer ON producer.business_type_id=b.business_type_id WHERE b.status='active' AND producer.output_resource=r.output_resource)
 OR (g.resource_code IS NOT NULL AND (SELECT count(*) FROM private.autonomous_supply_observations o WHERE o.resource_code=r.output_resource AND o.operation_date BETWEEN day.d-2 AND day.d AND o.starved_companies>0 AND o.available_stock<o.required_daily)=3))
 AND (SELECT count(*) FROM public.businesses b JOIN public.business_recipes x ON x.business_type_id=b.business_type_id WHERE b.control_kind='population' AND b.status='active' AND x.output_resource=r.output_resource)<2
 AND NOT EXISTS(SELECT 1 FROM public.businesses b JOIN public.business_recipes x ON x.business_type_id=b.business_type_id WHERE b.control_kind='population' AND x.output_resource=r.output_resource AND b.created_at>statement_timestamp()-interval '14 days')
 ), plans AS MATERIALIZED (
 SELECT e.*,private.npc_startup_plan(e.id,e.region_code,e.d,e.demand) plan FROM eligible e WHERE e.demand>0
 ), chosen AS (
 SELECT DISTINCT ON(p.output_resource) p.* FROM plans p WHERE p.plan IS NOT NULL ORDER BY p.output_resource,(p.plan->>'capital_required')::numeric,p.id
 )
 SELECT c.id,c.output_resource,c.region_code,(c.plan->>'capital_required')::numeric,(c.plan->>'daily_cost')::numeric,(c.plan->>'daily_net_sales')::numeric,true
 FROM chosen c ORDER BY c.priority DESC,c.depth DESC,(c.plan->>'capital_required')::numeric,c.output_resource
$f$;

CREATE OR REPLACE FUNCTION private.company_owned_input_cost(p_business uuid,p_type text,p_units numeric,p_day date)
 RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 WITH recipe AS (SELECT inputs FROM public.business_recipes WHERE business_type_id=p_type ORDER BY id LIMIT 1),
 needs AS (SELECT key code,value::numeric*p_units qty FROM recipe CROSS JOIN LATERAL jsonb_each_text(inputs) WHERE value::numeric>0)
 SELECT CASE WHEN count(*) FILTER(WHERE i.unit_cost IS NULL OR private.unreserved_company_stock(p_business,n.code,p_day)<n.qty)>0 THEN NULL ELSE coalesce(sum(n.qty*i.unit_cost),0) END
 FROM needs n LEFT JOIN public.business_inventory i ON i.business_id=p_business AND i.resource_code=n.code
$f$;
REVOKE ALL ON FUNCTION private.company_owned_input_cost(uuid,text,numeric,date) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.company_profitability_diagnostic(p_business uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
 DECLARE b public.businesses%rowtype;t public.business_types%rowtype;r public.business_recipes%rowtype;e public.economic_resources%rowtype;
 d date:=(statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;w jsonb;daily jsonb;n int;sales numeric;gross numeric;exp numeric;national numeric;payroll numeric;fixed numeric;forecast_gross numeric;forecast_cost numeric;q jsonb;forecast_net numeric;output_price numeric;break_price numeric;lo numeric;hi numeric;mid numeric;step int;staff int;target_staff int;actual_capacity numeric;unit_inputs numeric;cost_known boolean;item record;cp numeric;contracted numeric;ref_capacity numeric;
 BEGIN
 SELECT * INTO b FROM public.businesses WHERE id=p_business AND control_kind='player';
 IF b.id IS NULL THEN RETURN NULL;END IF;
 SELECT * INTO t FROM public.business_types WHERE id=b.business_type_id;
 SELECT * INTO r FROM public.business_recipes WHERE business_type_id=t.id ORDER BY id LIMIT 1;
 SELECT * INTO e FROM public.economic_resources WHERE code=r.output_resource;
 w:=private.player_company_financial_diagnostic(b.id);
 staff:=coalesce((w->>'active_staff')::int,0);actual_capacity:=coalesce((w->>'daily_output_capacity')::numeric,0);
 payroll:=coalesce((w->>'weekly_payroll')::numeric,0)/7;fixed:=coalesce((w->>'weekly_minimum_overhead')::numeric,0)/7;
 n:=least(7,greatest(0,d-(b.created_at AT TIME ZONE 'America/Sao_Paulo')::date));
 WITH dates AS (SELECT generate_series(greatest(d-13,(b.created_at AT TIME ZONE 'America/Sao_Paulo')::date),d,interval '1 day')::date dt),
 ledger AS (SELECT accounting_date,
 coalesce(sum(amount) FILTER(WHERE type='revenue'),0) revenue,
 -coalesce(sum(amount) FILTER(WHERE type IN('expense','monthly_cost','tax','registration')),0) expenses,
 -coalesce(sum(amount) FILTER(WHERE type='tax'),0) taxes,
 coalesce(sum(amount) FILTER(WHERE type='other' AND metadata->>'kind'='capital'),0) capital,
 -coalesce(sum(amount) FILTER(WHERE type='other' AND metadata->>'kind'='inventory_purchase'),0) inventory_purchases,
 -coalesce(sum(amount) FILTER(WHERE type='other' AND metadata->>'kind'='payroll_payment'),0) payroll_paid
 FROM public.business_transactions WHERE business_id=b.id AND accounting_date BETWEEN d-13 AND d GROUP BY accounting_date)
 SELECT coalesce(jsonb_agg(jsonb_build_object('date',dates.dt,'revenue',coalesce(l.revenue,0),'expenses',coalesce(l.expenses,0),'net_result',coalesce(l.revenue,0)-coalesce(l.expenses,0),'taxes',coalesce(l.taxes,0),'capital',coalesce(l.capital,0),'inventory_purchases',coalesce(l.inventory_purchases,0),'payroll_paid',coalesce(l.payroll_paid,0),'production',coalesce(op.produced_quantity,0),'sold',coalesce(op.sold_quantity,0),'payroll_accrued',coalesce(op.payroll_accrued,0),'inputs_consumed',coalesce(op.input_cost,0),'overhead',coalesce(op.overhead,0),'partial_day',dates.dt=d) ORDER BY dates.dt DESC),'[]') INTO daily
 FROM dates LEFT JOIN ledger l ON l.accounting_date=dates.dt LEFT JOIN public.business_daily_operations op ON op.business_id=b.id AND op.operation_date=dates.dt;
 SELECT coalesce(sum(amount) FILTER(WHERE type='revenue'),0),-coalesce(sum(amount) FILTER(WHERE type IN('expense','monthly_cost','tax','registration')),0),coalesce(sum(amount) FILTER(WHERE type='revenue' AND metadata->>'kind'='national_market_sale'),0)
 INTO gross,exp,national FROM public.business_transactions WHERE business_id=b.id AND accounting_date>=d-7 AND accounting_date<d;
 sales:=coalesce(private.company_observed_sales(b.id,r.output_resource,d),0)/greatest(n,1);
 SELECT coalesce(sum(daily_quantity),0) INTO contracted FROM public.business_supply_contracts WHERE seller_business_id=b.id AND resource_code=r.output_resource AND status='active' AND ends_at>statement_timestamp();
 SELECT selling_price INTO output_price FROM public.business_inventory WHERE business_id=b.id AND resource_code=r.output_resource;
 output_price:=coalesce(output_price,round(e.base_price*b.price_multiplier,2));
 unit_inputs:=0;cost_known:=r.id IS NOT NULL AND r.output_quantity>0;
 FOR item IN SELECT key code,value::numeric/greatest(r.output_quantity,.001) qty FROM jsonb_each_text(coalesce(r.inputs,'{}')) WHERE value::numeric>0 LOOP
  SELECT unit_cost INTO cp FROM public.business_inventory WHERE business_id=b.id AND resource_code=item.code AND quantity>0;
  IF cp IS NULL THEN
   SELECT (public.quote_legal_levies('purchase',i.selling_price,true,s.economic_sector_id,'Insumos',NULL,s.region_code)->>'total_debited')::numeric INTO cp
   FROM public.business_inventory i JOIN public.businesses s ON s.id=i.business_id WHERE i.resource_code=item.code AND i.business_id<>b.id AND s.status='active' AND i.available_for_sale AND i.selling_price>0 AND private.unreserved_company_stock(s.id,i.resource_code,d)>0
   AND NOT coalesce((public.quote_legal_levies('purchase',i.selling_price,true,s.economic_sector_id,'Insumos',NULL,s.region_code)->>'restricted')::boolean,true) ORDER BY i.selling_price,s.id LIMIT 1;
  END IF;
  IF cp IS NULL THEN cost_known:=false;ELSE unit_inputs:=unit_inputs+item.qty*cp;END IF;
 END LOOP;
 forecast_gross:=CASE WHEN n>=3 THEN greatest(0,gross-national)/n ELSE NULL END;
 forecast_cost:=CASE WHEN n>=3 AND cost_known THEN payroll+fixed+fixed*(.3/.7)*greatest(0,least(1,sales/greatest(actual_capacity,.001)))+unit_inputs*sales ELSE NULL END;
 IF forecast_gross IS NOT NULL AND forecast_cost IS NOT NULL THEN
  q:=public.quote_legal_levies('purchase',round(forecast_gross,2),true,b.economic_sector_id,coalesce(e.name,'Insumos'),NULL,b.region_code);
  IF NOT coalesce((q->>'restricted')::boolean,true) THEN forecast_net:=coalesce((q->>'net_amount')::numeric,0)-forecast_cost;END IF;
 END IF;
 IF n>=3 AND cost_known AND sales>0 AND forecast_cost IS NOT NULL AND output_price>0 THEN
  lo:=.01;hi:=least(100000000,greatest(output_price*10,forecast_cost/sales*10,1));
  q:=public.quote_legal_levies('purchase',round(sales*hi,2),true,b.economic_sector_id,coalesce(e.name,'Insumos'),NULL,b.region_code);
  IF NOT coalesce((q->>'restricted')::boolean,true) AND coalesce((q->>'net_amount')::numeric,0)>=forecast_cost THEN
   FOR step IN 1..24 LOOP
    mid:=(lo+hi)/2;q:=public.quote_legal_levies('purchase',round(sales*mid,2),true,b.economic_sector_id,coalesce(e.name,'Insumos'),NULL,b.region_code);
    IF NOT coalesce((q->>'restricted')::boolean,true) AND coalesce((q->>'net_amount')::numeric,0)>=forecast_cost THEN hi:=mid;ELSE lo:=mid;END IF;
   END LOOP;break_price:=ceil(hi*100)/100;
  END IF;
 END IF;
 -- Estimate staffing at actual current productivity, not a compulsory staffing minimum.
 ref_capacity:=actual_capacity/nullif(private.player_workforce_efficiency(staff+CASE WHEN b.owner_operates THEN .25 ELSE 0 END,t.min_employees,1,1,0),0);
 IF n>=3 AND ref_capacity>0 AND sales>0 THEN
  SELECT min(x) INTO target_staff FROM generate_series(0,least(1000,greatest(1,t.min_employees*5))) x WHERE ref_capacity*private.player_workforce_efficiency(x+CASE WHEN b.owner_operates THEN .25 ELSE 0 END,t.min_employees,1,1,0)>=greatest(sales,contracted);
 END IF;
 RETURN jsonb_build_object('model','integrated_profitability_v1','days_observed',n,'daily',daily,'recent_revenue',gross,'recent_expenses',exp,'recent_net_result',gross-exp,'public_purchase_revenue',national,'observed_daily_units',round(sales,3),'contracted_daily_units',contracted,'current_unit_price',output_price,'break_even_unit_price',break_price,'input_unit_cost',CASE WHEN cost_known THEN round(unit_inputs,4) ELSE NULL END,'forecast_daily_revenue',round(forecast_gross,2),'forecast_daily_cost',round(forecast_cost,2),'forecast_daily_net',round(forecast_net,2),'forecast_weekly_net',round(forecast_net*7,2),'forecast_not_guarantee',true,'active_staff',staff,'reference_staff',t.min_employees,'demand_capacity_staff',target_staff,'daily_capacity',actual_capacity,'capacity_utilization_estimate',CASE WHEN n>=3 AND actual_capacity>0 THEN round(least(100,sales/actual_capacity*100),1) ELSE NULL END,'weekly_payroll',round(payroll*7,2),'cash',w->'cash','minimum_cash_reserve',w->'minimum_cash_reserve','warnings',w->'warnings','projection_excludes_national_sales',true);
 END $f$;
REVOKE ALL ON FUNCTION private.company_profitability_diagnostic(uuid) FROM PUBLIC,anon,authenticated;

DO $patch$
DECLARE d text;old text;
BEGIN
 d:=pg_get_functiondef('private.manage_autonomous_enterprises(date)'::regprocedure);
 IF strpos(d,'budget numeric; tx uuid; v_result jsonb;')=0 THEN RAISE EXCEPTION 'NPC declaration changed';END IF;
 d:=replace(d,'budget numeric; tx uuid; v_result jsonb;','budget numeric; tx uuid; v_result jsonb; startup jsonb;');
 old:='-- Require conservative revenue coverage using the actual market and legal quote.';
 IF strpos(d,old)=0 OR strpos(d,'SELECT * INTO kind FROM public.business_types WHERE id=candidate.business_type_id;')=0 THEN RAISE EXCEPTION 'NPC entry gate changed';END IF;
 d:=substring(d,1,strpos(d,old)-1)||$s$startup:=private.npc_startup_plan(candidate.business_type_id,candidate.region_code,p_day,private.company_entry_demand(candidate.resource_code,p_day));
 IF startup IS NULL OR (startup->>'capital_required')::numeric<>candidate.capital_required OR (startup->>'capital_required')::numeric>budget THEN CONTINUE;END IF;
 $s$||substring(d,strpos(d,'SELECT * INTO kind FROM public.business_types WHERE id=candidate.business_type_id;'));
 d:=replace(d,$s$'capital_source','population_savings')) RETURNING$s$,$s$'capital_source','population_savings','startup_plan',startup,'startup_model','integrated_profitability_v1')) RETURNING$s$);
 d:=replace(d,'FOR workers IN 1..kind.min_employees LOOP',$s$FOR workers IN 1..(startup->>'staff')::int LOOP$s$);
 d:=replace(d,'SET employees=kind.min_employees,market_value=candidate.capital_required',$s$SET employees=(startup->>'staff')::int,market_value=candidate.capital_required$s$);
 d:=replace(d,$s$price_multiplier=(private.economy_sector_viability(kind.id,candidate.region_code)->>'suggested_price_multiplier')::numeric$s$,$s$price_multiplier=(startup->>'price_multiplier')::numeric$s$);
 IF strpos(d,$s$price_multiplier=(startup->>'price_multiplier')::numeric$s$)=0 OR strpos(d,$s$FOR workers IN 1..(startup->>'staff')::int$s$)=0 OR strpos(d,$s$'startup_plan',startup$s$)=0 THEN RAISE EXCEPTION 'NPC integration incomplete';END IF;
 EXECUTE d;
 d:=pg_get_functiondef('private.simulate_company_day(uuid,date)'::regprocedure);
 IF strpos(d,'physical_capacity numeric;')=0 THEN RAISE EXCEPTION 'Production declaration changed';END IF;
 d:=replace(d,'physical_capacity numeric;','physical_capacity numeric; estimated_variable numeric; estimated_sale jsonb; estimated_price numeric; margin_limited boolean:=false; startup_units numeric;');
 old:='units:=least(units,planned_units);';
 IF strpos(d,old)=0 THEN RAISE EXCEPTION 'Production planning changed';END IF;
 d:=replace(d,old,$s$
 IF b.control_kind='population' AND b.metadata->>'startup_model'='integrated_profitability_v1' AND p_day-b.created_at::date BETWEEN 0 AND 6 THEN
  startup_units:=least(coalesce((b.metadata->'startup_plan'->>'daily_output')::numeric,0),private.company_entry_demand(recipe.output_resource,p_day));
  planned_units:=greatest(least(physical_capacity,greatest(0,startup_units-output_stock)/greatest(recipe.output_quantity,.001)),least(physical_capacity,greatest(0,contracted-output_stock)/greatest(recipe.output_quantity,.001)));
 END IF;
 units:=least(units,planned_units);$s$);
 old:='overhead:=private.company_utilization_overhead(kind.daily_overhead*(1.25-(region.energy+region.roads)/400),units,physical_capacity);';
 IF strpos(d,old)=0 THEN RAISE EXCEPTION 'Production overhead changed';END IF;
 d:=replace(d,old,$s$
 IF units>0 AND p_day=current_date THEN
  estimated_variable:=private.company_owned_input_cost(b.id,kind.id,units,p_day);
  SELECT coalesce(i.selling_price,round(e.base_price*b.price_multiplier,2)) INTO estimated_price FROM public.economic_resources e LEFT JOIN public.business_inventory i ON i.business_id=b.id AND i.resource_code=e.code WHERE e.code=recipe.output_resource;
  IF estimated_variable IS NOT NULL AND estimated_price>0 THEN
   estimated_sale:=public.quote_legal_levies('purchase',round(units*recipe.output_quantity*estimated_price,2),true,b.economic_sector_id,'Insumos',NULL,b.region_code);
   IF NOT coalesce((estimated_sale->>'restricted')::boolean,true) AND coalesce((estimated_sale->>'net_amount')::numeric,0)<estimated_variable+greatest(0,kind.daily_overhead*(1.25-(region.energy+region.roads)/400)*.30*units/greatest(physical_capacity,.001)) THEN
    units:=least(units,greatest(0,trunc((contracted-output_stock)/greatest(recipe.output_quantity,.001),3)));
    margin_limited:=true;
   END IF;
  END IF;
 END IF;
 $s$||old);
 d:=replace(d,$s$'balance_model','observed_sales_variable_overhead_v1'$s$,$s$'balance_model','observed_sales_variable_overhead_v1','profitability_model','integrated_profitability_v1','margin_limited',margin_limited$s$);
 EXECUTE d;
 d:=pg_get_functiondef('private.adjust_population_company(uuid,numeric)'::regprocedure);
 old:='and headcount<least(1000,kind.min_employees*20) and sold_ratio>.65 then';
 IF strpos(d,old)=0 THEN RAISE EXCEPTION 'NPC expansion condition changed';END IF;
 d:=replace(d,old,$s$and headcount<least(1000,kind.min_employees*20) and sold_ratio>.65
  and EXISTS(SELECT 1 FROM public.business_recipes r WHERE r.business_type_id=kind.id
    AND private.company_observed_sales(b.id,r.output_resource,current_date)/7>=kind.base_daily_capacity*r.output_quantity*greatest(1,headcount)/greatest(1,kind.min_employees)*.55
    AND private.company_entry_demand(r.output_resource,current_date)>0)
  and p_net>role.base_weekly_salary then$s$);
 d:=replace(d,'headcount>greatest(1,floor(kind.min_employees*.5))',$s$headcount>(CASE WHEN b.metadata->>'startup_model'='integrated_profitability_v1' THEN 1 ELSE greatest(1,floor(kind.min_employees*.5)) END)$s$);
 EXECUTE d;
 d:=pg_get_functiondef('public.get_company_management(uuid)'::regprocedure);
 old:=$s$jsonb_build_object('workforce_diagnostic',private.player_company_financial_diagnostic(b.id))$s$;
 IF strpos(d,old)=0 THEN RAISE EXCEPTION 'Management authorization or prior diagnostics changed';END IF;
 d:=replace(d,old,$s$jsonb_build_object('workforce_diagnostic',private.player_company_financial_diagnostic(b.id),'profitability_diagnostic',private.company_profitability_diagnostic(b.id))$s$);
 EXECUTE d;
END $patch$;
