import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { uploadFile,deleteFile,downloadFile } from './actions';
export const dynamic='force-dynamic';
export default async function FilesPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';const s=await requireSession();
 const [{data,error},ent]=await Promise.all([
  s.supabase.from('files').select('id,name,mime_type,size_bytes,storage_path,created_at').eq('workspace_id',s.workspaceId).order('created_at',{ascending:false}).limit(200),
  getEntitlements(s.workspaceId)
 ]);
 if(error)throw error;
 const used=ent.usage.storageBytes;const max=ent.limits.storageBytes;
 return <div className="mx-auto max-w-6xl space-y-5"><header><h1 className="text-2xl font-semibold">{en?'File library':'Bibliothèque de fichiers'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Private files stored in your workspace.':'Fichiers privés stockés dans votre espace de travail.'}</p><p className="mt-2 text-xs text-ink-muted">{(used/1048576).toFixed(1)} Mo / {max<0?'∞':(max/1048576).toFixed(0)+' Mo'}</p></header>
 <section className="card p-5"><form action={uploadFile} className="flex flex-col gap-3 sm:flex-row"><input className="input flex-1" type="file" name="file" required/><button className="btn-primary" type="submit">{en?'Upload file':'Téléverser le fichier'}</button></form><p className="mt-2 text-xs text-ink-muted">{en?'Maximum 100 MB per upload. Storage is private and protected by workspace policies.':'Maximum 100 Mo par envoi. Le stockage est privé et protégé par les règles de votre espace.'}</p></section>
 <section className="card overflow-hidden">{!data?.length?<p className="p-6 text-sm text-ink-muted">{en?'Your library is empty.':'Votre bibliothèque est vide.'}</p>:<div className="divide-y divide-canvas-line">{data.map((f:any)=><div key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{f.name}</p><p className="text-xs text-ink-muted">{f.mime_type||'file'} · {(Number(f.size_bytes)/1024).toFixed(1)} Ko · {new Date(f.created_at).toLocaleDateString(en?'en':'fr')}</p></div><div className="flex gap-3"><form action={downloadFile}><input type="hidden" name="id" value={f.id}/><button className="text-sm underline" type="submit">{en?'Download':'Télécharger'}</button></form><form action={deleteFile}><input type="hidden" name="id" value={f.id}/><button className="text-sm text-danger underline" type="submit">{en?'Delete':'Supprimer'}</button></form></div></div>)}</div>}</section></div>;
}
