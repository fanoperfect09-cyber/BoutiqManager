import { getSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { hashToken } from '@/lib/crypto';
import { redirect } from '@/i18n/navigation';
import { acceptInvite } from './actions';
export const dynamic='force-dynamic';
export default async function InvitePage({params}:{params:Promise<{locale:string,token:string}>}){
 const {locale,token}=await params;const en=locale==='en';const s=await getSession();
 if(!s)redirect({href:`/login?next=/${locale}/invite/${token}`,locale});
 const admin=createAdminClient();const {data:invite}=await admin.from('workspace_invitations').select('email,role,expires_at,accepted_at').eq('token_hash',hashToken(token)).maybeSingle();
 const valid=!!invite&&!invite.accepted_at&&new Date(invite.expires_at).getTime()>Date.now()&&invite.email.toLowerCase()===s!.email.toLowerCase();
 return <main className="mx-auto max-w-lg px-5 py-20"><section className="card p-7"><h1 className="text-2xl font-semibold">{en?'Workspace invitation':'Invitation à rejoindre un espace'}</h1>{valid?<><p className="mt-3 text-sm text-ink-muted">{en?`You have been invited as ${invite!.role}.`:`Vous êtes invité avec le rôle : ${invite!.role}.`}</p><p className="mt-1 text-sm">{invite!.email}</p><form action={acceptInvite} className="mt-6"><input type="hidden" name="token" value={token}/><button className="btn-primary w-full">{en?'Accept invitation':'Accepter l’invitation'}</button></form></>:<p className="mt-3 text-sm text-danger">{en?'This invitation is invalid, expired, already used, or belongs to another email address.':'Cette invitation est invalide, expirée, déjà utilisée ou destinée à une autre adresse e-mail.'}</p>}</section></main>;
}
