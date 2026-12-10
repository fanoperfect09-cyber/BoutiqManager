import { requirePlatformAdmin } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
export const dynamic='force-dynamic';
export default async function AdminPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';await requirePlatformAdmin();const admin=createAdminClient();
 const [users,workspaces,stores,payments,unmatched,errors]=await Promise.all([
  admin.from('profiles').select('id,email,full_name,created_at,suspended_at', {count:'exact'}).order('created_at',{ascending:false}).limit(50),
  admin.from('workspaces').select('id',{count:'exact',head:true}),
  admin.from('stores').select('id',{count:'exact',head:true}),
  admin.from('payments').select('id',{count:'exact',head:true}),
  admin.from('payments').select('id,provider_sale_id,buyer_email,plan,amount,currency,status,created_at').eq('reconciliation','unmatched').order('created_at',{ascending:false}).limit(50),
  admin.from('error_logs').select('id,scope,message,created_at').order('created_at',{ascending:false}).limit(20)
 ]);
 return <div className="mx-auto max-w-6xl space-y-6"><header><h1 className="text-2xl font-semibold">{en?'Platform administration':'Administration plateforme'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Restricted platform operations dashboard.':'Tableau de bord réservé à l’administration de la plateforme.'}</p></header>
 <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[[en?'Users':'Utilisateurs',users.count],[en?'Workspaces':'Espaces',workspaces.count],[en?'Connected stores':'Boutiques',stores.count],[en?'Payments':'Paiements',payments.count]].map(([label,value])=><article key={String(label)} className="card p-5"><p className="text-sm text-ink-muted">{label}</p><p className="mt-2 text-2xl font-semibold">{value??'—'}</p></article>)}</section>
 <section className="card overflow-hidden"><div className="border-b border-canvas-line p-4 font-semibold">{en?'Unmatched payments':'Paiements non rapprochés'}</div>{!unmatched.data?.length?<p className="p-5 text-sm text-ink-muted">{en?'No unmatched payment.':'Aucun paiement non rapproché.'}</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-canvas"><tr>{['Email','Plan',en?'Amount':'Montant','Sale ID',en?'Date':'Date'].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-canvas-line">{unmatched.data.map((p:any)=><tr key={p.id}><td className="px-4 py-3">{p.buyer_email||'—'}</td><td className="px-4 py-3">{p.plan||'—'}</td><td className="px-4 py-3">{p.amount??'—'} {p.currency||''}</td><td className="px-4 py-3">{p.provider_sale_id}</td><td className="px-4 py-3">{new Date(p.created_at).toLocaleDateString(en?'en':'fr')}</td></tr>)}</tbody></table></div>}</section>
 <section className="card overflow-hidden"><div className="border-b border-canvas-line p-4 font-semibold">{en?'Recent errors':'Erreurs récentes'}</div>{!errors.data?.length?<p className="p-5 text-sm text-ink-muted">{en?'No recent error.':'Aucune erreur récente.'}</p>:<div className="divide-y divide-canvas-line">{errors.data.map((e:any)=><div key={e.id} className="p-4"><p className="text-sm font-medium">{e.scope}</p><p className="mt-1 text-sm text-ink-muted">{e.message}</p><p className="mt-1 text-xs text-ink-muted">{new Date(e.created_at).toLocaleString(en?'en':'fr')}</p></div>)}</div>}</section>
 <section className="card overflow-hidden"><div className="border-b border-canvas-line p-4 font-semibold">{en?'Latest users':'Derniers utilisateurs'}</div><div className="divide-y divide-canvas-line">{(users.data??[]).map((u:any)=><div key={u.id} className="flex flex-wrap justify-between gap-2 p-4"><div><p className="font-medium">{u.full_name||u.email}</p><p className="text-xs text-ink-muted">{u.email}</p></div><span className="text-xs text-ink-muted">{u.suspended_at?(en?'Suspended':'Suspendu'):(en?'Active':'Actif')}</span></div>)}</div></section>
 </div>;
}
