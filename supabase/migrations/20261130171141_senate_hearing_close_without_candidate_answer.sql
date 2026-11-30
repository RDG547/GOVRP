CREATE OR REPLACE FUNCTION public.manage_judicial_hearing(p_invitation_id uuid, p_action text, p_text text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE i public.minister_invitations%rowtype;members uuid[];v public.parliament_votings%rowtype;senate uuid;senator boolean;without_answer boolean:=false;BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre para participar da sabatina.' USING errcode='42501';END IF;
 PERFORM public.assert_admin_real_action(auth.uid());
 SELECT * INTO i FROM public.minister_invitations WHERE id=p_invitation_id FOR UPDATE;
 IF i.id IS NULL OR i.office_key NOT LIKE 'supreme_court_%' OR i.status<>'accepted' THEN RAISE EXCEPTION 'A sabatina exige uma indicação aceita.';END IF;
 SELECT id INTO senate FROM public.parliament_houses WHERE id='fedcba09-8765-4321-0987-654321fedcba';
 senator:=public.get_active_parliament_member_id(auth.uid(),senate) IS NOT NULL;
 IF p_action IN('question','answer') THEN
  IF i.institutional_stage<>'hearing' THEN RAISE EXCEPTION 'A sabatina já foi encerrada.';END IF;
  IF NOT((p_action='question' AND (senator OR public.has_full_admin_access())) OR (p_action='answer' AND i.candidate_id=auth.uid())) THEN RAISE EXCEPTION 'Você não possui competência para esta manifestação.' USING errcode='42501';END IF;
  IF length(btrim(p_text))<10 OR length(p_text)>10000 THEN RAISE EXCEPTION 'Escreva entre 10 e 10.000 caracteres.';END IF;
  UPDATE public.minister_invitations SET hearing_notes=hearing_notes||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'kind',p_action,'actor_id',auth.uid(),'text',btrim(p_text),'at',clock_timestamp())) WHERE id=i.id;
 ELSIF p_action='open_vote' THEN
  IF NOT(private.is_house_president(auth.uid(),senate) OR public.has_full_admin_access()) THEN RAISE EXCEPTION 'A Presidência do Senado encerra a sabatina e abre a votação.' USING errcode='42501';END IF;
  IF i.senate_voting_id IS NOT NULL THEN RETURN jsonb_build_object('success',true,'voting_id',i.senate_voting_id);END IF;
  IF i.institutional_stage IS DISTINCT FROM 'hearing' THEN RAISE EXCEPTION 'Esta indicação não está em sabatina ativa. Confira seu histórico institucional.';END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(i.hearing_notes)n WHERE n->>'kind'='question') THEN RAISE EXCEPTION 'Registre ao menos uma pergunta antes de encerrar a sabatina.';END IF;
  without_answer:=NOT EXISTS(SELECT 1 FROM jsonb_array_elements(i.hearing_notes)n WHERE n->>'kind'='answer' AND n->>'actor_id'=i.candidate_id::text);
  IF without_answer AND p_text IS DISTINCT FROM 'confirm_without_answer' THEN RAISE EXCEPTION 'Confirme o encerramento da sabatina sem manifestação do indicado.';END IF;
  SELECT array_agg(m.id ORDER BY m.id) INTO members FROM public.parliament_members m WHERE m.house_id=senate AND m.id=public.get_active_parliament_member_id(m.user_id,senate);
  IF coalesce(cardinality(members),0)=0 THEN RAISE EXCEPTION 'O Senado não possui membros em exercício para deliberar.';END IF;
  INSERT INTO public.parliament_votings(house_id,title,description,type,related_id,status,end_date,eligible_member_ids,rule_snapshot)
  VALUES(senate,'Indicação ao STF: '||(SELECT full_name FROM public.profiles WHERE id=i.candidate_id),'Aprovação exige maioria absoluta dos senadores em exercício registrados na abertura.','institutional_appointment',i.id,'active',clock_timestamp()+interval '24 hours',members,jsonb_build_object('approval_basis','seats','numerator',1,'denominator',2,'house_members',cardinality(members),'absolute_majority',true)) RETURNING * INTO v;
  UPDATE public.minister_invitations SET institutional_stage='voting',hearing_closed_at=clock_timestamp(),senate_voting_id=v.id,hearing_notes=CASE WHEN without_answer THEN hearing_notes||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'kind','closure_without_answer','actor_id',auth.uid(),'text','Sabatina encerrada pela Presidência do Senado sem manifestação registrada pelo indicado.','at',clock_timestamp())) ELSE hearing_notes END WHERE id=i.id;
 ELSE RAISE EXCEPTION 'Ação de sabatina inválida.';END IF;
 PERFORM public.justice_write_audit('judicial_hearing.'||p_action,'minister_invitation',i.id,NULL,jsonb_build_object('voting_id',v.id,'closed_without_answer',without_answer),CASE WHEN without_answer THEN 'Sabatina do STF encerrada sem manifestação do indicado.' ELSE 'Sabatina do STF.' END);
 RETURN jsonb_build_object('success',true,'voting_id',v.id);
END $function$
;
CREATE OR REPLACE FUNCTION public.get_judicial_governance()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre para consultar o STF.' USING errcode='42501';END IF;
 RETURN jsonb_build_object('server_now',clock_timestamp(),'electoral_access',public.is_electoral_judge(auth.uid()),
 'seats',(SELECT coalesce(jsonb_agg(to_jsonb(o)||jsonb_build_object('term',to_jsonb(t),'holder',CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object('id',p.id,'full_name',p.full_name,'avatar_url',p.avatar_url,'username',p.username) END) ORDER BY o.sort_order),'[]') FROM public.executive_office_definitions o LEFT JOIN public.institutional_terms t ON t.office_key=o.office_key AND t.status='active' LEFT JOIN public.profiles p ON p.id=t.profile_id WHERE o.office_key LIKE 'supreme_court_%' OR o.office_key='public_prosecutor'),
 'nominations',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'office_key',i.office_key,'candidate_id',i.candidate_id,'candidate_name',p.full_name,'candidate_avatar',p.avatar_url,'invited_by',i.invited_by,'status',i.status,'stage',i.institutional_stage,'hearing_notes',i.hearing_notes,'voting_id',i.senate_voting_id,'created_at',i.created_at,'ready_for_vote',EXISTS(SELECT 1 FROM jsonb_array_elements(i.hearing_notes)n WHERE n->>'kind'='question'), 'has_candidate_answer',EXISTS(SELECT 1 FROM jsonb_array_elements(i.hearing_notes)n WHERE n->>'kind'='answer' AND n->>'actor_id'=i.candidate_id::text)) ORDER BY i.created_at DESC),'[]') FROM public.minister_invitations i JOIN public.profiles p ON p.id=i.candidate_id WHERE (i.office_key LIKE 'supreme_court_%' OR i.office_key='public_prosecutor') AND (i.status='accepted' OR i.candidate_id=auth.uid() OR public.get_authority_role(auth.uid()) IN('Admin','Presidente') OR public.get_active_parliament_member_id(auth.uid(),'fedcba09-8765-4321-0987-654321fedcba') IS NOT NULL) AND i.created_at>clock_timestamp()-interval '1 year'),
 'electoral_assignments',(SELECT coalesce(jsonb_agg(to_jsonb(a)||jsonb_build_object('name',p.full_name) ORDER BY a.starts_at DESC),'[]') FROM public.judicial_electoral_assignments a JOIN public.profiles p ON p.id=a.profile_id WHERE a.ends_at>clock_timestamp()-interval '1 year'),
 'impeachments',(SELECT coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('events',(SELECT coalesce(jsonb_agg(to_jsonb(ev) ORDER BY ev.created_at),'[]') FROM public.public_integrity_case_events ev WHERE ev.case_id=c.id)) ORDER BY c.created_at DESC),'[]') FROM public.public_integrity_cases c WHERE c.institutional_term_id IS NOT NULL),
 'votes',(SELECT coalesce(jsonb_agg(to_jsonb(v)||jsonb_build_object('votes',(SELECT coalesce(jsonb_agg(jsonb_build_object('member_id',vv.member_id,'user_id',m.user_id,'name',p.full_name,'vote',vv.vote)),'[]') FROM public.parliament_voting_votes vv JOIN public.parliament_members m ON m.id=vv.member_id JOIN public.profiles p ON p.id=m.user_id WHERE vv.voting_id=v.id)) ORDER BY v.created_at DESC),'[]') FROM public.parliament_votings v WHERE v.type IN('institutional_appointment','judicial_impeachment')),
 'senate_member_id',public.get_active_parliament_member_id(auth.uid(),'fedcba09-8765-4321-0987-654321fedcba'),
 'senate_president',private.is_house_president(auth.uid(),'fedcba09-8765-4321-0987-654321fedcba'));
END $function$
;
