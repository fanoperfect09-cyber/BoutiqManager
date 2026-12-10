import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { createEbook } from './actions';
export const dynamic='force-dynamic';
export default async function EbooksPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';const s=await requireSession();
 const [{data,error},ent]=await Promise.all([
  s.supabase.from('ebooks').select('id,title,author,language,updated_at').eq('workspace_id',s.workspaceId).order('updated_at',{ascending:false}),
  getEntitlements(s.workspaceId)
 ]);
 if(error)throw error;
 const allowed=ent.plan!=='starter';
 return <div className="mx-auto max-w-5xl space-y-5"><header><h1 className="text-2xl font-semibold">Ebook Creator Pro</h1><p className="mt-1 text-sm text-ink-muted">{en?'Write, structure and export your digital books.':'Rédigez, structurez et exportez vos livres numériques.'}</p></header>
 {!allowed&&<div className="rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm">{en?'Ebook Creator Pro is included in Pro and Business plans.':'Ebook Creator Pro est inclus dans les offres Pro et Business.'}</div>}
 <section className="card p-5"><h2 className="font-semibold">{en?'Create a new ebook':'Créer un ebook'}</h2><form action={createEbook} className="mt-3 grid gap-3 sm:grid-cols-3"><input className="input sm:col-span-2" name="title" required placeholder={en?'Book title':'Titre du livre'}/><input className="input" name="author" placeholder={en?'Author':'Auteur'}/><button disabled={!allowed} className="btn-primary sm:col-span-3 disabled:opacity-40">{en?'Create ebook':'Créer le livre'}</button></form></section>
 <section className="card overflow-hidden">{!data?.length?<p className="p-6 text-sm text-ink-muted">{en?'No ebook yet.':'Aucun ebook pour le moment.'}</p>:<div className="divide-y divide-canvas-line">{data.map((b:any)=><a key={b.id} href={`/${locale}/app/ebooks/${b.id}`} className="flex items-center justify-between p-4 hover:bg-canvas"><div><p className="font-semibold">{b.title}</p><p className="text-xs text-ink-muted">{b.author||'—'} · {b.language.toUpperCase()}</p></div><span className="text-sm underline">{en?'Open editor':'Ouvrir l’éditeur'}</span></a>)}</div>}</section></div>;
}
