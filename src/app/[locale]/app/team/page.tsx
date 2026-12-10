import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { inviteMember,removeMember } from './actions';
export const dynamic='force-dynamic';
export default async function TeamPage({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{invite?:string,sent?:string,emailError?:string}>}){
 const {locale}=await params;const q=await searchParams;const en=locale==='en';const s=await requireSession();
 const [{data:members,error},{data:invites},{data:profile} ,ent]=await Promise.all([
  s.supabase.from('workspace_members').select('user_id,role,created_at,profiles(full_name,email)').eq('workspace_id',s.workspaceId).order('created_at'),
  s.supabase.from('workspace_invitations').select('id,email,role,expires_at,accepted_at').eq('workspace_id',s.workspaceId).is('accepted_at',null).order('created_at',{ascending:false}),
  s.supabase.from('profiles').select('full_name').eq('id',s.userId).single(),
  getEntitlements(s.workspaceId)
 ]);
 if(error)throw error;const allowed=ent.plan==='business'&&['owner','admin'].includes(s.role);
 return <div className="mx-auto max-w-5xl space-y-5"><header><h1 className="text-2xl font-semibold">{en?'Team':'Équipe'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Manage workspace access and roles.':'Gérez les accès et les rôles de votre espace.'}</p></header>
 {!allowed&&<div className="rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm">{en?'Team management requires the Business plan and owner/admin access.':'La gestion d’équipe nécessite le plan Business et un accès propriétaire/administrateur.'}</div>}
 {q.emailError&&<p className="rounded-xl bg-warn/5 p-3 text-sm">{en?'Email delivery failed. Share the link below manually.':'L’envoi de l’e-mail a échoué. Partagez manuellement le lien ci-dessous.'}</p>}{q.invite&&<div className="card p-4 text-sm"><p className="font-semibold">{en?'Invitation link':'Lien d’invitation'}</p><p className="mt-2 break-all">{q.invite}</p><p className="mt-1 text-xs text-ink-muted">{en?'Share this private link with the invited person. It expires in 7 days.':'Partagez ce lien privé à la personne invitée. Il expire dans 7 jours.'}</p></div>}
 {q.sent&&<p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{en?'Invitation email sent.':'E-mail d’invitation envoyé.'}</p>}
 <section className="card p-5"><h2 className="font-semibold">{en?'Invite a member':'Inviter un membre'}</h2><form action={inviteMember} className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px_auto]"><input className="input" type="email" name="email" placeholder="email@example.com" required/><select className="input" name="role"><option value="collaborator">{en?'Collaborator':'Collaborateur'}</option><option value="editor">{en?'Editor':'Éditeur'}</option><option value="admin">{en?'Admin':'Administrateur'}</option></select><button disabled={!allowed} className="btn-primary disabled:opacity-40">{en?'Invite':'Inviter'}</button></form></section>
 <section className="card overflow-hidden"><div className="border-b border-canvas-line px-5 py-4 font-semibold">{en?'Members':'Membres'} · {members?.length??0}/{ent.limits.teamMembers}</div><div className="divide-y divide-canvas-line">{(members??[]).map((m:any)=><div key={m.user_id} className="flex items-center justify-between gap-3 p-4"><div><p className="font-medium">{m.profiles?.full_name||m.profiles?.email||m.user_id}</p><p className="text-xs text-ink-muted">{m.profiles?.email||''} · {m.role}</p></div>{m.role!=='owner'&&m.user_id!==s.userId&&<form action={removeMember}><input type="hidden" name="userId" value={m.user_id}/><button className="text-sm text-danger underline">{en?'Remove':'Retirer'}</button></form>}</div>)}</div></section>
 <section className="card p-5"><h2 className="font-semibold">{en?'Pending invitations':'Invitations en attente'}</h2>{!invites?.length?<p className="mt-3 text-sm text-ink-muted">{en?'No pending invitations.':'Aucune invitation en attente.'}</p>:<div className="mt-3 divide-y divide-canvas-line">{invites.map((i:any)=><div key={i.id} className="flex justify-between gap-3 py-3 text-sm"><span>{i.email} · {i.role}</span><span className="text-xs text-ink-muted">{en?'Expires':'Expire'} {new Date(i.expires_at).toLocaleDateString(en?'en':'fr')}</span></div>)}</div>}</section>
 </div>;
}
