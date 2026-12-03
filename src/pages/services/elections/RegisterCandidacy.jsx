import RunningMateSelector from '@/components/RunningMateSelector';
import { electionNumberDigits } from '@/lib/electoralNumbers';
import { formatLocaleBR } from '@/lib/dateTime';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/lib/supabaseClient';
import { useDomainRealtime } from '@/hooks/use-domain-realtime';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Vote, AlertTriangle, Upload, X, Clock } from 'lucide-react';
import {
  buildStoragePath,
  ACCEPTED_IMAGE_EXTENSIONS,
  ACCEPTED_IMAGE_MIME_TYPES,
  IMAGE_ACCEPT_ATTRIBUTE,
  MAX_STANDARD_IMAGE_UPLOAD_BYTES,
  validateSelectedFile,
} from '@/lib/security';
import {
  fetchPotentialRunningMates,
  fetchPresidentialElectionHistory,
  getConsecutivePresidentialWins,
} from '@/lib/executiveGovernance';
import { fetchWithSessionAuth } from '@/lib/apiAuth';
import UserSelectOption from '@/components/UserSelectOption';

const candidacySchema = z.object({
  electoral_number: z.string().regex(/^[0-9]{2,4}$/, 'Defina um número eleitoral válido.'),
  election_id: z.string().uuid('Selecione uma eleição válida.'),
  party_id: z.string().uuid('Selecione um partido válido.').optional().nullable(),
  vice_candidate_id: z.string().uuid('Selecione um vice válido.').optional().nullable(),
  political_name: z.string().min(3, 'O nome político deve ter pelo menos 3 caracteres.'),
  bio: z.string().min(1, 'A biografia é obrigatória.'),
  proposals: z.string().min(1, 'As propostas são obrigatórias.'),
});

const isPresidentialTicketElection = (election) => {
  const electionTypeName = `${election?.election_types?.name || ''}`.trim().toLowerCase();
  const electionName = `${election?.name || ''}`.trim().toLowerCase();

  return Boolean(election?.election_types?.requires_vice_candidate) ||
    electionTypeName === 'presidente' ||
    electionName.includes('presidencial');
};

const ACTIVE_CANDIDACY_STATUSES = new Set(['Pendente', 'Approved']);
const ACTIVE_ELECTION_STATUSES_FOR_CANDIDACY = new Set(['scheduled', 'candidacy', 'voting']);

const isElectionStillBlockingCandidacy = (election) => {
  const status = `${election?.status || ''}`.trim().toLowerCase();

  if (ACTIVE_ELECTION_STATUSES_FOR_CANDIDACY.has(status)) {
    return true;
  }

  if (election?.voting_end_date) {
    const votingEnd = new Date(election.voting_end_date).getTime();
    return Number.isFinite(votingEnd) && votingEnd > Date.now();
  }

  return false;
};

const isActiveCandidacyRecord = (candidate) =>
  ACTIVE_CANDIDACY_STATUSES.has(candidate?.status) &&
  isElectionStillBlockingCandidacy(candidate?.elections);

const RegisterCandidacy = ({ onFinished, initialElectionId = '' }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [elections, setElections] = useState([]);
  const [parties, setParties] = useState([]);
  const [userAffiliation, setUserAffiliation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageError, setImageError] = useState('');
  const [existingCandidacy, setExistingCandidacy] = useState(null);
  const [pendingViceInvitation, setPendingViceInvitation] = useState(null);
  const [viceCandidates, setViceCandidates] = useState([]);
  const [loadingViceCandidates, setLoadingViceCandidates] = useState(false);
  const [presidentialElections, setPresidentialElections] = useState([]);

  const form = useForm({
    resolver: zodResolver(candidacySchema),
    defaultValues: {
      electoral_number: '',
      election_id: initialElectionId,
      party_id: null,
      vice_candidate_id: null,
      political_name: user?.full_name || '',
      bio: '',
      proposals: '',
    },
  });

  useEffect(() => { form.setValue('political_name', user?.full_name || ''); }, [user?.full_name, form]);
  const selectedPartyId = form.watch('party_id');
  const selectedElectionId = form.watch('election_id');
  const selectedViceCandidateId = form.watch('vice_candidate_id');
  const selectedElection = elections.find((election) => election.id === selectedElectionId) || null;
  const requiresViceCandidate = isPresidentialTicketElection(selectedElection);
  const currentElectionOffice = ['Presidente', 'Deputado', 'Senador'].find(
    (role) => [user?.role, ...(user?.effective_roles || [])].includes(role)
  ) || null;
  const selectedElectionOffice = selectedElection?.election_types?.name;
  const seekingReelection = Boolean(currentElectionOffice && selectedElectionOffice === currentElectionOffice);
  const numberDigits = electionNumberDigits(selectedElection);
  const affiliatedParty = parties.find(party => party.id === userAffiliation) || null;
  const inactiveAffiliation = Boolean(userAffiliation && (!affiliatedParty || !affiliatedParty.is_active));
  const inactivePartyNotice = 'Seu partido está inativo. Ele precisa ter no mínimo 5 membros e estar ativo para concorrer às eleições. Para enviar uma candidatura independente, você precisa primeiro sair do partido.';
  const numberPrefix = parties.find(party => party.id === selectedPartyId)?.electoral_number || '';
  useEffect(() => {
    const previous=form.getValues('electoral_number') || '';
    form.setValue('electoral_number', numberPrefix.length===2
      ? numberPrefix + previous.slice(2,numberDigits)
      : '', { shouldValidate: false });
  }, [selectedElectionId, numberPrefix, numberDigits, form]);
  useDomainRealtime('candidate-party-number', selectedPartyId, [
    {table:'political_parties',filter:`id=eq.${selectedPartyId}`}
  ], async () => {
    if (!selectedPartyId) return;
    const {data,error}=await supabase.from('political_parties').select('id,name,electoral_number,is_active,status').eq('id',selectedPartyId).maybeSingle();
    if (!error && data) setParties(current=>current.map(p=>p.id===data.id?{...p,...data}:p));
  },Boolean(selectedPartyId));
  const consecutivePresidentialWins = getConsecutivePresidentialWins(presidentialElections, user?.id);
  const presidentialRunBlocked = requiresViceCandidate && consecutivePresidentialWins >= 2;
  const presidentialViceMissing = requiresViceCandidate && !selectedViceCandidateId;

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);

      try {
        const [
          existingResponse,
          pendingViceResponse,
          electionsResponse,
          partiesResponse,
          partyMemberResponse,
          presidentialHistoryResponse,
        ] = await Promise.all([
          supabase
            .from('candidates')
            .select('*, elections(id, name, status, voting_end_date), vice:profiles!candidates_vice_candidate_id_fkey(full_name)')
            .eq('user_id', user.id)
            .in('status', ['Pendente', 'Approved']),
          user?.id
            ? supabase
                .from('notifications')
                .select('id, content, created_at, metadata')
                .eq('user_id', user.id)
                .eq('type', 'vice_candidacy_request_sent')
                .order('created_at', { ascending: false })
                .limit(10)
            : Promise.resolve({ data: [], error: null }),
          supabase
            .from('elections')
            .select('id, name, election_type_id, election_types(name, requires_vice_candidate, voting_system)')
            .eq('status', 'Candidacy')
            .is('archived_at', null)
            .order('voting_start_date', { ascending: true }),
          supabase.from('political_parties').select('id, name, electoral_number, is_active, status'),
          user?.id
            ? supabase.from('party_members').select('party_id').eq('user_id', user.id).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          fetchPresidentialElectionHistory(supabase),
        ]);

        if (existingResponse.error) {
          throw existingResponse.error;
        }
        if (electionsResponse.error) {
          throw electionsResponse.error;
        }
        if (partiesResponse.error) {
          throw partiesResponse.error;
        }
        if (pendingViceResponse.error) {
          throw pendingViceResponse.error;
        }
        if (partyMemberResponse.error && partyMemberResponse.error.code !== 'PGRST116') {
          throw partyMemberResponse.error;
        }

        const existingData = (existingResponse.data || []).filter(isActiveCandidacyRecord);
        const currentCandidacyElectionIds = new Set((electionsResponse.data || []).map((election) => election.id));
        const pendingInvitation =
          (pendingViceResponse.data || []).find(
            (notification) =>
              `${notification?.metadata?.status || ''}`.toLowerCase() === 'pending' &&
              currentCandidacyElectionIds.has(notification?.metadata?.election_id)
          ) || null;

        setExistingCandidacy(existingData[0] || null);
        setPendingViceInvitation(existingData.length ? null : pendingInvitation);
        setElections(electionsResponse.data || []);
        setParties(partiesResponse.data || []);
        setPresidentialElections(presidentialHistoryResponse.elections || []);

        const currentPartyId = partyMemberResponse.data?.party_id || null;
        setUserAffiliation(currentPartyId);
        form.setValue('party_id', currentPartyId, { shouldValidate: false });
      } catch (error) {
        if (error.code !== 'PGRST116') {
          toast({ title: 'Erro ao carregar dados', description: error.message, variant: 'destructive' });
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [form, toast, user]);



  const handleCancelCandidacy = async () => {
    if (!existingCandidacy) {
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetchWithSessionAuth('/api/elections/cancel-candidacy', {
        method: 'POST',
        body: JSON.stringify({
          candidateId: existingCandidacy.id,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível cancelar a candidatura.');
      }

      toast({
        title: 'Candidatura cancelada!',
        description: payload.message || 'Agora você pode registrar uma nova candidatura.',
      });

      setExistingCandidacy(null);
      setLoading(true);
      const { data, error: electionsError } = await supabase
        .from('elections')
        .select('id, name, election_type_id, election_types(name, requires_vice_candidate, voting_system)')
        .eq('status', 'Candidacy')
            .is('archived_at', null)
        .order('voting_start_date', { ascending: true });

      if (electionsError) {
        throw electionsError;
      }

      setElections(data || []);
    } catch (error) {
      toast({ title: 'Erro ao cancelar', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
      setLoading(false);
    }
  };

  const handleCancelPendingViceInvitation = async () => {
    if (!pendingViceInvitation?.id) {
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetchWithSessionAuth('/api/elections/cancel-candidacy', {
        method: 'POST',
        body: JSON.stringify({
          trackerNotificationId: pendingViceInvitation.id,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível retirar o convite de vice.');
      }

      toast({
        title: 'Candidatura retirada!',
        description: payload.message || 'Você pode montar uma nova chapa quando quiser.',
      });
      setPendingViceInvitation(null);
    } catch (error) {
      toast({ title: 'Erro ao retirar', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileSelect = (event) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }

    const validation = validateSelectedFile(selectedFile, {
      allowedMimeTypes: ACCEPTED_IMAGE_MIME_TYPES,
      allowedExtensions: ACCEPTED_IMAGE_EXTENSIONS,
      maxBytes: MAX_STANDARD_IMAGE_UPLOAD_BYTES,
      label: 'imagem',
    });

    if (!validation.ok) {
      setImageError(validation.error);
      setImageFile(null);
      setImagePreview(null);
      return;
    }

    setImageError('');
    setImageFile(selectedFile);

    const reader = new FileReader();
    reader.onload = (loadEvent) => setImagePreview(loadEvent.target?.result);
    reader.readAsDataURL(selectedFile);
  };

  const handleClearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setImageError('');
  };

  const onSubmit = async (values) => {
    // Prevent rejected uploads, backed by an independent database guard.
    if (inactiveAffiliation) {
      toast({ title: 'Partido inativo', description: affiliatedParty ? inactivePartyNotice : 'Não foi possível confirmar seu partido. Confira sua filiação antes de enviar a candidatura.', variant: 'destructive' });
      return;
    }
    if (!new RegExp(`^[0-9]{${numberDigits}}$`).test(values.electoral_number) || (numberPrefix && !values.electoral_number.startsWith(numberPrefix))) {
      form.setError('electoral_number', {type:'manual', message:numberPrefix ? `Use ${numberDigits} dígitos começando por ${numberPrefix}.` : `Informe um número com ${numberDigits} dígitos.`});
      return;
    }
    if (!imageFile) {
      setImageError('A foto de campanha é obrigatória. Faça upload de uma imagem.');
      return;
    }

    if (requiresViceCandidate && !values.vice_candidate_id) {
      form.setError('vice_candidate_id', {
        type: 'manual',
        message: 'A candidatura presidencial exige a indicação simultânea de um vice-presidente.',
      });
      return;
    }

    if (presidentialRunBlocked) {
      toast({
        title: 'Limite constitucional atingido',
        description:
          'Você já venceu as duas últimas eleições presidenciais consecutivas e precisa aguardar uma alternância antes de disputar novamente.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('public-assets')
        .upload(buildStoragePath({ prefix: 'campaign-photos', entityId: user.id, fileName: imageFile.name }), imageFile);

      if (uploadError) {
        throw uploadError;
      }

      const finalImageUrl = supabase.storage.from('public-assets').getPublicUrl(uploadData.path).data.publicUrl;

      if (requiresViceCandidate) {
        const response = await fetchWithSessionAuth('/api/elections/submit-candidacy', {
          method: 'POST',
          body: JSON.stringify({
            electionId: values.election_id,
            viceCandidateId: values.vice_candidate_id,
            politicalName: values.political_name,
            bio: values.bio,
            proposals: values.proposals,
            campaignPhotoUrl: finalImageUrl,
            electoralNumber: values.electoral_number,
          }),
        });
        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(payload?.error || 'Não foi possível registrar a candidatura presidencial.');
        }

        toast({ title: 'Convite enviado!', description: payload.message });
        onFinished?.();
        return;
      }

      const { data, error } = await supabase.rpc('submit_candidacy', {
        p_election_id: values.election_id,
        p_party_id: values.party_id === 'none' ? null : values.party_id,
        p_vice_candidate_id: null,
        p_political_name: values.political_name,
        p_bio: values.bio,
        p_proposals: values.proposals,
        p_campaign_photo_url: finalImageUrl,
        p_electoral_number: values.electoral_number,
      });

      if (error) {
        throw error;
      }

      if (!data?.success) {
        throw new Error(data?.message || 'Não foi possível registrar a candidatura.');
      }

      toast({ title: 'Sucesso!', description: data.message });
      onFinished?.();
    } catch (error) {
      toast({ title: 'Erro ao registrar candidatura', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full py-16">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  if (existingCandidacy) {
    return (
      <Card className="glass-effect border-none shadow-none">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 p-4 rounded-full bg-yellow-500/20">
            <AlertTriangle className="w-12 h-12 text-yellow-400" />
          </div>
          <CardTitle className="text-xl">Candidatura Ativa</CardTitle>
          <CardDescription className="text-base">
            Você já possui uma candidatura registrada. Para disputar outro cargo, primeiro cancele a candidatura atual.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-xl border border-white/10 bg-white/5">
            <div className="flex items-center gap-3">
              <Vote className="w-5 h-5 text-teal-400 shrink-0" />
              <div>
                <p className="font-semibold text-foreground">{existingCandidacy.political_name}</p>
                <p className="text-sm text-muted-foreground">Eleição: {existingCandidacy.elections?.name}</p>
                {existingCandidacy.vice?.full_name ? (
                  <p className="text-sm text-muted-foreground">Vice na chapa: {existingCandidacy.vice.full_name}</p>
                ) : null}
                <p className="text-xs text-muted-foreground mt-1">
                  Status:{' '}
                  <span className={existingCandidacy.status === 'Approved' ? 'text-green-400' : 'text-yellow-400'}>
                    {existingCandidacy.status === 'Approved' ? 'Aprovada' : 'Pendente'}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex justify-center gap-3">
          <Button variant="outline" onClick={() => onFinished?.()}>
            Voltar
          </Button>
          <Button variant="destructive" onClick={handleCancelCandidacy} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Cancelar Candidatura Atual
          </Button>
        </CardFooter>
      </Card>
    );
  }

  if (pendingViceInvitation) {
    const pendingMetadata = pendingViceInvitation.metadata || {};

    return (
      <Card className="glass-effect border-none shadow-none">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 p-4 rounded-full bg-blue-500/20">
            <Clock className="w-12 h-12 text-blue-300" />
          </div>
          <CardTitle className="text-xl">Chapa Aguardando Aceite do Vice</CardTitle>
          <CardDescription className="text-base">
            O vice indicado ainda precisa aceitar a composição da chapa antes que a candidatura siga para análise.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-xl border border-white/10 bg-white/5 space-y-2">
            <p className="font-semibold text-foreground">{pendingMetadata.political_name || 'Candidatura presidencial'}</p>
            <p className="text-sm text-muted-foreground">
              Eleição: {pendingMetadata.election_name || 'Eleição presidencial'}
            </p>
            <p className="text-sm text-muted-foreground">
              Vice indicado: {pendingMetadata.vice_candidate_name || 'Aguardando resposta'}
            </p>
            <p className="text-xs text-muted-foreground">
              Enviado em: {formatLocaleBR(new Date(pendingViceInvitation.created_at), 'toLocaleString', 'pt-BR')}
            </p>
          </div>
        </CardContent>
        <CardFooter className="flex flex-wrap justify-center gap-3">
          <Button variant="outline" onClick={() => onFinished?.()}>
            Fechar
          </Button>
          <Button variant="destructive" onClick={handleCancelPendingViceInvitation} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Retirar Candidatura
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="glass-effect border-none shadow-none">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardHeader>
            <CardTitle>Formulário de Candidatura</CardTitle>
            <CardDescription>Preencha todos os campos obrigatórios para registrar sua candidatura.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {selectedElection && <FormField control={form.control} name="electoral_number" render={({ field }) => <FormItem>
              <FormLabel>Número eleitoral · {numberDigits} dígitos</FormLabel>
              <FormControl>
                {numberPrefix.length===2 ? <div className="flex items-center gap-2">
                  <span className="rounded-md border bg-secondary px-4 py-2 font-mono text-lg" aria-label="Número do partido">{numberPrefix}</span>
                  {numberDigits>2 ? <Input aria-label="Dígitos complementares do candidato" inputMode="numeric"
                    maxLength={numberDigits-2} value={(field.value||'').slice(2)}
                    placeholder={numberDigits===3?'1 dígito':'2 dígitos'}
                    onChange={event=>field.onChange(numberPrefix+event.target.value.replace(/\D/g,'').slice(0,numberDigits-2))}/>
                  : <span className="text-sm text-muted-foreground">Número presidencial definido pelo partido</span>}
                </div> : <Input {...field} inputMode="numeric" maxLength={numberDigits}
                    onChange={event=>field.onChange(event.target.value.replace(/\D/g,'').slice(0,numberDigits))}/>}
              </FormControl>
              <p className="text-xs text-muted-foreground">{numberPrefix ? 'O prefixo pertence ao partido; você informa apenas o complemento quando necessário.' : 'Candidatura independente: escolha um número disponível.'} O número será reservado nesta eleição.</p>
              <FormMessage/>
            </FormItem>} />}

            <FormField
              control={form.control}
              name="election_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Eleição</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione a eleição" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {elections.map((election) => (
                        <SelectItem key={election.id} value={election.id}>
                          {election.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {requiresViceCandidate ? (
              <div className={`rounded-xl border p-4 ${presidentialRunBlocked ? 'border-red-500/30 bg-red-500/10' : 'border-blue-500/20 bg-blue-500/10'}`}>
                <p className="font-semibold text-foreground">Regra constitucional da chapa presidencial</p>
                <p className="text-sm text-muted-foreground mt-1">
                  A eleição presidencial ocorre por voto direto em chapa conjunta para Presidente e Vice-Presidente.
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Mandato: 1 mês. Limite: apenas 1 reeleição consecutiva.
                  {seekingReelection && !presidentialRunBlocked && (
                    <span className="mt-2 block font-semibold text-emerald-300">
                      Você é o presidente em exercício e pode tentar a reeleição. Seu mandato atual continua vigente durante a campanha, votação e apuração, até a posse oficial da nova chapa.
                    </span>
                  )}
                </p>
                {presidentialRunBlocked ? (
                  <p className="text-sm text-red-300 mt-3">
                    Você já venceu as duas últimas eleições presidenciais consecutivas e não pode registrar nova candidatura presidencial agora.
                  </p>
                ) : null}
              </div>
            ) : null}

            {seekingReelection && !requiresViceCandidate && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-200">
                Você ocupa este cargo atualmente e pode apresentar sua candidatura à reeleição. Seu mandato não é interrompido por participar da disputa.
              </p>
            )}

            <FormField
              control={form.control}
              name="party_id"
              render={() => (
                <FormItem>
                  <FormLabel>Partido Político</FormLabel>
                  <FormControl>
                    <Input
                      value={userAffiliation ? affiliatedParty?.name || 'Partido filiado indisponível' : 'Candidatura Avulsa'}
                      disabled
                      className="opacity-70 cursor-not-allowed"
                    />
                  </FormControl>
                  <p className="text-xs text-muted-foreground">
                    {userAffiliation
                      ? inactiveAffiliation
                        ? 'O seu partido está inativo e não pode disputar eleições.'
                        : 'Sua candidatura será vinculada automaticamente ao seu partido atual.'
                      : 'Você não possui filiação partidária. Sua candidatura será registrada como avulsa.'}
                  </p>
                  {inactiveAffiliation && (
                    <p role="alert" className="mt-2 text-sm text-amber-300">
                      {affiliatedParty ? inactivePartyNotice : 'Não foi possível confirmar a situação do seu partido. Verifique sua filiação antes de enviar a candidatura.'}
                    </p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {requiresViceCandidate ? (
              <FormField
                control={form.control}
                name="vice_candidate_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vice-Presidente da Chapa</FormLabel>
                    <RunningMateSelector electionId={selectedElectionId} value={field.value} onChange={field.onChange} disabled={presidentialRunBlocked}/>
                    <p className="text-xs text-muted-foreground">
                      A candidatura presidencial só será registrada com a indicação simultânea do vice.
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <div className="rounded-lg border p-3"><p className="text-sm text-muted-foreground">Nome oficial na urna</p><div className="flex items-center gap-3">{user.avatar_url&&<img src={user.avatar_url} alt="" className="h-12 w-12 rounded-full object-cover"/>}<p className="font-semibold">{user.full_name}</p></div><p className="text-sm">{parties.find(party=>party.id===selectedPartyId)?.name || "Independente"} · {form.watch("electoral_number")} · {selectedElection?.election_types?.name}</p><p className="text-xs text-muted-foreground">Seu nome é preenchido automaticamente pelo cadastro de cidadão.</p></div>

            <div className="space-y-2">
              <FormLabel>Foto de Campanha</FormLabel>
              {imagePreview ? (
                <div className="relative inline-block">
                  <img
                    src={imagePreview}
                    alt="Preview da foto de campanha"
                    className="w-32 h-32 object-cover rounded-xl border-2 border-white/10"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full"
                    onClick={handleClearImage}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 bg-white/5 hover:bg-white/10 cursor-pointer transition-colors">
                  <div className="p-3 rounded-full bg-teal-500/20">
                    <Upload className="w-6 h-6 text-teal-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-foreground">Clique para fazer upload</p>
                    <p className="text-xs text-muted-foreground">PNG, JPG, WEBP (máx. 5MB)</p>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    accept={IMAGE_ACCEPT_ATTRIBUTE}
                    onChange={handleFileSelect}
                  />
                </label>
              )}
              {imageError ? <p className="text-sm text-destructive">{imageError}</p> : null}
            </div>

            <FormField
              control={form.control}
              name="bio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Biografia</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Conte sua história e qualificações..." {...field} rows={5} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="proposals"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Propostas</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Detalhe suas principais propostas de governo..." {...field} rows={10} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={isSubmitting || presidentialRunBlocked || presidentialViceMissing}>
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Vote className="mr-2 h-4 w-4" />}
              {seekingReelection ? 'Solicitar reeleição' : 'Enviar candidatura'}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
};

export default RegisterCandidacy;
