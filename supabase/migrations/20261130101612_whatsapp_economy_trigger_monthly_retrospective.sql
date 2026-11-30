CREATE OR REPLACE FUNCTION private.bot_economy_year_report(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
 SELECT string_agg('• '||name,E'\n' ORDER BY first_at,person_id) INTO presidents FROM people;
 WITH people AS (
  SELECT m.user_id,min(m.appointed_at) first_at,coalesce(nullif(p.full_name,''),p.username,'Nome não registrado') AS name
  FROM public.ministers m LEFT JOIN public.government_ministries gm ON gm.id=m.ministry_id
  LEFT JOIN public.profiles p ON p.id=m.user_id
  WHERE (m.ministry ILIKE '%economia%' OR gm.name ILIKE '%economia%')
    AND m.appointed_at<least(y.ends_at,now())
    AND coalesce(m.ended_at,'infinity'::timestamptz)>greatest(y.starts_at,m.appointed_at)
  GROUP BY m.user_id,p.full_name,p.username
 )
 SELECT string_agg('• '||name,E'\n' ORDER BY first_at,user_id) INTO ministers FROM people;
 RETURN '📊 *Economia — ano RP '||y.rp_year||'*'
  ||E'\n\nPeríodo: 01/01 a 31/12 (calendário RP)'
  ||E'\n\n📈 *Crescimento real do PIB*\n'||CASE WHEN y.status='closed' THEN
   coalesce((CASE WHEN growth>0 THEN '+' ELSE '' END)||replace(round(growth,2)::text,'.',',')||'%','indisponível (sem base comparável)')
   WHEN y.ends_at_rp<=public.real_date_to_rp_date(now()) THEN 'aguardando fechamento oficial'
   ELSE 'ano em andamento' END
  ||E'\n\n🏛️ *Presidente(s)*\n'||coalesce(presidents,'Sem registro no período')
  ||E'\n\n💼 *Ministro(s) da Economia*\n'||coalesce(ministers,'Sem registro no período')
  ||E'\n\nConsulte !economia historico para outros anos.';
END $function$
;
CREATE OR REPLACE FUNCTION public.bot_whatsapp_economy(p_selector text DEFAULT NULL::text, p_sender_jid text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE selector text:=lower(trim(coalesce(p_selector,''))); result text; y uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Serviço não autorizado.' USING errcode='42501'; END IF;
 IF selector='' THEN
  RETURN public.bot_whatsapp_command('economia',p_sender_jid)||E'\n\n📚 *Histórico anual*\n\n!economia historico — anos do RP\n\n!economia ANO — resultado e governantes do ano.';
 ELSIF selector IN ('historico','histórico','anos') THEN
  SELECT string_agg(rp_year::text||' — '||label,E'\n\n' ORDER BY rp_year DESC) INTO result FROM (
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
END $function$
;

CREATE OR REPLACE FUNCTION private.bot_whatsapp_annual_economy_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE report text;
BEGIN
 IF NEW.period_type<>'year' OR NEW.status<>'closed' OR NEW.ends_at_rp>public.real_date_to_rp_date(now()) THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
   IF OLD.status='closed' THEN RETURN NEW; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.whatsapp_bot_settings WHERE id AND enabled) THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.whatsapp_bot_groups WHERE enabled AND is_official AND bot_joined AND notify_government) THEN RETURN NEW; END IF;
 report:=private.bot_economy_year_report(NEW.id);
 -- The report already has a headline; the delivery formatter supplies the announcement headline.
 report:=substring(report from position(E'\n' in report)+1);
 INSERT INTO public.whatsapp_bot_events(event_kind,source_table,source_id,title,message,target_group_jid,expires_at)
 SELECT 'government','economic_periods',NEW.id::text||':annual:'||g.jid,
  '📊 Fechamento econômico — '||NEW.rp_year||' RP',ltrim(report,E'\n'),g.jid,now()+interval '48 hours'
 FROM public.whatsapp_bot_groups g WHERE g.enabled AND g.is_official AND g.bot_joined AND g.notify_government
 ON CONFLICT(event_kind,source_table,source_id) DO NOTHING;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'GOVRP annual WhatsApp outbox: period %, SQLSTATE %',NEW.id,SQLSTATE;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.bot_whatsapp_annual_economy_trigger() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER whatsapp_annual_economy_closed AFTER INSERT OR UPDATE OF status ON public.economic_periods
FOR EACH ROW WHEN (NEW.period_type='year' AND NEW.status='closed') EXECUTE FUNCTION private.bot_whatsapp_annual_economy_trigger();
SELECT cron.unschedule('govrp-whatsapp-annual-economy') WHERE EXISTS(SELECT 1 FROM cron.job WHERE jobname='govrp-whatsapp-annual-economy');

CREATE OR REPLACE FUNCTION private.bot_monthly_retrospective(p_start timestamptz,p_end timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE elections_count integer; votes bigint; bills_count integer; citizens integer; parties integer; business_count integer;
 annual text; headlines text; leaders text; election_names text; first_month boolean;
BEGIN
 first_month:=p_start='2026-10-30 00:00:00-03'::timestamptz;
 SELECT count(DISTINCT s.election_id),coalesce(sum(s.total_valid_votes),0) INTO elections_count,votes
 FROM public.election_settlements s WHERE s.status='settled' AND s.processed_at>=p_start AND s.processed_at<p_end;
 SELECT string_agg('• '||name,E'\n' ORDER BY first_at) INTO election_names FROM (
  SELECT e.name,min(s.processed_at) first_at FROM public.election_settlements s JOIN public.elections e ON e.id=s.election_id
  WHERE s.status='settled' AND s.processed_at>=p_start AND s.processed_at<p_end
  GROUP BY e.id,e.name ORDER BY first_at LIMIT 5
 ) x;
 SELECT count(*) INTO bills_count FROM public.bills WHERE created_at>=p_start AND created_at<p_end;
 SELECT count(*) INTO citizens FROM public.profiles WHERE onboarding_completed AND deleted_at IS NULL;
 SELECT count(*) INTO parties FROM public.political_parties WHERE is_active;
 SELECT count(*) INTO business_count FROM public.businesses WHERE created_at>=p_start AND created_at<p_end AND control_kind='player';
 SELECT string_agg('• '||left(title,140),E'\n' ORDER BY created_at) INTO headlines FROM (
  SELECT title,created_at FROM public.news_articles WHERE created_at>=p_start AND created_at<p_end
  AND source_event_type='institutional_appointment' ORDER BY created_at DESC LIMIT 4
 ) x;
 SELECT string_agg('• '||name||' — '||reason,E'\n' ORDER BY at) INTO leaders FROM (
 SELECT coalesce(nullif(p.full_name,''),p.username,'Nome não registrado') name,
  left(coalesce(h.value->>'reason','Mudança de governo'),80) reason,(h.value->>'at')::timestamptz at
 FROM public.government_terms g CROSS JOIN LATERAL jsonb_array_elements(coalesce(g.leadership_history,'[]'::jsonb)) h
 LEFT JOIN public.profiles p ON p.id=nullif(h.value->>'head_id','')::uuid
 WHERE (h.value->>'at')::timestamptz>=p_start AND (h.value->>'at')::timestamptz<p_end
 ORDER BY at DESC LIMIT 6) x;
 SELECT string_agg('• '||rp_year||': '||label,E'\n' ORDER BY rp_year) INTO annual FROM (
 SELECT p.rp_year,CASE WHEN p.status='closed' THEN coalesce((CASE WHEN coalesce(i.real_value,i.nominal_value)>0 THEN '+' ELSE '' END)||replace(round(coalesce(i.real_value,i.nominal_value),2)::text,'.',',')||'%','sem base comparável')
 ELSE 'aguardando fechamento oficial' END label
 FROM public.economic_periods p LEFT JOIN public.economic_indicators i ON i.period_id=p.id AND i.indicator_code='gdp_growth_annual' AND i.status='official'
 WHERE p.period_type='year' AND p.ends_at>=p_start AND p.ends_at<p_end ORDER BY p.rp_year DESC LIMIT 8
 ) x;
 RETURN CASE WHEN first_month THEN '🎂 Um mês de GOV.RP na vida real! No RP, já parece que vivemos várias temporadas de uma série política. E olha que mal começamos!' ELSE '🍿 Mais um mês na vida real, vários capítulos no RP! Hora de conferir o que aconteceu na nossa República.' END
 ||E'\n\n🗓️ *Período no RP: '||to_char(public.real_date_to_rp_date(p_start) AT TIME ZONE 'UTC','DD/MM/YYYY')||' a '||to_char(public.real_date_to_rp_date(p_end) AT TIME ZONE 'UTC','DD/MM/YYYY')||'*'
 ||E'\n\n🗳️ *Nas urnas*\n'||elections_count||' eleição(ões) apurada(s), com '||votes||' votos válidos somados entre as disputas.'
 ||coalesce(E'\n'||election_names,'')||CASE WHEN elections_count>0 THEN E'\nA urna trabalhou, viu? 😂' ELSE '' END
 ||CASE WHEN leaders IS NOT NULL THEN E'\n\n🏛️ *No Planalto*\n'||leaders||E'\nA cadeira presidencial certamente não é decoração.' ELSE '' END
 ||E'\n\n📜 *No Parlamento*\n'||bills_count||' projetos apresentados no período. '||CASE WHEN bills_count>0 THEN 'O Diário Oficial que lute! 😂' ELSE 'Até o Diário Oficial tirou um respiro.' END
 ||CASE WHEN headlines IS NOT NULL THEN E'\n\n⚖️ *Destaques institucionais*\n'||headlines ELSE '' END
 ||E'\n\n💰 *Economia*\n'||coalesce(annual,'Nenhum ano-calendário encerrado neste período.')||E'\n'||business_count||' novas empresas de jogadores registradas no período.'
 ||E'\n\n👥 *Nossa comunidade hoje*\n'||citizens||' cidadãos cadastrados com cidadania concluída e '||parties||' partidos ativos.'
 ||E'\n\nObrigado a todos que fazem parte desta história. Que venham os próximos capítulos — e que o próximo governo consiga terminar o café antes da próxima crise! ☕🇧🇷';
END $$;
REVOKE ALL ON FUNCTION private.bot_monthly_retrospective(timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.enqueue_whatsapp_monthly_retrospective()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE local_day date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
 month_key text:=to_char(local_day,'YYYY-MM'); prev_month date:=(date_trunc('month',local_day)-interval '1 month')::date;
 prev_day date; period_start timestamptz; report text; inserted integer:=0;
BEGIN
 -- 30th in real life; February uses its last day. No daily polling.
 IF extract(day from local_day)<>30 AND NOT (extract(month from local_day)=2 AND extract(month from local_day+1)=3) THEN RETURN 0; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.whatsapp_bot_settings WHERE id AND enabled) THEN RETURN 0; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.whatsapp_bot_groups g WHERE g.enabled AND g.bot_joined AND g.is_official AND NOT EXISTS(
  SELECT 1 FROM public.whatsapp_bot_events e WHERE e.event_kind='manual' AND e.source_table='govrp_monthly_retrospective' AND e.source_id=month_key||':'||g.jid
 )) THEN RETURN 0; END IF;
 prev_day:=least(prev_month+29,(prev_month+interval '1 month - 1 day')::date);
 SELECT min(created_at) INTO period_start FROM public.whatsapp_bot_events WHERE source_table='govrp_monthly_retrospective' AND source_id LIKE to_char(prev_month,'YYYY-MM')||':%';
 period_start:=coalesce(period_start,CASE WHEN month_key='2026-11' THEN '2026-10-30 00:00-03'::timestamptz ELSE (prev_day+time '12:00') AT TIME ZONE 'America/Sao_Paulo' END);
 report:=private.bot_monthly_retrospective(period_start,now());
 INSERT INTO public.whatsapp_bot_events(event_kind,source_table,source_id,title,message,target_group_jid,expires_at)
 SELECT 'manual','govrp_monthly_retrospective',month_key||':'||g.jid,
 CASE WHEN month_key='2026-11' THEN '🎉 GOV.RP — 1 MÊS DE HISTÓRIA!' ELSE '🎬 RETROSPECTIVA GOV.RP' END,
 report,g.jid,now()+interval '48 hours'
 FROM public.whatsapp_bot_groups g WHERE g.enabled AND g.is_official AND g.bot_joined
 ON CONFLICT(event_kind,source_table,source_id) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT; RETURN inserted;
END $$;
REVOKE ALL ON FUNCTION private.enqueue_whatsapp_monthly_retrospective() FROM PUBLIC,anon,authenticated;
SELECT cron.schedule('govrp-whatsapp-monthly-retrospective','0 15 30 * *','SELECT private.enqueue_whatsapp_monthly_retrospective();');
SELECT cron.schedule('govrp-whatsapp-retrospective-february','0 15 28,29 2 *','SELECT private.enqueue_whatsapp_monthly_retrospective();');
