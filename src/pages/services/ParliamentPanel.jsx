import BillDetailsDialog from '@/components/parliament/BillDetailsDialog';
import { PARLIAMENT_HOUSE_IDS } from '@/lib/parliamentGovernance';
import JudicialGovernance from '@/components/justice/JudicialGovernance';
import {CurrencyInput} from '@/components/ui/currency-input';
import BillHistory from '@/components/parliament/BillHistory';
import { hydrateBillHistory } from '@/lib/billHistory';
import ParliamentRoleBadges from '@/components/parliament/ParliamentRoleBadges';
import { toBrasiliaInput, fromBrasiliaInput } from '@/lib/dateTime';
import { internalElectionPhase } from '@/lib/parliamentGovernance';
import BillAuthorParty from '@/components/parliament/BillAuthorParty';
import InstitutionalProceedings, { ParliamentResignation } from '@/components/parliament/InstitutionalProceedings';
import { formatDateTimeBR, formatLocaleBR } from '@/lib/dateTime';
import { userErrorMessage } from '@/lib/userErrors';
import { fetchPublicProfiles } from '@/lib/publicProfiles';
import DecreeOversight from '@/components/parliament/DecreeOversight';
import ParliamentVoteScheduler from '@/components/parliament/ParliamentVoteScheduler';
import LegalMeasureStudio from '@/components/parliament/LegalMeasureStudio';
import PartyIdentity from '@/components/parliament/PartyIdentity';
import { PartyGuidanceNotice } from '@/components/parties/PartyVoteGuidance';
import { PARLIAMENT_REALTIME_TABLES, parliamentSectionsForEvents } from '@/lib/parliamentRealtime';
import { useQueuedRefresh } from '@/hooks/use-queued-refresh';
import { useDomainRealtime } from '@/hooks/use-domain-realtime';
import { usePublicProfileChanges } from '@/hooks/use-public-profile-changes';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import {
  BadgeCheck,
  Info,
  Eye,
  Check,
  ClipboardCheck,
  ClipboardList,
  Crown,
  FileText,
  Flag,
  Gavel,
  Landmark,
  Loader2,
  PlusCircle,
  Scale,
  ScrollText,
  ShieldCheck,
  UserPlus,
  UserX,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PieChart, Pie, Cell, Legend, ResponsiveContainer, Tooltip } from 'recharts';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { fetchElectionOfficeSyncState } from '@/lib/electionOfficeSync';
import { useToast } from '@/components/ui/use-toast';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import UserSelectOption from '@/components/UserSelectOption';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import PageHeader from '@/components/layout/PageHeader';
import GovernanceMigrationAlert from '@/components/parliament/GovernanceMigrationAlert';
import {
  ensureParliamentOperatorMember,
  finalizeParliamentVotingIfReady,
  PARLIAMENT_MANDATE_DURATION_LABEL,
  PARLIAMENT_RULE_SECTIONS,
  startBillVotingSessionWithNews,
} from '@/lib/parliament';
import { publishBillProposedNews } from '@/lib/newsPublisher';
import {
  filterCompatibleParliamentMembers,
  resolvePrimaryRole,
  resolveParliamentHouseIdFromRole,
} from '@/lib/roleResolution';
import {
  canManageParliamentGovernance,
  COMMISSION_STATUS_META,
  COMMISSION_TYPE_OPTIONS,
  DEFAULT_PARLIAMENT_HOUSE_ID,
  fetchCommissionGovernanceData,
  fetchLeadershipGovernanceData,
  getCommissionHouseSummary,
  getCommissionStatusMeta,
  getCommissionTypeLabel,
  getLeadershipElectionStatusMeta,
  getLeadershipPositionLabel,
  isGovernanceSchemaMissing,
  isInquiryCommission,
  refreshParliamentGovernanceState,
} from '@/lib/parliamentGovernance';

const PARLIAMENT_RULE_ICON_MAP = {
  commissions: Vote,
  terms: Gavel,
  senate: ShieldCheck,
};

const COLORS = {
  Aprovar: '#22c55e',
  Rejeitar: '#ef4444',
  Abster: '#6b7280',
};

const LEGAL_EFFECT_OPTIONS = [
  ['none', 'Sem efeito sistêmico direto'],
  ['corporate_tax_rate', 'Alíquota sobre empresas'],
  ['consumption_tax_rate', 'Alíquota sobre consumo'],
  ['business_license_fee', 'Taxa de abertura de empresa'],
  ['public_safety_policy_index', 'Índice de política de segurança'],
  ['social_welfare_policy_index', 'Índice de bem-estar social'],
];

const resolveHouseDetails = (houseId, availableHouses = []) => {
  const matchedHouse = availableHouses.find((item) => item.id === houseId);
  const houseName = matchedHouse?.name || 'Casa Legislativa';
  const isSenate = houseName.toLowerCase().includes('senado');

  return {
    id: houseId,
    name: houseName,
    memberRole: isSenate ? 'Senador' : 'Deputado',
    presidentRole: isSenate ? 'Presidente do Senado' : 'Presidente da Câmara dos Deputados',
  };
};

const StatusBadge = ({ status }) => {
  const statusConfig = {
    Pendente: {
      label: 'Em análise',
      className: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    },
    rejeitada: {
      label: 'Rejeitada',
      className: 'bg-red-500/20 text-red-400 border-red-500/30',
    },
    aceita: {
      label: 'Aceita',
      className: 'bg-green-500/20 text-green-400 border-green-500/30',
    },
    em_votacao: {
      label: 'Em votação',
      className: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    },
  };

  const meta = statusConfig[status] || {
    label: status,
    className: 'bg-muted text-muted-foreground border-border',
  };

  return (
    <Badge variant="outline" className={meta.className}>
      {meta.label}
    </Badge>
  );
};

const GovernanceMetricCard = ({ title, value, description, icon: Icon }) => (
  <Card className="glass-effect border-white/10">
    <CardContent className="p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="mt-2 text-3xl font-semibold text-foreground">{value}</p>
          {description ? <p className="mt-2 text-xs text-muted-foreground">{description}</p> : null}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <Icon className="h-5 w-5 text-primary" />
        </div>
      </div>
    </CardContent>
  </Card>
);

const GovernanceRulesGrid = () => (
  <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
    {PARLIAMENT_RULE_SECTIONS.map((section) => {
      const Icon = PARLIAMENT_RULE_ICON_MAP[section.id] || Scale;

      return (
        <Card key={section.id} className="glass-effect border-white/10 h-full">
          <CardHeader>
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
              <Icon className="h-3.5 w-3.5" />
              Diretriz
            </div>
            <CardTitle>{section.title}</CardTitle>
            <CardDescription>{section.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {section.items.map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/5 p-4">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <p className="text-sm text-muted-foreground leading-relaxed">{item}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      );
    })}
  </div>
);

const VotingChart = ({ votes = [] }) => {
  const chartData = [
    { name: 'Aprovar', value: votes.filter((vote) => vote.vote === 'Aprovar').length },
    { name: 'Rejeitar', value: votes.filter((vote) => vote.vote === 'Rejeitar').length },
    { name: 'Abster', value: votes.filter((vote) => vote.vote === 'Abster').length },
  ].filter((entry) => entry.value > 0);

  if (!chartData.length) {
    return null;
  }

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={60} label>
            {chartData.map((entry, index) => (
              <Cell key={`${entry.name}-${index}`} fill={COLORS[entry.name]} />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

const ParliamentPanel = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [accessData, setAccessData] = useState({ hasAccess: false, reason: 'Verificando permissões...' });
  const [parliamentMember, setParliamentMember] = useState(null);
  const [house, setHouse] = useState(null);
  const [availableHouses, setAvailableHouses] = useState([]);
  const [adminTargetHouseId, setAdminTargetHouseId] = useState(DEFAULT_PARLIAMENT_HOUSE_ID);
  const [bills, setBills] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [plebisciteRequests, setPlebisciteRequests] = useState([]);
  const [members, setMembers] = useState([]);
  const [votings, setVotings] = useState([]);
  const [scheduledVotings,setScheduledVotings]=useState([]);
  const [vetoTarget,setVetoTarget]=useState(null);
  const [vetoReason,setVetoReason]=useState('');
  const [vetoSaving,setVetoSaving]=useState(false);
  const [commissions, setCommissions] = useState([]);
  const [leadershipTerms, setLeadershipTerms] = useState([]);
  const [leadershipElections, setLeadershipElections] = useState([]);
  const [governanceSchemaReady, setGovernanceSchemaReady] = useState(true);
  const [detailBillId, setDetailBillId] = useState(null);
  const [activeMainTab, setActiveMainTab] = useState(params.get('section')==='appointments'?'appointments':'projects');
  useEffect(()=>{if(params.get('section')==='appointments')setActiveMainTab('appointments');},[params]);
  const changeMainTab = (tab) => {
    setActiveMainTab(tab);
    if (tab !== 'appointments' && params.get('section') === 'appointments') {
      const next = new URLSearchParams(params);
      next.delete('section');
      next.delete('nomination');
      setParams(next, { replace: true });
    }
  };
  const returnToParliamentTab = (tab) => {
    changeMainTab(tab);
    document.getElementById('parliament-panel-tabs')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  };
  const [partyGuidanceByBill, setPartyGuidanceByBill] = useState({});
  useEffect(() => {
    let active = true;
    const partyId = parliamentMember?.party_id;
    setPartyGuidanceByBill({});
    if (!partyId) return undefined;
    supabase.from('party_vote_guidance')
      .select('bill_id,position,rationale,updated_at')
      .eq('party_id',partyId).then(({data,error}) => {
        if (active && !error) {
          setPartyGuidanceByBill(Object.fromEntries((data || []).map(item => [item.bill_id,item])));
        }
      });
    return () => { active = false; };
  },[parliamentMember?.party_id,activeMainTab]);
  const [activeSubTab, setActiveSubTab] = useState('citizen_suggestions');
  const [billStatusFilter, setBillStatusFilter] = useState('all');
  const [commissionTypeFilter, setCommissionTypeFilter] = useState('all');
  const [commissionStatusFilter, setCommissionStatusFilter] = useState('all');
  const [isProposeBillOpen, setIsProposeBillOpen] = useState(false);
  const [votingOn, setVotingOn] = useState(null);
  const [commissionActionId, setCommissionActionId] = useState('');
  const [leadershipActionId, setLeadershipActionId] = useState('');
  const [governanceClock,setGovernanceClock]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setGovernanceClock(Date.now()),10000);return ()=>clearInterval(timer);},[]);
  const [isCommissionDialogOpen, setIsCommissionDialogOpen] = useState(false);
  const [commissionForm, setCommissionForm] = useState({
    title: '',
    summary: '',
    purpose: '',
    type: 'temporary',
  });
  const [managedCommission, setManagedCommission] = useState(null);
  const [commissionAssignment, setCommissionAssignment] = useState({
    memberId: '',
    role: 'member',
  });
  const [reportCommission, setReportCommission] = useState(null);
  const [commissionReport, setCommissionReport] = useState('');
  const [isLeadershipDialogOpen, setIsLeadershipDialogOpen] = useState(false);
  const [leadershipElectionForm, setLeadershipElectionForm] = useState({
    position: 'president',
    start_at: toBrasiliaInput(new Date(Date.now()+60000)),
    nomination_end_at: toBrasiliaInput(new Date(Date.now()+3600000)),
    voting_start_at: toBrasiliaInput(new Date(Date.now()+7200000)),
    end_at: toBrasiliaInput(new Date(Date.now()+86400000)),
  });
  const [nominationElection, setNominationElection] = useState(null);
  const [nominationForm, setNominationForm] = useState({
    memberId: '',
    manifesto: '',
  });

  const roleSignature = JSON.stringify(user?.effective_roles || [user?.role].filter(Boolean));
  const rolePool = useMemo(() => JSON.parse(roleSignature), [roleSignature]);
  const isAdministrativeViewer =
    rolePool.includes('Admin') || rolePool.includes('Presidente');
  const [housePresidencyAuthority,setHousePresidencyAuthority]=useState(null);

  // The server—not the role label—decides whether a vice may substitute.
  // Check periodically so a returning President immediately revokes temporary
  // powers on the next refresh; every RPC also checks the rule at execution.
  useEffect(()=>{
    let cancelled=false;
    setHousePresidencyAuthority(null);
    if(!user?.id||!house?.id) return undefined;

    const refreshAuthority=async()=>{
      const {data,error}=await supabase.rpc('get_house_presidency_authority',{p_house_id:house.id});
      if(!cancelled) setHousePresidencyAuthority(error?null:data);
    };
    void refreshAuthority();
    const timer=window.setInterval(()=>{void refreshAuthority();},30000);
    const onReturn=()=>{if(!document.hidden) void refreshAuthority();};
    document.addEventListener('visibilitychange',onReturn);
    return ()=>{
      cancelled=true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange',onReturn);
    };
  },[house?.id,user?.id]);

  const canStartVote=Boolean(housePresidencyAuthority?.can_manage_votings);
  const canScheduleVote=Boolean(housePresidencyAuthority?.can_schedule_votings);
  const canManageGovernance = rolePool.some((role) => canManageParliamentGovernance(role));
  const canParticipateInGovernance =
    Boolean(parliamentMember) && !isAdministrativeViewer;

  const filteredBills = useMemo(
    () =>
      (billStatusFilter === 'all'
        ? bills
        : bills.filter((bill) =>
            bill.status === billStatusFilter ||
            (billStatusFilter === 'Em votação' && bill.status?.startsWith('Em votação')) ||
            (billStatusFilter === 'Aguardando ato presidencial' &&
              ['Aguardando sanção presidencial', 'Aguardando promulgação presidencial'].includes(bill.status)) ||
            (billStatusFilter === 'Convertido em norma' && ['Sancionado', 'Promulgado'].includes(bill.status)) ||
            (billStatusFilter === 'Vetado' &&
              ['Vetado integralmente', 'Vetado parcialmente'].includes(bill.status))
          )).filter(bill => bill.type !== 'IMPEACHMENT'),
    [billStatusFilter, bills]
  );

  const filteredCommissions = useMemo(() => {
    return commissions.filter((commission) => {
      const typeMatches = commissionTypeFilter === 'all' || commission.type === commissionTypeFilter;
      const statusMatches = commissionStatusFilter === 'all' || commission.status === commissionStatusFilter;
      return typeMatches && statusMatches;
    });
  }, [commissionStatusFilter, commissionTypeFilter, commissions]);

  const activeLeadershipTerms = useMemo(
    () => leadershipTerms.filter((term) => term.status === 'active'),
    [leadershipTerms]
  );

  const leadershipByPosition = useMemo(
    () =>
      activeLeadershipTerms.reduce((accumulator, term) => {
        accumulator[term.position] = term;
        return accumulator;
      }, {}),
    [activeLeadershipTerms]
  );

  const commissionSummary = useMemo(
    () => ({
      active: commissions.filter((commission) => commission.status === 'active').length,
      pending: commissions.filter((commission) =>
        ['collecting_support', 'pending_plenary', 'approved_pending_officialization'].includes(commission.status)
      ).length,
      inquiry: commissions.filter((commission) => isInquiryCommission(commission.type)).length,
    }),
    [commissions]
  );

  const resolveVotingTitles = useCallback(
    async (votingsData = []) => {
      const billIds = votingsData.filter((item) => item.type === 'bill').map((item) => item.related_id).filter(Boolean);
      const suggestionIds = votingsData.filter((item) => item.type === 'suggestion').map((item) => item.related_id).filter(Boolean);
      const commissionIds = votingsData.filter((item) => item.type === 'commission').map((item) => item.related_id).filter(Boolean);

      const [billMapResponse, suggestionMapResponse, commissionMapResponse] = await Promise.all([
        billIds.length
          ? supabase.from('bills').select('id, title').in('id', billIds)
          : Promise.resolve({ data: [], error: null }),
        suggestionIds.length
          ? supabase.from('bill_suggestions').select('id, title').in('id', suggestionIds)
          : Promise.resolve({ data: [], error: null }),
        commissionIds.length
          ? supabase.from('parliament_commissions').select('id, title').in('id', commissionIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (billMapResponse.error) {
        throw billMapResponse.error;
      }
      if (suggestionMapResponse.error) {
        throw suggestionMapResponse.error;
      }
      if (commissionMapResponse.error && !isGovernanceSchemaMissing(commissionMapResponse.error)) {
        throw commissionMapResponse.error;
      }

      const billMap = (billMapResponse.data || []).reduce((accumulator, row) => {
        accumulator[row.id] = row;
        return accumulator;
      }, {});
      const suggestionMap = (suggestionMapResponse.data || []).reduce((accumulator, row) => {
        accumulator[row.id] = row;
        return accumulator;
      }, {});
      const commissionMap = (commissionMapResponse.data || []).reduce((accumulator, row) => {
        accumulator[row.id] = row;
        return accumulator;
      }, {});

      return votingsData.map((voting) => ({
        ...voting,
        relatedItem:
          voting.type === 'bill'
            ? billMap[voting.related_id] || null
            : voting.type === 'suggestion'
              ? suggestionMap[voting.related_id] || null
              : voting.type === 'commission'
                ? commissionMap[voting.related_id] || null
                : null,
      }));
    },
    []
  );

  const loaded = useRef(false);
  const loadPanelData = useCallback(async (options = {}) => {
    const quiet = options.quiet === true || loaded.current;
    const sections = parliamentSectionsForEvents(options.events);
    if (!user) {
      return;
    }

    if (!quiet) setLoading(true);

    try {
      const [{ data: housesData, error: housesError }, syncState] = await Promise.all([
        supabase
          .from('parliament_houses')
          .select('id, name, description')
          .order('name'),
        fetchElectionOfficeSyncState(supabase).catch((error) => {
          console.error('Erro ao carregar cargos eleitorais no painel parlamentar:', error);
          return null;
        }),
      ]);

      if (housesError) {
        throw housesError;
      }

      const effectiveHouseRole =
        rolePool.find((role) => resolveParliamentHouseIdFromRole(role, housesData || [])) ||
        user.role;
      const resolvedHouseId = isAdministrativeViewer
        ? adminTargetHouseId
        : resolveParliamentHouseIdFromRole(effectiveHouseRole, housesData || []);

      if (!isAdministrativeViewer && !resolvedHouseId) {
        setAccessData({
          hasAccess: false,
          reason: 'Seu cargo atual não está vinculado a uma Casa legislativa ativa.',
        });
        setLoading(false);
        return;
      }

      setAvailableHouses(housesData || []);
      if (!isAdministrativeViewer) {
        setAdminTargetHouseId(resolvedHouseId);
      }

      const selectedHouseId = resolvedHouseId || adminTargetHouseId || DEFAULT_PARLIAMENT_HOUSE_ID;
      const currentHouse = resolveHouseDetails(selectedHouseId, housesData || []);
      const currentOperator = isAdministrativeViewer
        ? null
        : await ensureParliamentOperatorMember(supabase, {
            userId: user.id,
            houseId: selectedHouseId,
            member: null,
          });

      setAccessData({ hasAccess: true });
      setParliamentMember(currentOperator);
      setHouse(currentHouse);

      const governanceRefresh = quiet ? { schemaReady: true } : await refreshParliamentGovernanceState(supabase, selectedHouseId).catch((error) => {
        if (isGovernanceSchemaMissing(error)) {
          return { schemaReady: false, error };
        }

        throw error;
      });

      const [
        billsResponse,
        suggestionsResponse,
        plebiscitesResponse,
        membersResponse,
        votingsResponse,
        commissionsResponse,
        leadershipResponse,
      ] = await Promise.all([
        (sections.includes('bills')) ? supabase
          .from('bills')
          .select('id, title, summary, full_text, status, type, created_at, author_id, house_id, author_identity_snapshot, author_role, voting_rule, author_party_snapshot, institutional_data, author:profiles(id, full_name, avatar_url, role)')
          .eq('house_id', selectedHouseId)
          .order('created_at', { ascending: false }) : { data: [] },
        (sections.includes('suggestions')) ? supabase
          .from('bill_suggestions')
          .select('id, title, suggestion, status, bill_type, adopted_by, adopted_bill_id, author_id, target_type, target_id, created_at, author:profiles!bill_suggestions_author_id_fkey(id, full_name, avatar_url, role)')
          .eq('target_type', 'house')
          .eq('target_id', selectedHouseId)
          .order('created_at', { ascending: false }) : { data: [] },
        (sections.includes('plebiscites')) ? supabase
          .from('plebiscites')
          .select('id, title, description, status, author:profiles(id, full_name, avatar_url)')
          .eq('status', 'Pendente')
          .order('created_at', { ascending: false }) : { data: [] },
        (sections.includes('members')) ? supabase
          .from('parliament_members')
          .select('id, user_id, house_id, term_start_date, term_end_date, profile:profiles(id, full_name, avatar_url, x_handle, username, role, titles), party:political_parties!parliament_members_party_id_fkey(name, acronym, logo_url, color)')
          .eq('house_id', selectedHouseId)
          .order('term_start_date', { ascending: false }) : { data: [] },
        (sections.includes('bills') || sections.includes('governance')) ? supabase
          .from('parliament_votings')
          .select('id, house_id, title, description, type, related_id, status, created_at, end_date, rule_snapshot, eligible_member_ids, chair_member_id, tie_break_pending, votes:parliament_voting_votes(vote, member_id)')
          .eq('house_id', selectedHouseId)
          .eq('status', 'active') : { data: [] },
        sections.includes('governance') ? fetchCommissionGovernanceData(supabase, { houseId: selectedHouseId }) : {},
        sections.includes('governance') ? fetchLeadershipGovernanceData(supabase, { houseId: selectedHouseId }) : {},
      ]);

      if (billsResponse.error) {
        throw billsResponse.error;
      }
      if (suggestionsResponse.error) {
        throw suggestionsResponse.error;
      }
      if (plebiscitesResponse.error) {
        throw plebiscitesResponse.error;
      }
      if (membersResponse.error) {
        throw membersResponse.error;
      }
      if (votingsResponse.error) {
        throw votingsResponse.error;
      }

      const enrichedVotings = await resolveVotingTitles(votingsResponse.data || []);

      if (sections.includes('bills')) {
      const billAuthors = await fetchPublicProfiles((billsResponse.data || []).map(bill => bill.author_id));
      setBills(await hydrateBillHistory((billsResponse.data || []).map(bill => ({...bill, house: currentHouse, author: billAuthors.get(bill.author_id) || bill.author})), supabase));
      }
      if (sections.includes('suggestions')) setSuggestions(suggestionsResponse.data || []);
      if (sections.includes('plebiscites')) setPlebisciteRequests(plebiscitesResponse.data || []);
      if (sections.includes('members')) {
      const visibleProfiles = await fetchPublicProfiles((membersResponse.data || []).map(member => member.user_id));
      const eligibleMembers = filterCompatibleParliamentMembers(
        (membersResponse.data || []).map(member => ({ ...member, profile: visibleProfiles.get(member.user_id) || member.profile })),
        syncState,
        housesData || []
      );
      setMembers(
        eligibleMembers.map((member) => ({
          parliament_member_id: member.id,
          user_id: member.user_id,
          full_name: member.profile?.full_name,
          avatar_url: member.profile?.avatar_url,
          x_handle: member.profile?.x_handle,
          username: member.profile?.username,
          role: member.profile?.role,
          display_role: resolvePrimaryRole(
            {
              ...(member.profile || {}),
              id: member.user_id,
            },
            syncState
          ),
          party: member.party || null,
          term_start_date: member.term_start_date,
          term_end_date: member.term_end_date,
        }))
      );
      }
      if (sections.includes('bills') || sections.includes('governance')) setVotings(enrichedVotings);
      if (sections.includes('governance')) {
      setCommissions(commissionsResponse.commissions || []);
      setLeadershipTerms(leadershipResponse.terms || []);
      setLeadershipElections(leadershipResponse.elections || []);
      setGovernanceSchemaReady(
        Boolean(governanceRefresh?.schemaReady) &&
          Boolean(commissionsResponse.schemaReady) &&
          Boolean(leadershipResponse.schemaReady)
      );
      }
      loaded.current = true;
    } catch (error) {
      console.error('Erro ao carregar painel do parlamento:', error);
      setAccessData(previous => previous?.hasAccess ? previous : { hasAccess: false, reason: userErrorMessage(error) || 'Não foi possível carregar o painel parlamentar.' });
      toast({
        title: 'Erro ao carregar dados',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [adminTargetHouseId, isAdministrativeViewer, resolveVotingTitles, rolePool, toast, user?.id, user?.role]);

  const fetchPanelData = useQueuedRefresh(loadPanelData, [{ quiet: true }]);
  useEffect(() => { void fetchPanelData(); }, [fetchPanelData, loadPanelData]);
  useDomainRealtime('parliament', user?.id, PARLIAMENT_REALTIME_TABLES, events => fetchPanelData({ quiet: true, events }), Boolean(user?.id));
  const loadScheduledVotings = useCallback(async () => {
    if(!house?.id){setScheduledVotings([]);return;}
    const {data,error}=await supabase.from('parliament_voting_schedules')
      .select('id,bill_id,house_id,starts_at,ends_at,status')
      .eq('house_id',house.id).eq('status','scheduled').order('starts_at');
    if(error) console.warn('Agendamentos parlamentares:',error);
    else setScheduledVotings(data||[]);
  },[house?.id]);
  useEffect(()=>{void loadScheduledVotings();},[loadScheduledVotings]);
  useDomainRealtime('parliament-scheduled-votes',user?.id,
    ['parliament_voting_schedules'],loadScheduledVotings,Boolean(user?.id&&house?.id));
  usePublicProfileChanges(() => fetchPanelData({ quiet: true }));

  useEffect(() => {
    if (!managedCommission) {
      return;
    }

    const updatedCommission = commissions.find((commission) => commission.id === managedCommission.id);
    setManagedCommission(updatedCommission || null);
  }, [commissions, managedCommission]);

  useEffect(() => {
    if (!reportCommission) {
      return;
    }

    const updatedCommission = commissions.find((commission) => commission.id === reportCommission.id);
    setReportCommission(updatedCommission || null);
  }, [commissions, reportCommission]);

  useEffect(() => {
    if (!nominationElection) {
      return;
    }

    const updatedElection = leadershipElections.find((election) => election.id === nominationElection.id);
    setNominationElection(updatedElection || null);
  }, [leadershipElections, nominationElection]);

  const resetCommissionForm = () =>
    setCommissionForm({
      title: '',
      summary: '',
      purpose: '',
      type: 'temporary',
    });

  const handleSuggestionStatus = async (suggestionId, status) => {
    try {
      if (status === 'aceita') {
        const { error } = await supabase.rpc('handle_suggestion_acceptance', {
          p_suggestion_id: suggestionId,
          p_house_id: house.id,
        });
        if (error) {
          throw error;
        }
        toast({
          title: 'Sugestão aceita',
          description: 'A sugestão foi enviada para votação da Casa.',
        });
        setActiveMainTab('votes');
      } else {
        const { error } = await supabase.rpc('reject_bill_suggestion', {
          p_suggestion_id: suggestionId,
          p_house_id: house.id,
          p_reason: 'Sugestão rejeitada e arquivada pela presidência da Casa.',
        });
        if (error) {
          throw error;
        }
        toast({
          title: 'Sugestão rejeitada',
          description: 'A sugestão foi arquivada na Casa legislativa.',
        });
      }

      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao processar sugestão',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handlePlebiscitesStatus = async (plebisciteId, action) => {
    const rpcName = action === 'approve' ? 'approve_plebiscite' : 'reject_plebiscite';
    const rpcArgs =
      action === 'approve'
        ? { p_plebiscite_id: plebisciteId, p_house_id: house.id }
        : { p_plebiscite_id: plebisciteId };

    const { data, error } = await supabase.rpc(rpcName, rpcArgs);
    if (error || (data && !data.success)) {
      toast({
        title: 'Erro',
        description: data?.message || error?.message,
        variant: 'destructive',
      });
      return;
    }

    toast({ title: 'Sucesso', description: data.message });
    fetchPanelData();
  };

  const handleStartBillVoting = async (bill) => {
    try {
      await startBillVotingSessionWithNews(supabase, {
        billId: bill.id,
        houseId: house.id,
        title: bill.title,
        description: bill.summary || 'Sessão de votação legislativa.',
        bill,
      });

      toast({
        title: 'Sessão aberta',
        description: 'O projeto foi colocado em votação.',
      });
      setActiveMainTab('votes');
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao iniciar votação',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handleVetoOverride = async () => {
    if(!vetoTarget||vetoSaving)return;
    setVetoSaving(true);
    try{
      const {error}=await supabase.rpc('propose_veto_override',{
        p_vetoed_bill_id:vetoTarget.id,p_house_id:house.id,p_reason:vetoReason.trim()
      });
      if(error)throw error;
      toast({title:'Derrubada de veto protocolada',description:'A proposta legislativa está disponível para agendamento de votação nas Casas.'});
      setVetoTarget(null);setVetoReason('');await fetchPanelData({quiet:true});
    }catch(error){toast({title:'Não foi possível protocolar',description:error.message,variant:'destructive'});}
    finally{setVetoSaving(false);}
  };

  const handleParliamentVote = async (votingId, vote) => {
    if (!parliamentMember) {
      return;
    }

    setVotingOn(votingId);

    try {
      const selectedVoting = votings.find((item) => item.id === votingId);
      const { data, error } = await supabase.rpc('cast_parliament_vote', {
        p_voting_id: votingId,
        p_member_id: parliamentMember.id,
        p_vote: vote,
      });

      if (error || (data && !data.success)) {
        toast({
          title: 'Erro ao votar',
          description: data?.message || error?.message,
          variant: 'destructive',
        });
      } else {
        const finalization = selectedVoting
          ? await finalizeParliamentVotingIfReady(supabase, { voting: selectedVoting })
          : { finalized: false };

        toast({
          title: 'Voto computado',
          description: finalization.finalized ? finalization.message : data.message,
        });

        fetchPanelData({ quiet: true });
      }
    } catch (error) {
      toast({
        title: 'Erro ao registrar voto',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setVotingOn(null);
    }
  };

  const handleCreateCommission = async () => {
    setCommissionActionId('create');
    try {
      const houseIds =
        ['cpmi','mixed'].includes(commissionForm.type)
          ? [house.id, ...(availableHouses || []).filter((item) => item.id !== house.id).map((item) => item.id)]
          : [house.id];

      const { data, error } = await supabase.rpc('create_parliament_commission', {
        p_title: commissionForm.title,
        p_summary: commissionForm.summary,
        p_purpose: commissionForm.purpose,
        p_type: commissionForm.type,
        p_house_ids: houseIds,
      });

      if (error || (data && !data.success)) {
        throw error || new Error(data?.message || 'Não foi possível criar a comissão.');
      }

      toast({
        title: 'Comissão registrada',
        description: data.message,
      });
      setIsCommissionDialogOpen(false);
      resetCommissionForm();
      setActiveMainTab('commissions');
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao criar comissão',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setCommissionActionId('');
    }
  };

  const runCommissionRpc = async (rpcName, args, successTitle, successDescription) => {
    setCommissionActionId(`${rpcName}:${args?.p_commission_id || ''}`);

    try {
      const { data, error } = await supabase.rpc(rpcName, args);
      if (error || (data && !data.success)) {
        throw error || new Error(data?.message || 'A operação não pôde ser concluída.');
      }

      toast({
        title: successTitle,
        description: successDescription || data.message,
      });
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setCommissionActionId('');
    }
  };

  const handleAssignCommissionMember = async () => {
    if (!managedCommission || !commissionAssignment.memberId) {
      return;
    }

    await runCommissionRpc(
      'assign_parliament_commission_member',
      {
        p_commission_id: managedCommission.id,
        p_member_id: commissionAssignment.memberId,
        p_role: commissionAssignment.role,
      },
      'Composição atualizada',
      'O parlamentar foi atribuído à comissão.'
    );

    setCommissionAssignment({ memberId: '', role: 'member' });
  };

  const handleSubmitCommissionReport = async () => {
    if (!reportCommission) {
      return;
    }

    await runCommissionRpc(
      'submit_parliament_commission_report',
      {
        p_commission_id: reportCommission.id,
        p_report: commissionReport,
      },
      'Relatório protocolado'
    );

    setReportCommission(null);
    setCommissionReport('');
  };

  const handleCreateLeadershipElection = async () => {
    setLeadershipActionId('create-election');
    try {
      const { data, error } = await supabase.rpc('schedule_leadership_election', {
        p_house_id: house.id,
        p_position: leadershipElectionForm.position,
        ...Object.fromEntries(['start_at','nomination_end_at','voting_start_at','end_at'].map(key => ['p_'+key, fromBrasiliaInput(leadershipElectionForm[key])])),
      });

      if (error || (data && !data.success)) {
        throw error || new Error(data?.message || 'Não foi possível abrir a eleição.');
      }

      toast({
        title: 'Eleição interna aberta',
        description: data.message,
      });
      setIsLeadershipDialogOpen(false);
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao abrir eleição',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLeadershipActionId('');
    }
  };

  const handleNominateCandidate = async () => {
    if (!nominationElection || !parliamentMember?.id) {
      return;
    }

    setLeadershipActionId(`nominate:${nominationElection.id}`);
    try {
      const { data, error } = await supabase.rpc('nominate_leadership_candidate', {
        p_election_id: nominationElection.id,
        p_member_id: parliamentMember.id,
        p_manifesto: nominationForm.manifesto,
      });

      if (error || (data && !data.success)) {
        throw error || new Error(data?.message || 'Não foi possível registrar a candidatura.');
      }

      toast({
        title: 'Candidatura registrada',
        description: data.message,
      });
      setNominationElection(null);
      setNominationForm({ memberId: '', manifesto: '' });
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao registrar candidatura',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLeadershipActionId('');
    }
  };

  const handleCastLeadershipVote = async (electionId, candidateId) => {
    setLeadershipActionId(`vote:${electionId}:${candidateId}`);

    try {
      const { data, error } = await supabase.rpc('cast_leadership_vote', {
        p_election_id: electionId,
        p_candidate_id: candidateId,
      });

      if (error || (data && !data.success)) {
        throw error || new Error(data?.message || 'Não foi possível registrar o voto.');
      }

      toast({
        title: 'Voto registrado',
        description: data.message,
      });
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao votar',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLeadershipActionId('');
    }
  };

  const handleCloseLeadershipElection = async (electionId) => {
    setLeadershipActionId(`close:${electionId}`);

    try {
      const { data, error } = await supabase.rpc('close_leadership_election', {
        p_election_id: electionId,
      });

      if (error || (data && !data.success)) {
        throw error || new Error(data?.message || 'Não foi possível encerrar a eleição.');
      }

      toast({
        title: 'Eleição encerrada',
        description: data.message,
      });
      fetchPanelData();
    } catch (error) {
      toast({
        title: 'Erro ao encerrar eleição',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLeadershipActionId('');
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-16 w-16 animate-spin text-primary" />
      </div>
    );
  }

  if (!accessData.hasAccess) {
    return (
      <div className="mx-auto min-w-0 max-w-7xl px-4 py-12 sm:px-6 lg:px-8 [overflow-wrap:anywhere]">
        <Alert variant="destructive">
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle>Acesso negado</AlertTitle>
          <AlertDescription>{accessData.reason}</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <>
      <BillDetailsDialog billId={detailBillId} onClose={() => setDetailBillId(null)}/>
      <Helmet>
        <title>Painel do Parlamento - GOV.RP</title>
      </Helmet>

      <div className="mx-auto min-w-0 max-w-7xl px-4 py-12 sm:px-6 lg:px-8 [overflow-wrap:anywhere]">
        <PageHeader
          icon={Scale}
          title="Painel do"
          gradientText="Parlamento"
          description={`Atue na ${house?.name || 'Casa Legislativa'} com projetos, votações, comissões e mesa diretora.`}
          iconColor="text-yellow-400"
          centered={true}
        />



        <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          <GovernanceMetricCard
            title="Comissões Ativas"
            value={commissionSummary.active}
            description="Estruturas em funcionamento nesta Casa."
            icon={ClipboardList}
          />
          <GovernanceMetricCard
            title="Fluxos Pendentes"
            value={commissionSummary.pending}
            description="Requerimentos, votações e oficializações em aberto."
            icon={ScrollText}
          />
          <GovernanceMetricCard
            title="Comissões de Inquérito"
            value={commissionSummary.inquiry}
            description="CPIs e CPMIs acompanhadas pelo painel."
            icon={ShieldCheck}
          />
        </div>

        {isAdministrativeViewer && (
          <div className="mb-6">
            <Label>Operando como gestor na Casa:</Label>
            <Select value={adminTargetHouseId} onValueChange={setAdminTargetHouseId}>
              <SelectTrigger className="mt-2 w-full md:w-[320px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableHouses.map((houseItem) => (
                  <SelectItem key={houseItem.id} value={houseItem.id}>
                    {houseItem.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="mb-4 flex justify-end"><ParliamentResignation houseId={house?.id} member={parliamentMember} hasLeadership={activeLeadershipTerms.some(term => term.member_id === parliamentMember?.id) || /Presidente d[ao]/.test(user?.stored_role || user?.role || '')} onUpdated={() => fetchPanelData({ quiet: true })}/></div>
        <Tabs value={activeMainTab} onValueChange={changeMainTab} className="w-full">
          <TabsList id="parliament-panel-tabs" className="grid h-auto w-full scroll-mt-28 grid-cols-2 items-stretch gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="projects">
              <ScrollText className="mr-2 h-4 w-4 shrink-0" />Projetos
            </TabsTrigger>
            <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="history"><FileText className="mr-2 h-4 w-4"/>Histórico de Projetos</TabsTrigger><TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="votes">
              <Vote className="mr-2 h-4 w-4 shrink-0" />Votações
            </TabsTrigger>
            <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="commissions">
              <Users className="mr-2 h-4 w-4 shrink-0" />Comissões
            </TabsTrigger>
            <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="leadership">
              <Landmark className="mr-2 h-4 w-4 shrink-0" />Mesa Diretora
            </TabsTrigger>
            <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="plebiscites">
              <ClipboardCheck className="mr-2 h-4 w-4 shrink-0" />Plebiscitos
            </TabsTrigger>
            {house?.name?.toLocaleLowerCase('pt-BR').includes('câmara') && <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="institutional"><Gavel className="mr-2 h-4 w-4 shrink-0"/>Impeachment</TabsTrigger>}
            <TabsTrigger className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight" value="members">
              <Users className="mr-2 h-4 w-4 shrink-0" />Membros
            </TabsTrigger>
            <TabsTrigger value="information" className="min-h-12 whitespace-normal px-2 py-2"><Info className="mr-2 h-4 w-4 shrink-0"/>Informações</TabsTrigger>
            <TabsTrigger value="appointments" className="min-h-12 whitespace-normal px-2 py-2 text-center leading-tight"><Gavel className="mr-2 h-4 w-4 shrink-0"/>STF e Nomeações Institucionais</TabsTrigger>
          </TabsList>

          <motion.div
            key={house?.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-6"
          >
            {house?.name?.toLocaleLowerCase('pt-BR').includes('câmara') && <TabsContent value="institutional"><InstitutionalProceedings houseId={house.id} memberId={parliamentMember?.id || parliamentMember?.parliament_member_id}/></TabsContent>}
            <TabsContent value="information"><GovernanceRulesGrid /></TabsContent>
            <TabsContent value="appointments" className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => returnToParliamentTab('projects')}>Voltar aos projetos do Parlamento</Button>
                <Button type="button" variant="outline" onClick={() => returnToParliamentTab('votes')}>Consultar votações</Button>
              </div>
              <JudicialGovernance />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => returnToParliamentTab('projects')}>Voltar aos projetos do Parlamento</Button>
                <Button type="button" variant="outline" onClick={() => returnToParliamentTab('votes')}>Consultar votações</Button>
              </div>
            </TabsContent>
            <TabsContent value="projects" className="space-y-6">
              {housePresidencyAuthority?.is_temporary_substitute && (
                <Alert className="border-amber-500/40">
                  <Crown className="h-4 w-4" />
                  <AlertTitle>Presidência temporária da Casa</AlertTitle>
                  <AlertDescription>
                    Você está exercendo as atribuições da Presidência porque o titular
                    está há pelo menos 4 dias reais sem acessar o GOVRP. As atribuições
                    são revogadas automaticamente quando ele retornar.
                  </AlertDescription>
                </Alert>
              )}
              {housePresidencyAuthority?.is_house_vice_president &&
               !housePresidencyAuthority?.can_manage_votings && (
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    A Vice-Presidência pode iniciar, agendar e cancelar votações apenas
                    durante a ausência do titular por 4 dias reais, ou após assumir
                    definitivamente a Presidência por vacância.
                  </AlertDescription>
                </Alert>
              )}
              <DecreeOversight houseId={house?.id} onUpdated={() => fetchPanelData({ quiet: true })} />
              <Tabs value={activeSubTab} onValueChange={setActiveSubTab}>
                <TabsList className="grid h-auto w-full grid-cols-2 items-stretch gap-2">
                  <TabsTrigger
                    className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight"
                    value="member_projects"
                  >
                    Projetos dos Membros
                  </TabsTrigger>
                  <TabsTrigger
                    className="h-full min-h-10 whitespace-normal px-2 py-2 text-center leading-tight"
                    value="citizen_suggestions"
                  >
                    Sugestões Populares
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="member_projects" className="mt-4">
                  <Card className="glass-effect">
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
                      <div>
                        <CardTitle>Projetos dos Membros ({house?.name})</CardTitle>
                        <CardDescription>
                          Projetos propostos por {house?.name?.toLowerCase().includes('senado') ? 'Senadores' : 'Deputados'} desta Casa.
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Select value={billStatusFilter} onValueChange={setBillStatusFilter}>
                          <SelectTrigger className="w-[180px]">
                            <SelectValue placeholder="Filtrar status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todos</SelectItem>
                            <SelectItem value="Em tramitação">Em tramitação</SelectItem>
                            <SelectItem value="Em votação">Em votação</SelectItem>
                            <SelectItem value="Aprovado">Aprovados</SelectItem>
                            <SelectItem value="Aguardando ato presidencial">Aguardando ato presidencial</SelectItem>
                            <SelectItem value="Convertido em norma">Convertidos em norma</SelectItem>
                            <SelectItem value="Vetado">Vetados</SelectItem>
                            <SelectItem value="Rejeitado">Rejeitados</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button onClick={() => setIsProposeBillOpen(true)}>
                          <PlusCircle className="mr-2 h-4 w-4" />
                          Propor Projeto
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {filteredBills.length ? (
                        filteredBills.map((bill) => {
                          const billStatusMeta = {
                            'Em tramitação': 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
                            'Em votação': 'bg-blue-500/20 text-blue-300 border-blue-500/30',
                            'Em votação (2ª Casa)': 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
                            Aprovado: 'bg-green-500/20 text-green-300 border-green-500/30',
                            'Aguardando sanção presidencial': 'bg-amber-500/20 text-amber-300 border-amber-500/30',
                            'Aguardando promulgação presidencial': 'bg-violet-500/20 text-violet-300 border-violet-500/30',
                            Sancionado: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
                            Promulgado: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
                            'Vetado integralmente': 'bg-rose-500/20 text-rose-300 border-rose-500/30',
                            'Vetado parcialmente': 'bg-orange-500/20 text-orange-300 border-orange-500/30',
                            Rejeitado: 'bg-red-500/20 text-red-300 border-red-500/30',
                          };

                          return (
                            <Card key={bill.id} className="bg-background/50">
                              <CardHeader>
                                <div className="flex items-start gap-3">
                                  <Avatar className="h-11 w-11">
                                    <AvatarImage src={bill.author?.avatar_url} alt={bill.author?.full_name} />
                                    <AvatarFallback>{bill.author?.full_name?.charAt(0) || 'P'}</AvatarFallback>
                                  </Avatar>
                                  <div className="min-w-0 flex-1">
                                    <CardTitle>
                                      {bill.title}{' '}
                                      <span className="text-sm font-normal text-muted-foreground">({bill.type})</span>
                                    </CardTitle>
                                    <CardDescription>Autor: {bill.author_identity_snapshot?.name || bill.author?.full_name || 'Cidadão indisponível'}</CardDescription><BillAuthorParty bill={bill}/><p className="text-xs text-muted-foreground">Proposto em {formatDateTimeBR(bill.created_at)}</p>
                                  </div>
                                  <Badge variant="outline" className={billStatusMeta[bill.status] || ''}>
                                    {bill.status}
                                  </Badge>
                                </div>
                              </CardHeader>
                              <CardContent>
                                <p className="text-sm text-muted-foreground">{bill.summary}</p>
                                <PartyGuidanceNotice guidance={partyGuidanceByBill[bill.id]} />
                              </CardContent>
                              {canStartVote && bill.status === 'Em tramitação' ? (
                                <CardFooter className="flex flex-wrap items-center gap-2">
                                  {!scheduledVotings.some(item=>item.bill_id===bill.id) &&
                                    <Button size="sm" onClick={() => handleStartBillVoting(bill)}>
                                      <Gavel className="mr-2 h-4 w-4" />Iniciar agora
                                    </Button>}
                                  {canScheduleVote && <ParliamentVoteScheduler bill={bill} houseId={house.id}
                                    schedule={scheduledVotings.find(item=>item.bill_id===bill.id)}
                                    onChanged={async()=>{await loadScheduledVotings();await fetchPanelData({quiet:true});}} />}
                                </CardFooter>
                              ) : canScheduleVote && ['Vetado integralmente','Vetado parcialmente'].includes(bill.status) ? (
                                <CardFooter>
                                  <Button variant="outline" size="sm" onClick={()=>{setVetoReason('');setVetoTarget(bill);}}>
                                    <Gavel className="mr-2 h-4 w-4"/>Propor derrubada do veto
                                  </Button>
                                </CardFooter>
                              ) : null}
                            </Card>
                          );
                        })
                      ) : (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          Nenhum projeto encontrado para o filtro selecionado.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="citizen_suggestions" className="mt-4">
                  <Card className="glass-effect">
                    <CardHeader>
                      <CardTitle>Sugestões Populares</CardTitle>
                      <CardDescription>
                        Sugestões enviadas por cidadãos para apreciação desta Casa legislativa.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {suggestions.length ? (
                        suggestions.map((suggestion) => (
                          <Card key={suggestion.id} className="bg-background/50">
                            <CardHeader>
                              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                                <div>
                                  <CardTitle>{suggestion.title}</CardTitle>
                                  <Badge variant="secondary" className="mt-2">{suggestion.bill_type || 'PL'}</Badge>
                                  <div className="mt-2 flex items-center gap-2">
                                    <Avatar className="h-6 w-6">
                                      <AvatarImage src={suggestion.author?.avatar_url} />
                                      <AvatarFallback>{suggestion.author?.full_name?.charAt(0) || 'C'}</AvatarFallback>
                                    </Avatar>
                                    <CardDescription>
                                      Enviado por {suggestion.author?.full_name || 'Cidadão'}
                                    </CardDescription>
                                  </div>
                                </div>
                                <StatusBadge status={suggestion.status} />
                              </div>
                            </CardHeader>
                            <CardContent>
                              <p className="text-sm text-muted-foreground">{suggestion.suggestion}</p>
                            </CardContent>
                            {suggestion.status === 'Pendente' && canStartVote ? (
                              <CardFooter className="gap-2">
                                <Button size="sm" onClick={() => handleSuggestionStatus(suggestion.id, 'aceita')}>
                                  <Check className="mr-2 h-4 w-4" />
                                  Aceitar e votar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleSuggestionStatus(suggestion.id, 'rejeitada')}
                                >
                                  <X className="mr-2 h-4 w-4" />
                                  Rejeitar
                                </Button>
                              </CardFooter>
                            ) : null}
                          </Card>
                        ))
                      ) : (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          Nenhuma sugestão popular recebida nesta Casa.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="history"><h2 className="mb-4 text-2xl font-bold">Histórico de Projetos</h2><BillHistory bills={bills}/></TabsContent>
            <TabsContent value="votes">
              <Card className="glass-effect">
                <CardHeader>
                  <CardTitle>Sessões de Votação</CardTitle>
                  <CardDescription>
                    Vote em projetos, sugestões e deliberações de comissão em tramitação na Casa.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {votings.length ? (
                    <div className="space-y-4">
                      {votings.map((voting) => {
                        const canVote = voting.type !== 'bill' ||
                          (voting.tie_break_pending
                            ? Boolean(parliamentMember?.id && (housePresidencyAuthority?.is_house_president ||
                                housePresidencyAuthority?.is_temporary_substitute))
                            : voting.eligible_member_ids?.includes(parliamentMember?.id));
                        const userHasVoted = (voting.votes || []).some((entry) => entry.member_id === parliamentMember?.id);
                        const votingLabel =
                          voting.type === 'commission'
                            ? 'Comissão Temporária'
                            : voting.type === 'suggestion'
                              ? 'Sugestão Popular'
                              : 'Projeto Legislativo';

                        return (
                          <Card key={voting.id} className="bg-background/50">
                            <CardHeader>
                              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                                <div>
                                  <div className="mb-2 flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className="border-white/10 bg-white/5 text-muted-foreground">
                                      {votingLabel}
                                    </Badge>
                                  </div>
                                  <CardTitle>{voting.title || voting.relatedItem?.title || 'Votação em aberto'}</CardTitle>
                                  <CardDescription>{voting.description}</CardDescription>
                                </div>
                              </div>
                            </CardHeader>
                            <CardContent>
                              {voting.type === 'bill' && <PartyGuidanceNotice guidance={partyGuidanceByBill[voting.related_id]} />}
                              <p className="text-sm mb-2">{voting.rule_snapshot?.label}{voting.tie_break_pending ? " · Aguardando voto de desempate" : ` · ${Math.max(0, (voting.eligible_member_ids?.length || 0) - (voting.votes?.length || 0))} voto(s) restante(s)`}</p><VotingChart votes={voting.votes || []} />
                            </CardContent>
                            <CardFooter className="flex flex-wrap gap-2">
                              {voting.type === 'bill' && <Button type="button" variant="outline" size="sm" onClick={() => setDetailBillId(voting.related_id)}><Eye className="mr-2 h-4 w-4"/>Ver detalhes</Button>}
                              {votingOn === voting.id ? (
                                <Loader2 className="animate-spin" />
                              ) : !canVote ? (<p className="text-sm text-muted-foreground">{voting.tie_break_pending ? "Aguardando a Presidência da Casa desempatar." : "A Presidência da Casa vota apenas em caso de empate nesta matéria."}</p>) : userHasVoted ? (
                                <p className="text-sm text-muted-foreground">Seu voto já foi computado nesta sessão.</p>
                              ) : (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="border-green-500 bg-green-500/10 text-green-400 hover:bg-green-500/20"
                                    onClick={() => handleParliamentVote(voting.id, 'Aprovar')}
                                  >
                                    <Check className="mr-2 h-4 w-4" />
                                    {voting.tie_break_pending ? "Desempatar: aprovar" : "Aprovar"}
                                  </Button>
                                  <Button size="sm" variant="destructive" onClick={() => handleParliamentVote(voting.id, 'Rejeitar')}>
                                    <X className="mr-2 h-4 w-4" />
                                    {voting.tie_break_pending ? "Desempatar: rejeitar" : "Rejeitar"}
                                  </Button>
                                  <Button disabled={voting.tie_break_pending} size="sm" variant="secondary" onClick={() => handleParliamentVote(voting.id, 'Abster')}>
                                    <UserX className="mr-2 h-4 w-4" />
                                    Abster
                                  </Button>
                                </>
                              )}
                            </CardFooter>
                          </Card>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-10 text-center">
                      <Vote className="mx-auto h-12 w-12 text-muted-foreground" />
                      <h3 className="mt-4 text-lg font-semibold">Nenhuma votação em andamento</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Novas sessões aparecerão aqui assim que forem abertas na Casa.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="commissions" className="space-y-6">
              {!governanceSchemaReady ? <GovernanceMigrationAlert compact /> : null}

              <Card className="glass-effect border-white/10">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
                  <div>
                    <CardTitle>Comissões Parlamentares</CardTitle>
                    <CardDescription>
                      Gerencie comissões permanentes, temporárias, mistas, CPIs e CPMIs dentro das regras de cada Casa.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select value={commissionTypeFilter} onValueChange={setCommissionTypeFilter}>
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Tipo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os tipos</SelectItem>
                        {COMMISSION_TYPE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={commissionStatusFilter} onValueChange={setCommissionStatusFilter}>
                      <SelectTrigger className="w-[210px]">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os status</SelectItem>
                        {Object.entries(COMMISSION_STATUS_META).map(([value, meta]) => (
                          <SelectItem key={value} value={value}>
                            {meta.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button onClick={() => setIsCommissionDialogOpen(true)} disabled={!governanceSchemaReady}>
                      <PlusCircle className="mr-2 h-4 w-4" />
                      Nova Comissão
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {filteredCommissions.length ? (
                    filteredCommissions.map((commission) => {
                      const statusMeta = getCommissionStatusMeta(commission.status);
                      const hasReporter = Boolean(commission.reporter);
                      const currentUserHasSupported = (commission.supports || []).some(
                        (support) => support.member?.id === parliamentMember?.id
                      );

                      return (
                        <Card key={commission.id} className="border-white/10 bg-background/50">
                          <CardHeader>
                            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                              <div>
                                <div className="mb-3 flex flex-wrap items-center gap-2">
                                  <Badge variant="outline" className="border-white/10 bg-white/5 text-muted-foreground">
                                    {getCommissionTypeLabel(commission.type)}
                                  </Badge>
                                  <Badge variant="outline" className={statusMeta.className}>
                                    {statusMeta.label}
                                  </Badge>
                                  <Badge variant="outline" className="border-white/10 bg-white/5 text-muted-foreground">
                                    {getCommissionHouseSummary(commission)}
                                  </Badge>
                                </div>
                                <CardTitle>{commission.title}</CardTitle>
                                <CardDescription>{commission.summary}</CardDescription>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right">
                                <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Requerente</p>
                                <p className="mt-2 text-sm font-medium text-foreground">
                                  {commission.requester?.full_name || 'Parlamentar'}
                                </p>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                              <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Objetivo</p>
                              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{commission.purpose}</p>
                            </div>

                            {commission.supportStatusByHouse?.length ? (
                              <div className="grid gap-3 md:grid-cols-2">
                                {commission.supportStatusByHouse.map((item) => (
                                  <div key={item.house.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                                    <p className="text-sm font-medium text-foreground">{item.house.name}</p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                      Apoios: <span className="font-medium text-foreground">{item.signed}</span> de{' '}
                                      <span className="font-medium text-foreground">{item.required}</span> necessários
                                    </p>
                                  </div>
                                ))}
                              </div>
                            ) : null}

                            {commission.type === 'mixed' && (
                              <p className="text-sm text-muted-foreground">
                                Aprovações das Casas: {(commission.joint_approvals || []).length}/2. A comissão será composta por deputados e senadores.
                              </p>
                            )}
                            <div className="grid gap-4 md:grid-cols-3">
                              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                                <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Composição</p>
                                <p className="mt-2 text-sm text-foreground">{commission.members.length} integrante(s)</p>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                                <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Relatoria</p>
                                <p className="mt-2 text-sm text-foreground">
                                  {hasReporter ? commission.reporter?.profile?.full_name : 'Relator não designado'}
                                </p>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                                <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Relatório Final</p>
                                <p className="mt-2 text-sm text-foreground">
                                  {commission.final_report ? 'Protocolado' : 'Pendente'}
                                </p>
                              </div>
                            </div>

                            {commission.members.length ? (
                              <div className="flex flex-wrap gap-2">
                                {commission.members.slice(0, 6).map((item) => (
                                  <div
                                    key={`${commission.id}-${item.member_id}`}
                                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-foreground"
                                  >
                                    <Avatar className="h-6 w-6">
                                      <AvatarImage src={item.member?.profile?.avatar_url} />
                                      <AvatarFallback>{item.member?.profile?.full_name?.charAt(0) || 'P'}</AvatarFallback>
                                    </Avatar>
                                    <span>{item.member?.profile?.full_name || 'Parlamentar'}<PartyIdentity party={item.member?.party} className="ml-2 text-xs" /></span>
                                    <span className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
                                      {item.role}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : null}

                            {commission.final_report ? (
                              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                                <p className="text-xs uppercase tracking-[0.24em] text-emerald-200">Relatório final</p>
                                <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-emerald-50/90">
                                  {commission.final_report}
                                </p>
                              </div>
                            ) : null}
                          </CardContent>
                          <CardFooter className="flex flex-wrap gap-2">
                            {canManageGovernance && commission.type === 'mixed' && commission.status === 'pending_joint_approval' &&
                              !(commission.joint_approvals || []).some(approval => approval.house_id === house.id) ? (
                                <Button size="sm" onClick={() => runCommissionRpc(
                                  'approve_mixed_parliament_commission',
                                  { p_commission_id: commission.id, p_house_id: house.id },
                                  'Aprovação da Casa registrada',
                                  'A comissão mista só será instalada após a aprovação de ambas as Casas.'
                                )} disabled={commissionActionId === `approve_mixed_parliament_commission:${commission.id}`}>
                                  <Check className="mr-2 h-4 w-4" />Aprovar pela {house.name}
                                </Button>
                              ) : null}

                            {canParticipateInGovernance &&
                            isInquiryCommission(commission.type) &&
                            commission.status === 'collecting_support' &&
                            !currentUserHasSupported ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  runCommissionRpc(
                                    'sign_parliament_commission',
                                    { p_commission_id: commission.id },
                                    'Apoio registrado'
                                  )
                                }
                                disabled={commissionActionId === `sign_parliament_commission:${commission.id}`}
                              >
                                <ClipboardCheck className="mr-2 h-4 w-4" />
                                Apoiar requerimento
                              </Button>
                            ) : null}

                            {canManageGovernance &&
                            commission.type === 'temporary' &&
                            commission.status === 'pending_plenary' ? (
                              <Button
                                size="sm"
                                onClick={() =>
                                  runCommissionRpc(
                                    'open_temporary_commission_voting',
                                    { p_commission_id: commission.id },
                                    'Votação aberta'
                                  )
                                }
                                disabled={commissionActionId === `open_temporary_commission_voting:${commission.id}`}
                              >
                                <Vote className="mr-2 h-4 w-4" />
                                Abrir votação
                              </Button>
                            ) : null}

                            {canManageGovernance &&
                            commission.type === 'temporary' &&
                            commission.status === 'approved_pending_officialization' ? (
                              <Button
                                size="sm"
                                onClick={() =>
                                  runCommissionRpc(
                                    'officialize_parliament_commission',
                                    { p_commission_id: commission.id, p_reporter_member_id: null },
                                    'Comissão oficializada'
                                  )
                                }
                                disabled={commissionActionId === `officialize_parliament_commission:${commission.id}`}
                              >
                                <Flag className="mr-2 h-4 w-4" />
                                Oficializar
                              </Button>
                            ) : null}

                            {canManageGovernance && commission.status === 'active' ? (
                              <Button size="sm" variant="secondary" onClick={() => setManagedCommission(commission)}>
                                <UserPlus className="mr-2 h-4 w-4" />
                                Gerir membros
                              </Button>
                            ) : null}

                            {(canManageGovernance ||
                              (commission.reporter?.id && commission.reporter.id === parliamentMember?.id)) &&
                            commission.status === 'active' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReportCommission(commission);
                                  setCommissionReport(commission.final_report || '');
                                }}
                              >
                                <FileText className="mr-2 h-4 w-4" />
                                {commission.final_report ? 'Atualizar relatório' : 'Protocolar relatório'}
                              </Button>
                            ) : null}

                            {canManageGovernance && commission.status === 'active' ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  runCommissionRpc(
                                    'close_parliament_commission',
                                    { p_commission_id: commission.id },
                                    'Comissão encerrada'
                                  )
                                }
                                disabled={commissionActionId === `close_parliament_commission:${commission.id}`}
                              >
                                <BadgeCheck className="mr-2 h-4 w-4" />
                                Encerrar comissão
                              </Button>
                            ) : null}
                          </CardFooter>
                        </Card>
                      );
                    })
                  ) : (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Nenhuma comissão encontrada para o filtro atual.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="leadership" className="space-y-6">
              {!governanceSchemaReady ? <GovernanceMigrationAlert compact /> : null}

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {['president', 'vice_president'].map((position) => {
                  const activeTerm = leadershipByPosition[position];
                  const houseName = house?.name || 'Casa Legislativa';
                  const label = getLeadershipPositionLabel(houseName, position);

                  return (
                    <Card key={position} className="glass-effect border-white/10">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <CardTitle>{label}</CardTitle>
                            <CardDescription>
                              Mandato institucional com duração de {PARLIAMENT_MANDATE_DURATION_LABEL}.
                            </CardDescription>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            {position === 'president' ? <Crown className="h-5 w-5 text-yellow-400" /> : <Landmark className="h-5 w-5 text-sky-400" />}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        {activeTerm ? (
                          <div className="flex items-center gap-4">
                            <Avatar className="h-16 w-16">
                              <AvatarImage src={activeTerm.member?.profile?.avatar_url} />
                              <AvatarFallback>{activeTerm.member?.profile?.full_name?.charAt(0) || 'P'}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-lg font-semibold text-foreground">
                                {activeTerm.member?.profile?.full_name || 'Parlamentar'}
                              </p>
<PartyIdentity party={activeTerm.member?.party} className="text-sm" />
                              <p className="text-sm text-muted-foreground">
                                Mandato até {formatLocaleBR(new Date(`${activeTerm.term_end_date}T00:00:00`), 'toLocaleDateString', 'pt-BR')}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            Nenhum mandato ativo registrado para esta posição no momento.
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <Card className="glass-effect border-white/10">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
                  <div>
                    <CardTitle>Eleições Internas</CardTitle>
                    <CardDescription>
                      Abra eleições, registre candidaturas e apure a composição da mesa diretora.
                    </CardDescription>
                  </div>
                  <Button onClick={() => setIsLeadershipDialogOpen(true)} disabled={!governanceSchemaReady || (!canParticipateInGovernance && user?.role!=='Admin')}>
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Abrir eleição
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  {leadershipElections.length ? (
                    leadershipElections.map((election) => {
                      const nominating = internalElectionPhase(election,governanceClock)==='Candidaturas abertas';
                      const votingOpen=internalElectionPhase(election,governanceClock)==='Votação aberta';
                      const statusMeta = {label: internalElectionPhase(election,governanceClock),className:nominating?'text-cyan-300':'text-muted-foreground'};
                      const userVote = (election.votes || []).find((vote) => vote.voter_member_id === parliamentMember?.id);

                      return (
                        <Card key={election.id} data-election-id={election.id} className="border-white/10 bg-background/50">
                          <CardHeader>
                            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                              <div>
                                <div className="mb-3 flex flex-wrap items-center gap-2">
                                  <Badge variant="outline" className={statusMeta.className}>
                                    {statusMeta.label}
                                  </Badge>
                                  <Badge variant="outline" className="border-white/10 bg-white/5 text-muted-foreground">
                                    {getLeadershipPositionLabel(election.house?.name || house?.name, election.position)}
                                  </Badge>
                                </div>
                                <CardTitle>{election.title}</CardTitle>
                                <CardDescription>{election.description || 'Eleição interna em andamento.'}</CardDescription>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right">
                                <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Prazo</p>
                                <p className="mt-2 text-sm font-medium text-foreground">
                                  {nominating ? 'Candidaturas até ' : 'Votação até '}{formatLocaleBR(new Date(nominating ? election.nomination_end_at : election.end_at), 'toLocaleString', 'pt-BR')}
                                </p>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {election.candidates.length ? (
                              <div className="grid gap-4 md:grid-cols-2">
                                {election.candidates.map((candidate) => (
                                  <div key={candidate.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                                    <div className="flex items-start gap-3">
                                      <Avatar className="h-10 w-10">
                                        <AvatarImage src={candidate.member?.profile?.avatar_url} />
                                        <AvatarFallback>{candidate.member?.profile?.full_name?.charAt(0) || 'C'}</AvatarFallback>
                                      </Avatar>
                                      <div className="min-w-0 flex-1">
                                        <p className="font-medium text-foreground">
                                          {candidate.member?.profile?.full_name || 'Parlamentar'}
                                        </p>
<p className="text-xs text-muted-foreground">{house?.name?.includes("Senado")?"Senador":"Deputado"}</p><PartyIdentity party={candidate.member?.party} className="text-sm" />
                                        <p className="text-sm text-muted-foreground">{candidate.votes} voto(s)</p>
                                      </div>
                                    </div>
                                    {candidate.manifesto ? (
                                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                                        {candidate.manifesto}
                                      </p>
                                    ) : null}
                                    {votingOpen && canParticipateInGovernance && !userVote ? (
                                      <Button
                                        size="sm"
                                        className="mt-4 w-full"
                                        onClick={() => handleCastLeadershipVote(election.id, candidate.id)}
                                        disabled={leadershipActionId === `vote:${election.id}:${candidate.id}`}
                                      >
                                        <Vote className="mr-2 h-4 w-4" />
                                        Votar neste candidato
                                      </Button>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-muted-foreground">
                                Nenhuma candidatura registrada até o momento.
                              </p>
                            )}

                            {election.status !== 'open' && election.winner ? (
                              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                                <p className="text-xs uppercase tracking-[0.24em] text-emerald-200">Resultado</p>
                                <p className="mt-2 text-sm text-emerald-50">
                                  Eleito: {election.winner?.profile?.full_name || 'Parlamentar'}
                                </p>
<PartyIdentity party={election.winner?.party} className="text-sm" />
                              </div>
                            ) : null}
                          </CardContent>
                          <CardFooter className="flex flex-wrap gap-2">
                            {nominating && parliamentMember?.id ? (
                              <Button size="sm" variant="secondary" onClick={() => setNominationElection(election)}>
                                <UserPlus className="mr-2 h-4 w-4" />
                                Registrar candidatura
                              </Button>
                            ) : null}

                            {election.status === 'open' && userVote ? (
                              <p className="text-sm text-muted-foreground">Seu voto já foi registrado nesta eleição.</p>
                            ) : null}

                            {votingOpen && user?.role==='Admin' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCloseLeadershipElection(election.id)}
                                disabled={leadershipActionId === `close:${election.id}`}
                              >
                                <Crown className="mr-2 h-4 w-4" />
                                Encerrar eleição
                              </Button>
                            ) : null}
                          </CardFooter>
                        </Card>
                      );
                    })
                  ) : (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Nenhuma eleição interna registrada para esta Casa no momento.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="plebiscites">
              <Card className="glass-effect">
                <CardHeader>
                  <CardTitle>Solicitações de Plebiscito</CardTitle>
                  <CardDescription>
                    Analise e delibere sobre pedidos de consulta popular encaminhados à Casa.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {plebisciteRequests.length ? (
                    plebisciteRequests.map((request) => (
                      <Card key={request.id} className="bg-background/50">
                        <CardHeader>
                          <CardTitle>{request.title}</CardTitle>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={request.author?.avatar_url} />
                              <AvatarFallback>{request.author?.full_name?.charAt(0) || 'C'}</AvatarFallback>
                            </Avatar>
                            <CardDescription>Sugerido por {request.author?.full_name || 'Cidadão'}</CardDescription>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-muted-foreground">{request.description}</p>
                        </CardContent>
                        <CardFooter className="gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-green-500 bg-green-500/10 text-green-400 hover:bg-green-500/20"
                            onClick={() => handlePlebiscitesStatus(request.id, 'approve')}
                          >
                            <Check className="mr-2 h-4 w-4" />
                            Aprovar
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => handlePlebiscitesStatus(request.id, 'reject')}>
                            <X className="mr-2 h-4 w-4" />
                            Rejeitar
                          </Button>
                        </CardFooter>
                      </Card>
                    ))
                  ) : (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Nenhuma solicitação de plebiscito pendente.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="members">
              <Card className="glass-effect">
                <CardHeader>
                  <CardTitle>
                    Membros {house?.name?.toLowerCase().includes('senado') ? 'do Senado' : `da ${house?.name}`}
                  </CardTitle>
                  <CardDescription>
                    Mandatos parlamentares com duração constitucional de {PARLIAMENT_MANDATE_DURATION_LABEL}.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {members.length ? (
                    members.map((member) => (
                      <Card key={member.parliament_member_id} className="flex min-w-0 flex-col items-center gap-2 bg-background/30 p-4 text-center [overflow-wrap:anywhere]">
                        <Avatar className="mx-auto mb-4 h-20 w-20">
                          <AvatarImage src={member.avatar_url} />
                          <AvatarFallback>{member.full_name?.charAt(0) || 'P'}</AvatarFallback>
                        </Avatar>
                        <CardTitle className="w-full break-words text-lg leading-snug">{member.full_name}</CardTitle><ParliamentRoleBadges role={member.role}/>
                        {member.x_handle ? (
                          <Link to={`/services/x/profile/${member.x_handle}`} className="break-words text-sm text-primary hover:underline">
                            @{member.username || member.x_handle}
                          </Link>
                        ) : <p className="break-words text-sm text-muted-foreground">{member.username ? `@${member.username}` : 'Usuário não informado'}</p>}
                        <Badge variant="secondary" className="mt-3 inline-flex min-w-0 max-w-full items-center gap-2 whitespace-normal">
                            <PartyIdentity party={member.party} />
                          </Badge>
                        <p className="mt-auto pt-3 text-xs text-muted-foreground">
                          Encerramento registrado em{' '}
                          {member.term_end_date
                            ? formatLocaleBR(new Date(`${member.term_end_date}T00:00:00`), 'toLocaleDateString', 'pt-BR')
                            : 'data não informada'}
                        </p>
                      </Card>
                    ))
                  ) : (
                    <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
                      Nenhum parlamentar encontrado nesta Casa.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </motion.div>
        </Tabs>
      </div>

      <LegalMeasureStudio hideTrigger open={isProposeBillOpen} onOpenChange={setIsProposeBillOpen} houseId={house?.id} onCreated={() => fetchPanelData({quiet:true})} />

      <Dialog open={isCommissionDialogOpen} onOpenChange={setIsCommissionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Comissão</DialogTitle>
            <DialogDescription>
              Estruture uma comissão permanente, temporária, mista, CPI ou CPMI dentro do rito institucional das Casas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="commission-type">Tipo</Label>
              <Select
                value={commissionForm.type}
                onValueChange={(value) => setCommissionForm((current) => ({ ...current, type: value }))}
              >
                <SelectTrigger id="commission-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMMISSION_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-2 text-xs text-muted-foreground">
                {COMMISSION_TYPE_OPTIONS.find((option) => option.value === commissionForm.type)?.description}
              </p>
            </div>
            <div>
              <Label htmlFor="commission-title">Título</Label>
              <Input
                id="commission-title"
                value={commissionForm.title}
                onChange={(event) => setCommissionForm((current) => ({ ...current, title: event.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="commission-summary">Resumo</Label>
              <Textarea
                id="commission-summary"
                value={commissionForm.summary}
                onChange={(event) => setCommissionForm((current) => ({ ...current, summary: event.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="commission-purpose">Objetivo Institucional</Label>
              <Textarea
                id="commission-purpose"
                value={commissionForm.purpose}
                onChange={(event) => setCommissionForm((current) => ({ ...current, purpose: event.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCommissionDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateCommission} disabled={commissionActionId === 'create'}>
              {commissionActionId === 'create' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Registrar Comissão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(managedCommission)} onOpenChange={(open) => !open && setManagedCommission(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Composição da Comissão</DialogTitle>
            <DialogDescription>{managedCommission?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="grid gap-4 md:grid-cols-[1fr,180px,auto]">
              <div>
                <Label htmlFor="commission-member">Parlamentar</Label>
                <Select
                  value={commissionAssignment.memberId}
                  onValueChange={(value) => setCommissionAssignment((current) => ({ ...current, memberId: value }))}
                >
                  <SelectTrigger id="commission-member">
                    <SelectValue placeholder="Selecione um parlamentar" />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((member) => (
                      <SelectItem key={member.parliament_member_id} value={member.parliament_member_id}>
                        <UserSelectOption user={member} detail={<PartyIdentity party={member.party} />} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="commission-member-role">Função</Label>
                <Select
                  value={commissionAssignment.role}
                  onValueChange={(value) => setCommissionAssignment((current) => ({ ...current, role: value }))}
                >
                  <SelectTrigger id="commission-member-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Membro</SelectItem>
                    <SelectItem value="chair">Presidência</SelectItem>
                    <SelectItem value="vice_chair">Vice-Presidência</SelectItem>
                    <SelectItem value="secretary">Secretaria</SelectItem>
                    <SelectItem value="reporter">Relatoria</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <Button onClick={handleAssignCommissionMember} disabled={!commissionAssignment.memberId}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Atribuir
                </Button>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              {managedCommission?.members?.length ? (
                managedCommission.members.map((item) => (
                  <div
                    key={`${managedCommission.id}-${item.member_id}`}
                    className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={item.member?.profile?.avatar_url} />
                        <AvatarFallback>{item.member?.profile?.full_name?.charAt(0) || 'P'}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-foreground">{item.member?.profile?.full_name || 'Parlamentar'}</p>
<PartyIdentity party={item.member?.party} className="text-sm" />
                        <p className="text-sm text-muted-foreground">{item.role}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        runCommissionRpc(
                          'remove_parliament_commission_member',
                          {
                            p_commission_id: managedCommission.id,
                            p_member_id: item.member_id,
                          },
                          'Composição atualizada',
                          'O membro foi removido da comissão.'
                        )
                      }
                    >
                      <UserX className="mr-2 h-4 w-4" />
                      Remover
                    </Button>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum integrante atribuído até o momento.</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reportCommission)} onOpenChange={(open) => !open && setReportCommission(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Relatório Final</DialogTitle>
            <DialogDescription>{reportCommission?.title}</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="commission-report">Conteúdo do Relatório</Label>
            <Textarea
              id="commission-report"
              rows={12}
              value={commissionReport}
              onChange={(event) => setCommissionReport(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportCommission(null)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitCommissionReport}>
              <FileText className="mr-2 h-4 w-4" />
              Protocolar Relatório
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(vetoTarget)} onOpenChange={open=>{if(!open&&!vetoSaving)setVetoTarget(null);}}>
        <DialogContent><DialogHeader><DialogTitle>Propor derrubada de veto presidencial</DialogTitle>
          <DialogDescription>{vetoTarget?.title}. A proposta passa por deliberação nas duas Casas.</DialogDescription>
        </DialogHeader>
        <Textarea aria-label="Fundamentação da derrubada do veto" value={vetoReason}
          onChange={e=>setVetoReason(e.target.value)} placeholder="Fundamentação legislativa (mínimo 40 caracteres)" />
        <Button onClick={()=>void handleVetoOverride()} disabled={vetoSaving||vetoReason.trim().length<40}>
          {vetoSaving?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Gavel className="mr-2 h-4 w-4"/>}
          Protocolar proposta de derrubada
        </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={isLeadershipDialogOpen} onOpenChange={setIsLeadershipDialogOpen}>
        <DialogContent>
          <DialogHeader className="sm:text-center">
            <DialogTitle>Abrir Eleição Interna</DialogTitle>
            <DialogDescription>
              Defina o calendário em horário de Brasília. Candidaturas, votação e apuração seguem os períodos informados automaticamente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="leadership-position">Cargo em disputa</Label>
              <Select
                value={leadershipElectionForm.position}
                onValueChange={(value) => setLeadershipElectionForm((current) => ({ ...current, position: value }))}
              >
                <SelectTrigger id="leadership-position">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="president">Presidente da Casa</SelectItem>
                  <SelectItem value="vice_president">Vice-Presidente da Casa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {[['start_at','Início das candidaturas'],['nomination_end_at','Fim das candidaturas'],['voting_start_at','Início da votação'],['end_at','Fim da votação']].map(([key,label])=><div key={key}><Label htmlFor={`leadership-${key}`}>{label} (Brasília)</Label><Input id={`leadership-${key}`} type="datetime-local" value={leadershipElectionForm[key]} onChange={event=>setLeadershipElectionForm(current=>({...current,[key]:event.target.value}))}/></div>)}
          </div>
          <DialogFooter className="gap-2 sm:justify-center">
            <Button variant="outline" onClick={() => setIsLeadershipDialogOpen(false)}>
              <X className="mr-2 h-4 w-4"/>Cancelar
            </Button>
            <Button onClick={handleCreateLeadershipElection} disabled={leadershipActionId === 'create-election'}>
              {leadershipActionId === 'create-election' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Vote className="mr-2 h-4 w-4"/>}
              Abrir Eleição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(nominationElection)} onOpenChange={(open) => !open && setNominationElection(null)}>
        <DialogContent>
          <DialogHeader className="sm:text-center">
            <DialogTitle>Registrar Candidatura</DialogTitle>
            <DialogDescription>{nominationElection?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex flex-col items-center gap-2 text-center"><Avatar className="h-16 w-16"><AvatarImage src={user?.avatar_url}/><AvatarFallback>{user?.full_name?.[0]}</AvatarFallback></Avatar><p className="font-semibold">{user?.full_name}</p><p>{user?.role}</p><PartyIdentity party={members.find(member=>member.user_id===user?.id)?.party}/></div>
            <div>
              <Label htmlFor="candidate-manifesto">Manifesto (opcional)</Label>
              <Textarea
                id="candidate-manifesto" placeholder="Apresente aos seus colegas por que deseja ocupar esta função."
                rows={8}
                value={nominationForm.manifesto}
                onChange={(event) => setNominationForm((current) => ({ ...current, manifesto: event.target.value }))}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-center">
            <Button variant="outline" onClick={() => setNominationElection(null)}>
              <X className="mr-2 h-4 w-4"/>Cancelar
            </Button>
            <Button onClick={handleNominateCandidate} disabled={leadershipActionId.startsWith('nominate')}>
              {leadershipActionId.startsWith('nominate') ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Vote className="mr-2 h-4 w-4"/>}
              Registrar Candidatura
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ParliamentPanel;
