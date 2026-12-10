import { requireSession } from '@/lib/auth/session';
export const dynamic='force-dynamic';
export default async function ReviewsPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';const s=await requireSession();
 const {data,error}=await s.supabase.from('reviews').select('id,rating,author,body,created_at,stores(name)').eq('workspace_id',s.workspaceId).order('created_at',{ascending:false}).limit(200);
 if(error)throw error;
 return <div className="mx-auto max-w-5xl space-y-5"><header><h1 className="text-2xl font-semibold">{en?'Reviews':'Avis clients'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Reviews available from connected platforms.':'Avis disponibles depuis les plateformes connectées.'}</p></header>
 <section className="card overflow-hidden">{!data?.length?<p className="p-6 text-sm text-ink-muted">{en?'No review data available. Chariow does not expose individual reviews in its documented API.':'Aucun avis disponible. L’API Chariow documentée ne fournit pas les avis individuels.'}</p>:<div className="divide-y divide-canvas-line">{data.map((r:any)=><article key={r.id} className="p-5"><div className="flex items-center justify-between gap-3"><p className="font-semibold">{r.author|| (en?'Customer':'Client')}</p><span className="text-sm">{r.rating??'—'} / 5</span></div><p className="mt-2 text-sm">{r.body||'—'}</p><p className="mt-2 text-xs text-ink-muted">{r.stores?.name||'—'} · {new Date(r.created_at).toLocaleDateString(en?'en':'fr')}</p></article>)}</div>}</section></div>;
}
