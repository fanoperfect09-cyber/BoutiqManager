import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { connectChariow,syncChariow,syncShopify,disconnectStore } from './actions';
export const dynamic='force-dynamic';
export default async function StoresPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';const s=await requireSession();
 const [{data:stores,error},ent]=await Promise.all([
  s.supabase.from('stores').select('id,name,platform,status,last_sync_at,last_error,products_count,orders_count').eq('workspace_id',s.workspaceId).order('created_at',{ascending:false}),
  getEntitlements(s.workspaceId)
 ]);
 if(error)throw error;
 return <div className="mx-auto max-w-6xl space-y-6">
  <header><h1 className="text-2xl font-semibold">{en?'My stores':'Mes boutiques'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Connect Chariow and Shopify, then synchronize your catalogue and sales.':'Connectez Chariow et Shopify, puis synchronisez votre catalogue et vos ventes.'}</p></header>
  <section className="card p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Chariow</h2><span className="text-xs text-ink-muted">{stores?.length??0}/{ent.limits.stores<0?'∞':ent.limits.stores}</span></div>
   <form action={connectChariow} className="mt-4 flex flex-col gap-3 sm:flex-row"><input className="input min-w-0 flex-1" name="apiKey" type="password" autoComplete="off" placeholder="sk_..." required/><button className="btn-primary" type="submit">{en?'Connect store':'Connecter la boutique'}</button></form>
   <p className="mt-2 text-xs text-ink-muted">{en?'Create an API key in Chariow with store.read, products.read, sales.read, customers.read and discounts.read scopes.':'Créez une clé API Chariow avec les permissions store.read, products.read, sales.read, customers.read et discounts.read.'}</p>
  </section>
  <section className="card overflow-hidden"><div className="border-b border-canvas-line px-5 py-4 font-semibold">{en?'Connected stores':'Boutiques enregistrées'}</div>
   {!stores?.length?<p className="p-6 text-sm text-ink-muted">{en?'No store connected.':'Aucune boutique connectée.'}</p>:<div className="divide-y divide-canvas-line">{stores.map((st:any)=><div key={st.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{st.name}</p><p className="text-xs text-ink-muted">{st.platform} · {st.status} · {st.products_count} {en?'products':'produits'} · {st.orders_count} {en?'orders':'commandes'}</p>{st.last_sync_at&&<p className="text-xs text-ink-muted">{en?'Last sync':'Dernière synchro'} : {new Date(st.last_sync_at).toLocaleString(en?'en':'fr')}</p>}{st.last_error&&<p className="text-xs text-danger">{st.last_error}</p>}</div><div className="flex gap-2">{st.platform==='shopify'&&<form action={syncShopify}><input type="hidden" name="storeId" value={st.id}/><button className="btn-ghost" type="submit">{en?'Synchronize':'Synchroniser'}</button></form>}{st.platform==='chariow'&&<form action={syncChariow}><input type="hidden" name="storeId" value={st.id}/><button className="btn-ghost" type="submit">{en?'Synchronize':'Synchroniser'}</button></form>}<form action={disconnectStore}><input type="hidden" name="storeId" value={st.id}/><button className="text-sm text-danger underline" type="submit">{en?'Disconnect':'Déconnecter'}</button></form></div></div>)}</div>}
  </section>
  <section className="card p-5"><h2 className="font-semibold">Shopify</h2><p className="mt-2 text-sm text-ink-muted">{en?'Install your Shopify app from the Dev Dashboard, then enter your myshopify.com domain.':'Installez votre application Shopify depuis le Dev Dashboard, puis saisissez le domaine myshopify.com.'}</p><form action="/api/integrations/shopify/install" method="get" className="mt-3 flex flex-col gap-3 sm:flex-row"><input className="input flex-1" name="shop" placeholder="ma-boutique.myshopify.com" required/><button className="btn-primary" type="submit">{en?'Connect Shopify':'Connecter Shopify'}</button></form></section>
 </div>;
}
