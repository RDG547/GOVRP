CREATE OR REPLACE FUNCTION private.bot_monthly_retrospective(p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE elections_count integer; votes bigint; bills_count integer; citizens integer; parties integer; business_count integer;
 annual text; headlines text; leaders text; election_names text; first_month boolean;
BEGIN
 first_month:=p_start='2026-10-30 00:00:00-03'::timestamptz;
 SELECT count(DISTINCT s.election_id),coalesce(sum(s.total_valid_votes),0) INTO elections_count,votes
 FROM public.election_settlements s WHERE s.status='settled' AND s.processed_at>=p_start AND s.processed_at<p_end;
 SELECT string_agg('• '||name,E'\n' ORDER BY first_at) INTO election_names FROM (
  SELECT split_part(e.name,' — Reconvocação ',1) AS name,min(s.processed_at) first_at FROM public.election_settlements s JOIN public.elections e ON e.id=s.election_id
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
  (CASE h.value->>'reason' WHEN 'Renúncia à Presidência' THEN 'assumiu após renúncia presidencial' WHEN 'Vacância presidencial' THEN 'assumiu após vacância' WHEN 'Posse de novo Governo' THEN 'tomou posse' ELSE left(coalesce(h.value->>'reason','Mudança de governo'),80) END) AS reason,(h.value->>'at')::timestamptz at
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
 ||E'\n\n🗓️ *Período no RP: '||(CASE WHEN first_month THEN '2026 (ano de lançamento)' ELSE to_char(public.real_date_to_rp_date(p_start) AT TIME ZONE 'UTC','DD/MM/YYYY') END)||' a '||to_char(public.real_date_to_rp_date(p_end) AT TIME ZONE 'UTC','DD/MM/YYYY')||'*'
 ||E'\n\n🗳️ *Nas urnas*\n'||elections_count||' eleições apuradas, com '||votes||' votos válidos somados entre as disputas.'
 ||coalesce(E'\n'||election_names,'')||CASE WHEN elections_count>0 THEN E'\nA urna trabalhou, viu? 😂' ELSE '' END
 ||CASE WHEN leaders IS NOT NULL THEN E'\n\n🏛️ *No Planalto*\n'||leaders||E'\nA cadeira presidencial certamente não é decoração.' ELSE '' END
 ||E'\n\n📜 *No Parlamento*\n'||bills_count||' projetos apresentados no período. '||CASE WHEN bills_count>0 THEN 'O Diário Oficial que lute! 😂' ELSE 'Até o Diário Oficial tirou um respiro.' END
 ||CASE WHEN headlines IS NOT NULL THEN E'\n\n⚖️ *Destaques institucionais*\n'||headlines ELSE '' END
 ||E'\n\n💰 *Economia*\n'||coalesce(annual,'Nenhum ano-calendário encerrado neste período.')||E'\n'||business_count||' novas empresas de jogadores registradas no período.'
 ||E'\n\n👥 *Nossa comunidade hoje*\n'||citizens||' cidadãos cadastrados com cidadania concluída e '||parties||' partidos ativos.'
 ||E'\n\nObrigado a todos que fazem parte desta história. Que venham os próximos capítulos — e que o próximo governo consiga terminar o café antes da próxima crise! ☕🇧🇷';
END;
$function$
;