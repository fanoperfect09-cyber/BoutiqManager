'use server';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { hashToken } from '@/lib/crypto';
export async function acceptInvite(formData:FormData){
 const s=await requireSession();const token=String(formData.get('token')??'');
 if(token.length<30||token.length>200)throw new Error('Lien d’invitation invalide.');
 const admin=createAdminClient();const {data:invite,error}=await admin.from('workspace_invitations').select('*').eq('token_hash',hashToken(token)).maybeSingle();
 if(error||!invite||invite.accepted_at||new Date(invite.expires_at).getTime()<Date.now())throw new Error('Invitation invalide ou expirée.');
 if(invite.email.toLowerCase()!==s.email.toLowerCase())throw new Error('Connectez-vous avec l’adresse e-mail qui a reçu l’invitation.');
 const acceptedAt=new Date().toISOString();
 const {error:markError}=await admin.from('workspace_invitations').update({accepted_at:acceptedAt}).eq('id',invite.id).is('accepted_at',null);
 if(markError)throw markError;
 const {error:memberError}=await admin.from('workspace_members').upsert({workspace_id:invite.workspace_id,user_id:s.userId,role:invite.role},{onConflict:'workspace_id,user_id'});
 if(memberError){await admin.from('workspace_invitations').update({accepted_at:null}).eq('id',invite.id);throw memberError;}
 redirect(`/${s.locale}/app`);
}
