'use server';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getEntitlements,assertFeature } from '@/lib/entitlements';
const allowed=['new_sale_notification','low_stock_alert','weekly_summary','abandoned_cart_followup','review_request'];
export async function setAutomation(formData:FormData){
 const s=await requireWritableSession(['owner','admin']);const key=String(formData.get('key')??'');const enabled=formData.get('enabled')==='true';
 if(!allowed.includes(key))throw new Error('Automatisation inconnue.');
 const ent=await getEntitlements(s.workspaceId);assertFeature(ent.plan,key==='abandoned_cart_followup'||key==='review_request'?'automations_advanced':'automations');
 const admin=createAdminClient();
 const {error}=await admin.from('automations').upsert({workspace_id:s.workspaceId,key,enabled,config:{}},{onConflict:'workspace_id,key'});
 if(error)throw error;
 revalidatePath('/fr/app/automations');revalidatePath('/en/app/automations');
}
