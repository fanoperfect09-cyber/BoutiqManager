'use server';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
import { getEntitlements,assertFeature } from '@/lib/entitlements';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptSecret,last4 } from '@/lib/crypto';
export async function saveAiKey(formData:FormData){
 const s=await requireWritableSession(['owner','admin']);const ent=await getEntitlements(s.workspaceId);assertFeature(ent.plan,'ai');
 const provider=String(formData.get('provider')??'');const key=String(formData.get('apiKey')??'').trim();
 if(!['openai','anthropic','google'].includes(provider)||key.length<20||key.length>500)throw new Error('Fournisseur ou clé invalide.');
 const admin = createAdminClient();

const keyRecord = {
  workspace_id: s.workspaceId,
  provider,
  key_encrypted: encryptSecret(key),
  last4: last4(key),
  created_by: s.userId
};

const { error } = await admin
  .from('ai_user_keys')
  .upsert(keyRecord as never, {
    onConflict: 'workspace_id,provider'
  });
 if(error)throw error;
 revalidatePath('/fr/app/ai');revalidatePath('/en/app/ai');
}
export async function deleteAiKey(formData:FormData){
 const s=await requireWritableSession(['owner','admin']);const provider=String(formData.get('provider')??'');
 if(!['openai','anthropic','google'].includes(provider))throw new Error('Fournisseur invalide.');
 const admin=createAdminClient();const {error}=await admin.from('ai_user_keys').delete().eq('workspace_id',s.workspaceId).eq('provider',provider);
 if(error)throw error;
 revalidatePath('/fr/app/ai');revalidatePath('/en/app/ai');
}
