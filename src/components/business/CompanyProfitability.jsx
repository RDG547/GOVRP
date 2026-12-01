import React from 'react';
import { companyMoney as money } from '@/lib/companyEconomy';

const fmt = value => value == null || !Number.isFinite(Number(value)) ? 'Sem dados' : money(Number(value));
const qty = value => value == null || !Number.isFinite(Number(value)) ? 'Sem dados' : Number(value).toLocaleString('pt-BR',{maximumFractionDigits:3});
const resultColor = value => value == null ? 'text-muted-foreground' : Number(value)<0 ? 'text-red-500' : Number(value)>0 ? 'text-emerald-600 dark:text-emerald-400' : '';
const dayLabel = value => typeof value==='string' ? value.split('-').reverse().join('/') : '—';

export default function CompanyProfitability({ diagnostic: d, compact=false }) {
 if (!d) return null;
 const rows=Array.isArray(d.daily)?d.daily:[];
 const today=rows[0];
 const cards=[['Receita registrada hoje',today?.revenue],['Despesas reconhecidas hoje',today?.expenses],['Resultado contábil hoje',today?.net_result,true],['Tributos registrados hoje',today?.taxes]];
 const projection=[['Receita média diária sem compras do Mercado Nacional',d.forecast_daily_revenue],['Custos diários estimados',d.forecast_daily_cost],['Resultado líquido diário projetado',d.forecast_daily_net,true],['Resultado líquido em 7 dias',d.forecast_weekly_net,true]];
 const warningText={payroll_debt_uncovered:'O caixa não cobre as obrigações salariais acumuladas.',insufficient_weekly_reserve:'Reserva de caixa insuficiente para uma semana e obrigações anteriores.',below_reference_staff:'A equipe está abaixo da referência técnica, mas pode produzir parcialmente.',diminishing_staff_returns:'Novas contratações podem apresentar retornos decrescentes.',recent_ledger_loss:'Há prejuízo nos registros recentes.',low_observed_demand:'Vendas observadas baixas em relação à capacidade.',input_shortage_at_capacity:'Insumos insuficientes para operar na capacidade atual.'};
 return <section aria-label="Rentabilidade e indicadores diários" className="space-y-4 rounded-xl border p-3 sm:p-4">
  <header><h3 className="font-semibold">Rentabilidade e indicadores diários</h3><p className="text-xs text-muted-foreground">Dados contabilizados por dia real (horário de Brasília). O dia atual é parcial; o balanço oficial continua semanal.</p></header>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
   {cards.map(([label,value,signed])=><div key={label} className="min-w-0 rounded-lg bg-secondary p-3"><p className="text-xs text-muted-foreground">{label}</p><p className={'break-words text-base font-semibold '+(signed?resultColor(value):'')}>{fmt(value)}</p></div>)}
  </div>
  <div className="rounded-lg border p-3 space-y-2">
   <h4 className="text-sm font-semibold">Equipe e capacidade de venda</h4>
   <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-sm">
    <div><dt className="text-muted-foreground">Equipe atual</dt><dd className="font-medium">{qty(d.active_staff)}</dd></div>
    <div><dt className="text-muted-foreground">Referência técnica</dt><dd className="font-medium">{qty(d.reference_staff)}</dd></div>
    <div><dt className="text-muted-foreground">Equipe estimada para vendas e contratos</dt><dd className="font-medium">{qty(d.demand_capacity_staff)}</dd></div>
    <div><dt className="text-muted-foreground">Capacidade diária</dt><dd className="font-medium">{qty(d.daily_capacity)}</dd></div>
    <div><dt className="text-muted-foreground">Vendas observadas por dia</dt><dd className="font-medium">{qty(d.observed_daily_units)}</dd></div>
    <div><dt className="text-muted-foreground">Fornecimento contratado por dia</dt><dd className="font-medium">{qty(d.contracted_daily_units)}</dd></div>
   </dl>
   {d.capacity_utilization_estimate!=null&&<div><p className="text-xs text-muted-foreground">Utilização comercial estimada: {qty(d.capacity_utilization_estimate)}%</p><div role="progressbar" aria-label="Utilização comercial estimada" aria-valuenow={Number(d.capacity_utilization_estimate)} aria-valuemin={0} aria-valuemax={100} className="h-2 rounded-full bg-secondary overflow-hidden"><div className="h-full rounded-full bg-emerald-600" style={{width:Math.min(100,Math.max(0,Number(d.capacity_utilization_estimate)))+'%'}}/></div></div>}
   <p className="text-xs text-muted-foreground">Estimativa de capacidade, não obrigação de contratar ou demitir. Considere caixa, vendas, insumos e salários.</p>
   <div className="grid grid-cols-2 gap-2 text-sm"><div><span className="text-muted-foreground">Folha semanal</span><p className="font-medium">{fmt(d.weekly_payroll)}</p></div><div><span className="text-muted-foreground">Reserva financeira recomendada</span><p className="font-medium">{fmt(d.minimum_cash_reserve)}</p></div></div>
   {Array.isArray(d.warnings)&&d.warnings.length>0&&<ul className="list-disc pl-5 text-xs space-y-1 text-muted-foreground">{d.warnings.filter(w=>warningText[w]).map(w=><li key={w}>{warningText[w]}</li>)}</ul>}
  </div>
  {!compact&&<>
  <div className="rounded-lg border p-3 space-y-3"><h4 className="font-semibold text-sm">Projeções financeiras</h4>
   <p className="text-xs text-muted-foreground">Base: até sete dias completos de histórico, folha atual, insumos conhecidos e regras tributárias vigentes. Não inclui compras futuras garantidas pelo governo nem prevê todos os eventos extraordinários.</p>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{projection.map(([label,value,signed])=><div key={label} className="rounded-md bg-secondary p-2 min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className={'font-semibold break-words '+(signed?resultColor(value):'')}>{fmt(value)}</p></div>)}</div>
   {d.days_observed<3&&<p className="text-xs text-muted-foreground">Histórico inferior a três dias completos. Projeções aguardam dados suficientes.</p>}
   <div className="grid grid-cols-2 gap-2 text-sm"><div><p className="text-muted-foreground">Preço atual do recurso</p><strong>{fmt(d.current_unit_price)}</strong></div><div><p className="text-muted-foreground">Preço de equilíbrio estimado</p><strong>{fmt(d.break_even_unit_price)}</strong></div></div>
   <p className="text-xs text-muted-foreground">Preço de equilíbrio é uma referência para cobrir custos no volume observado, não uma garantia de venda. Preços continuam sob controle do empresário.</p>
  </div>
  <div className="space-y-2"><h4 className="font-semibold text-sm">Histórico diário · até 14 dias</h4>
   <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b text-xs text-muted-foreground">{['Dia','Receita','Despesas','Resultado','Produção','Vendas','Aportes','Compra de insumos','Salários pagos'].map(l=><th key={l} scope="col" className="whitespace-nowrap p-2">{l}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.date} className="border-b"><th scope="row" className="whitespace-nowrap p-2 font-normal">{dayLabel(row.date)}{row.partial_day?' (parcial)':''}</th><td className="p-2 whitespace-nowrap">{fmt(row.revenue)}</td><td className="p-2 whitespace-nowrap">{fmt(row.expenses)}</td><td className={'p-2 whitespace-nowrap font-medium '+resultColor(row.net_result)}>{fmt(row.net_result)}</td><td className="p-2 whitespace-nowrap">{qty(row.production)}</td><td className="p-2 whitespace-nowrap">{qty(row.sold)}</td><td className="p-2 whitespace-nowrap">{fmt(row.capital)}</td><td className="p-2 whitespace-nowrap">{fmt(row.inventory_purchases)}</td><td className="p-2 whitespace-nowrap">{fmt(row.payroll_paid)}</td></tr>)}</tbody></table></div>
   <p className="text-xs text-muted-foreground">Aportes não são receita. Compra de insumos e pagamento de salários aparecem separadamente como movimentações de caixa, para não contabilizar novamente custos já reconhecidos.</p>
  </div>
  </>}
 </section>;
}
