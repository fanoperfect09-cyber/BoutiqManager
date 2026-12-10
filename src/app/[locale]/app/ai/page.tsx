import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { saveAiKey,deleteAiKey } from './actions';
import { createAdminClient } from '@/lib/supabase/admin';
export const dynamic='force-dynamic';
export default async function AiPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';const s=await requireSession();const ent=await getEntitlements(s.workspaceId);
 const admin=createAdminClient();const {data:keys,error}=await admin.from('ai_user_keys').select('provider,last4,created_at').eq('workspace_id',s.workspaceId);
 if(error)throw error;
 const enabled=['pro','business'].includes(ent.plan);
 return <div className="mx-auto max-w-4xl space-y-5"><header><h1 className="text-2xl font-semibold">{en?'AI assistant':'Assistant IA'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Manage your own provider API keys. Keys are encrypted at rest.':'Gérez vos propres clés API. Elles sont chiffrées avant stockage.'}</p></header>
 {!enabled&&<div className="rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm">{en?'AI features require Pro or Business.':'Les fonctions IA nécessitent le plan Pro ou Business.'}</div>}
 <section className="card p-5"><h2 className="font-semibold">{en?'Add a provider key':'Ajouter une clé fournisseur'}</h2><form action={saveAiKey} className="mt-4 grid gap-3 sm:grid-cols-3"><select className="input" name="provider"><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google AI</option></select><input className="input sm:col-span-2" name="apiKey" type="password" autoComplete="off" placeholder={en?'Secret API key':'Clé API secrète'} required/><button disabled={!enabled} className="btn-primary sm:col-span-3 disabled:opacity-40">{en?'Save encrypted key':'Enregistrer la clé chiffrée'}</button></form></section>
 <section className="card overflow-hidden"><div className="border-b border-canvas-line px-5 py-4 font-semibold">{en?'Saved keys':'Clés enregistrées'}</div>{!keys?.length?<p className="p-5 text-sm text-ink-muted">{en?'No API key stored.':'Aucune clé API enregistrée.'}</p>:<div className="divide-y divide-canvas-line">{keys.map((k:any)=><div key={k.provider} className="flex items-center justify-between p-4"><div><p className="font-medium">{k.provider}</p><p className="text-xs text-ink-muted">•••• {k.last4}</p></div><form action={deleteAiKey}><input type="hidden" name="provider" value={k.provider}/><button className="text-sm text-danger underline">{en?'Delete':'Supprimer'}</button></form></div>)}</div>}</section>
 <p className="text-xs text-ink-muted">{en?'This screen stores credentials only. AI generation, credit accounting and provider calls are not enabled in this build.':'Cet écran stocke uniquement les identifiants. La génération IA, le décompte des crédits et les appels aux fournisseurs ne sont pas encore activés.'}</p></div>;
}
