import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { createProduct, updateProduct, archiveProduct } from './actions';

export const dynamic = 'force-dynamic';
export default async function ProductsPage({params}:{params:Promise<{locale:string}>}) {
  const {locale}=await params; const en=locale==='en';
  const s=await requireSession();
  const [{data:products,error},ent]=await Promise.all([
    s.supabase.from('products').select('id,name,type,description,price,currency,status,updated_at').eq('workspace_id',s.workspaceId).order('updated_at',{ascending:false}).limit(200),
    getEntitlements(s.workspaceId)
  ]);
  if(error) throw error;
  const money=(p:any)=>new Intl.NumberFormat(en?'en':'fr',{style:'currency',currency:p.currency||'EUR'}).format(Number(p.price||0));
  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold">{en?'Products':'Produits'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Manage your digital product catalogue.':'Gérez votre catalogue de produits numériques.'}</p></div><p className="text-sm text-ink-muted">{products?.length??0} / {ent.limits.products<0?'∞':ent.limits.products}</p></header>
    <section className="card p-5"><h2 className="font-semibold">{en?'Add a product':'Ajouter un produit'}</h2><form action={createProduct} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input className="input" name="name" required maxLength={160} placeholder={en?'Product name':'Nom du produit'}/>
      <select className="input" name="type"><option value="other">{en?'Other':'Autre'}</option><option value="ebook_pdf">Ebook PDF</option><option value="video_course">{en?'Video course':'Formation vidéo'}</option><option value="audio_course">{en?'Audio course':'Formation audio'}</option><option value="template">{en?'Template':'Modèle'}</option><option value="word_doc">Word</option><option value="excel_file">Excel</option><option value="file_pack">{en?'File pack':'Pack de fichiers'}</option><option value="drive_link">Drive link</option></select>
      <input className="input" name="price" type="number" min="0" step="0.01" defaultValue="0" required/>
      <select className="input" name="currency"><option>EUR</option><option>XOF</option><option>USD</option><option>GBP</option><option>NGN</option><option>GHS</option></select>
      <textarea className="input sm:col-span-2 lg:col-span-4" name="description" rows={2} placeholder={en?'Description':'Description'}/>
      <button className="btn-primary sm:col-span-2 lg:col-span-4" type="submit">{en?'Create draft':'Créer le brouillon'}</button>
    </form></section>
    <section className="card overflow-hidden"><div className="border-b border-canvas-line px-5 py-4 font-semibold">{en?'Your products':'Vos produits'}</div>
      {!products?.length?<p className="p-6 text-sm text-ink-muted">{en?'No products yet. Create your first draft above.':'Aucun produit pour le moment. Créez votre premier brouillon ci-dessus.'}</p>:
      <div className="divide-y divide-canvas-line">{products.map((p:any)=><div key={p.id} className="grid gap-3 p-4 md:grid-cols-[1fr_auto] md:items-center">
        <form action={updateProduct} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input type="hidden" name="id" value={p.id}/><input className="input" name="name" defaultValue={p.name} required/>
          <input className="input" name="price" type="number" min="0" step="0.01" defaultValue={p.price}/>
          <select className="input" name="currency" defaultValue={p.currency}><option>EUR</option><option>XOF</option><option>USD</option><option>GBP</option><option>NGN</option><option>GHS</option></select>
          <select className="input" name="status" defaultValue={p.status}><option value="draft">{en?'Draft':'Brouillon'}</option><option value="published">{en?'Published':'Publié'}</option><option value="archived">{en?'Archived':'Archivé'}</option></select>
          <button className="btn-ghost" type="submit">{en?'Save':'Enregistrer'}</button>
          <textarea className="input sm:col-span-2 lg:col-span-5" name="description" rows={1} placeholder={en?'Description':'Description'} defaultValue={p.description??""}/>
        </form>
        <div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{money(p)}</span><a className="underline" href={`/${locale}/app/products/${p.id}`}>{en?'Delivery':'Livraison'}</a><form action={archiveProduct}><input type="hidden" name="id" value={p.id}/><button className="text-danger underline" type="submit">{en?'Archive':'Archiver'}</button></form></div>
      </div>)}</div>}
    </section>
  </div>;
}
