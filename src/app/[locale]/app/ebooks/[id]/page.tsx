import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { addChapter,updateEbookMeta } from '../actions';
import EbookEditor from './EbookEditor';
export const dynamic='force-dynamic';
export default async function EbookPage({params}:{params:Promise<{locale:string,id:string}>}){
 const {locale,id}=await params;const en=locale==='en';const s=await requireSession();
 const [{data:book,error},{data:chapters,error:chapErr}]=await Promise.all([
  s.supabase.from('ebooks').select('id,title,author,description').eq('id',id).eq('workspace_id',s.workspaceId).maybeSingle(),
  s.supabase.from('ebook_chapters').select('id,title,position,content').eq('ebook_id',id).eq('workspace_id',s.workspaceId).order('position')
 ]);
 if(error||chapErr||!book)notFound();
 return <div className="mx-auto max-w-5xl space-y-5">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><a href={`/${locale}/app/ebooks`} className="text-sm underline">{en?'← Ebook library':'← Bibliothèque ebooks'}</a><h1 className="mt-2 text-2xl font-semibold">{book.title}</h1></div><a className="btn-ghost" href={`/api/ebooks/${id}/export?locale=${locale}`}>{en?'Export PDF':'Exporter en PDF'}</a></div>
  <form action={updateEbookMeta} className="card grid gap-3 p-4 sm:grid-cols-2"><input type="hidden" name="ebookId" value={id}/><label className="text-xs text-ink-muted">{en?'Book title':'Titre du livre'}<input className="input mt-1" name="title" defaultValue={book.title}/></label><label className="text-xs text-ink-muted">{en?'Author':'Auteur'}<input className="input mt-1" name="author" defaultValue={book.author??''}/></label><label className="text-xs text-ink-muted sm:col-span-2">{en?'Description':'Description'}<textarea className="input mt-1" rows={2} name="description" defaultValue={book.description??''}/></label><button className="btn-ghost sm:col-span-2">{en?'Save book details':'Enregistrer les informations'}</button></form>
  <section className="card p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{en?'Chapters':'Chapitres'}</h2><form action={addChapter}><input type="hidden" name="ebookId" value={id}/><button className="btn-ghost" type="submit">+ {en?'Add chapter':'Ajouter un chapitre'}</button></form></div>
   {!chapters?.length?<p className="text-sm text-ink-muted">{en?'No chapter.':'Aucun chapitre.'}</p>:<div className="space-y-6">{chapters.map((c:any)=><article key={c.id} className="border-t border-canvas-line pt-5"><EbookEditor chapter={c} locale={locale}/></article>)}</div>}
  </section>
 </div>;
}
