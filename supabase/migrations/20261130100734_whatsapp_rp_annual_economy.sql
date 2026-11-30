CREATE OR REPLACE FUNCTION private.bot_economy_year_report(p_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE y public.economic_periods%ROWTYPE; growth numeric; presidents text; ministers text;
BEGIN
 SELECT * INTO y FROM public.economic_periods WHERE id=p_id AND period_type='year';
 IF NOT FOUND THEN RETURN 'Ano sem registro econômico.'; END IF;
 SELECT coalesce(i.real_value,i.nominal_value) INTO growth FROM public.economic_indicators i
 WHERE i.period_id=y.id AND i.indicator_code='gdp_growth_annual' AND i.status='official';
 WITH changes AS (
  SELECT g.id, coalesce((h.value->>'at')::timestamptz,g.term_starts_at) AS begins,
    nullif(h.value->>'head_id','')::uuid AS person_id,
    least(coalesce(g.ended_at,'infinity'::timestamptz),coalesce(g.term_ends_at,'infinity'::timestamptz)) AS finishes
  FROM public.government_terms g
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(g.leadership_history)='array' AND jsonb_array_length(g.leadership_history)>0
   THEN g.leadership_history ELSE jsonb_build_array(jsonb_build_object('at',g.term_starts_at,'head_id',g.original_president_id)) END) h
 ), spans AS (
  SELECT *,least(finishes,lead(begins,1,'infinity'::timestamptz) OVER(PARTITION BY id ORDER BY begins)) AS ends FROM changes
 ), people AS (
  SELECT s.person_id,min(s.begins) first_at, coalesce(nullif(p.full_name,''),p.username,'Nome não registrado') AS name
  FROM spans s LEFT JOIN public.profiles p ON p.id=s.person_id
  WHERE s.person_id IS NOT NULL AND s.begins<least(y.ends_at,now()) AND s.ends>greatest(y.starts_at,s.begins)
  GROUP BY s.person_id,p.full_name,p.username
 )
 SELECT string_agg(name,', ' ORDER BY first_at,person_id) INTO presidents FROM people;
 WITH people AS (
  SELECT m.user_id,min(m.appointed_at) first_at,coalesce(nullif(p.full_name,''),p.username,'Nome não registrado') AS name
  FROM public.ministers m LEFT JOIN public.government_ministries gm ON gm.id=m.ministry_id
  LEFT JOIN public.profiles p ON p.id=m.user_id
  WHERE (m.ministry ILIKE '%economia%' OR gm.name ILIKE '%economia%')
    AND m.appointed_at<least(y.ends_at,now())
    AND coalesce(m.ended_at,'infinity'::timestamptz)>greatest(y.starts_at,m.appointed_at)
  GROUP BY m.user_id,p.full_name,p.username
 )
 SELECT string_agg(name,', ' ORDER BY first_at,user_id) INTO ministers FROM people;
 RETURN '📊 *Economia — ano RP '||y.rp_year||'*'
  ||E'\nPeríodo: 01/01 a 31/12 (calendário RP)'
  ||E'\n\n📈 Crescimento real do PIB: '||CASE WHEN y.status='closed' THEN
   coalesce((CASE WHEN growth>0 THEN '+' ELSE '' END)||replace(round(growth,2)::text,'.',',')||'%','indisponível (sem base comparável)')
   WHEN y.ends_at_rp<=public.real_date_to_rp_date(now()) THEN 'aguardando fechamento oficial'
   ELSE 'ano em andamento' END
  ||E'\n🏛️ Presidente(s): '||coalesce(presidents,'Sem registro no período')
  ||E'\n💼 Ministro(s) da Economia: '||coalesce(ministers,'Sem registro no período')
  ||E'\n\nConsulte !economia historico para outros anos.';
END $$;
REVOKE ALL ON FUNCTION private.bot_economy_year_report(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.bot_whatsapp_economy(p_selector text DEFAULT NULL,p_sender_jid text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE selector text:=lower(trim(coalesce(p_selector,''))); result text; y uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Serviço não autorizado.' USING errcode='42501'; END IF;
 IF selector='' THEN
  RETURN public.bot_whatsapp_command('economia',p_sender_jid)||E'\n\n📚 !economia historico — anos do RP\n!economia ANO — resultado e governantes do ano.';
 ELSIF selector IN ('historico','histórico','anos') THEN
  SELECT string_agg(rp_year::text||' — '||label,E'\n' ORDER BY rp_year DESC) INTO result FROM (
   SELECT p.rp_year,CASE WHEN p.status='closed' THEN coalesce((CASE WHEN coalesce(i.real_value,i.nominal_value)>0 THEN '+' ELSE '' END)||replace(round(coalesce(i.real_value,i.nominal_value),2)::text,'.',',')||'%','indisponível')
    WHEN p.ends_at_rp<=public.real_date_to_rp_date(now()) THEN 'aguardando fechamento'
    ELSE 'em andamento' END label
   FROM public.economic_periods p LEFT JOIN public.economic_indicators i ON i.period_id=p.id AND i.indicator_code='gdp_growth_annual' AND i.status='official'
   WHERE p.period_type='year' AND p.starts_at_rp<=public.real_date_to_rp_date(now())
   ORDER BY p.rp_year DESC LIMIT 25
  ) x;
  RETURN '📚 *Histórico econômico — anos RP*'||E'\n\n'||coalesce(result,'Nenhum ano registrado.')||E'\n\nJaneiro a dezembro do RP. Use !economia ANO para consultar qualquer ano e seus governantes.';
 ELSIF selector ~ '^[0-9]{1,4}$' THEN
  SELECT id INTO y FROM public.economic_periods WHERE period_type='year' AND rp_year=selector::integer AND starts_at_rp<=public.real_date_to_rp_date(now()) ORDER BY starts_at DESC LIMIT 1;
  IF y IS NULL THEN RETURN 'Ano não encontrado. Consulte !economia historico.'; END IF;
  RETURN private.bot_economy_year_report(y);
 ELSE RETURN 'Use !economia, !economia historico ou !economia ANO.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.bot_whatsapp_economy(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bot_whatsapp_economy(text,text) TO service_role;
CREATE OR REPLACE FUNCTION private.enqueue_whatsapp_economy_years(p_activated_at timestamptz)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE inserted integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.whatsapp_bot_settings WHERE id AND enabled) THEN RETURN 0; END IF;
 INSERT INTO public.whatsapp_bot_events(event_kind,source_table,source_id,title,message,target_group_jid,expires_at)
 SELECT 'government','economic_periods',p.id::text||':annual:'||g.jid,
  'Fechamento econômico — '||p.rp_year||' RP',private.bot_economy_year_report(p.id),g.jid,now()+interval '48 hours'
 FROM public.economic_periods p
 CROSS JOIN public.whatsapp_bot_groups g
 WHERE p.period_type='year' AND p.status='closed' AND p.ends_at_rp<=public.real_date_to_rp_date(now())
  AND p.closed_at>=greatest(p_activated_at,now()-interval '48 hours',g.updated_at)
  AND g.enabled AND g.is_official AND g.bot_joined AND g.notify_government
 ON CONFLICT(event_kind,source_table,source_id) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 RETURN inserted;
END $$;
REVOKE ALL ON FUNCTION private.enqueue_whatsapp_economy_years(timestamptz) FROM PUBLIC,anon,authenticated;
SELECT cron.schedule('govrp-whatsapp-annual-economy','* * * * *',
 format('SELECT private.enqueue_whatsapp_economy_years(%L::timestamptz);',clock_timestamp()));