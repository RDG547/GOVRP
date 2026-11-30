import React from 'react';
import {Link,useLocation} from 'react-router-dom';
import {FlaskConical} from 'lucide-react';
import {useAuth} from '@/contexts/AuthContext';
import {Popover,PopoverTrigger,PopoverContent} from '@/components/ui/popover';
const owners=[['/president','Presidente'],['/parliament','Deputados e Senadores'],['/police','Polícia'],['/justice','Polícia, Ministério Público e Justiça'],['/penal','Sistema prisional'],['/armed','Forças Armadas'],['/agies','Inteligência'],['/entrepreneur','Empresários'],['/companies','Proprietários e gestores'],['/bank','Cidadãos e gestão bancária']];
export default function AdminDevelopmentBanner({stacked=false}){
 const {user}=useAuth(),{pathname}=useLocation();
 if(!user?.is_platform_admin||!user.admin_development||user.admin_development.mode==='normal')return null;
 const owner=owners.find(([path])=>pathname.includes(path))?.[1];
 const mode=user.admin_development.mode==='simulate'?'Simulando '+user.role:'Acesso Total';
 return <div className={stacked ? 'pointer-events-auto shrink-0' : 'fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-3 z-40 md:bottom-5 md:right-5'}>
  <Popover><PopoverTrigger asChild><button type="button" title={mode} aria-label={'Modo de desenvolvimento: '+mode} className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-500/50 bg-background/95 text-amber-400 shadow-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><FlaskConical className="h-4 w-4" aria-hidden="true"/></button></PopoverTrigger>
  <PopoverContent side="top" align="end" className="w-72 max-w-[calc(100vw-1.5rem)] space-y-2 text-sm"><p className="font-semibold">{mode}</p><p>{user.is_admin_preview?'Pré-visualização: ações reais bloqueadas':'Execução real: ações auditadas'}</p><p>Cargo real: {user.canonical_role}.{owner&&' Normalmente disponível para: '+owner+'.'}</p><Link className="inline-block font-medium text-primary underline" to="/admin-dashboard/development">Alterar modo de visualização</Link></PopoverContent></Popover>
 </div>;
}
