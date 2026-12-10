'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
import { getEntitlements,assertFeature,assertCanCreate } from '@/lib/entitlements';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateToken,hashToken } from '@/lib/crypto';
import { z } from 'zod';

export async function inviteMember(formData:FormData){
 const s=await requireWritableSession(['owner','admin']);const ent=await getEntitlements(s.workspaceId);assertFeature(ent.plan,'team');assertCanCreate(ent,'teamMembers');
 const email=z.string().email().max(254).parse(String(formData.get('email')??'').trim().toLowerCase());
 const role=String(formData.get('role')??'collaborator');if(!['admin','editor','collaborator'].includes(role))throw new Error('Rôle invalide.');
 const token=generateToken();const admin=createAdminClient();
 const {error}=await admin.from('workspace_invitations').insert({workspace_id:s.workspaceId,email,role,token_hash:hashToken(token),invited_by:s.userId,expires_at:new Date(Date.now()+7*86400000).toISOString()});
 if(error)throw error;
 const origin=process.env.NEXT_PUBLIC_APP_URL??'';
 const link=`${origin}/${s.locale}/invite/${token}`;
 if(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM){
  const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:'Invitation BOUTIQMANAGER',html:`<p>Vous êtes invité à rejoindre un espace BOUTIQMANAGER.</p><p><a href="${link}">Accepter l’invitation</a></p><p>Ce lien expire dans 7 jours.</p>`})});
  if(!res.ok)redirect(`/${s.locale}/app/team?invite=${encodeURIComponent(link)}&emailError=1`);
  redirect(`/${s.locale}/app/team?sent=1`);
 }
 redirect(`/${s.locale}/app/team?invite=${encodeURIComponent(link)}`);
}

export async function removeMember(formData:FormData){
 const s=await requireWritableSession(['owner','admin']);const userId=String(formData.get('userId')??'');
 if(!/^[0-9a-f-]{36}$/i.test(userId)||userId===s.userId)throw new Error('Membre invalide.');
 const admin=createAdminClient();
 const {error}=await admin.from('workspace_members').delete().eq('workspace_id',s.workspaceId).eq('user_id',userId).neq('role','owner');
 if(error)throw error;
 revalidatePath('/fr/app/team');revalidatePath('/en/app/team');
}
