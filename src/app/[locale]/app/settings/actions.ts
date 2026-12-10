'use server';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
const currencies=['EUR','XOF','USD','GBP','NGN','GHS','KES','ZAR','CAD','AUD'];
export async function saveSettings(formData:FormData){
 const s=await requireWritableSession();
 const name=String(formData.get('fullName')??'').trim().slice(0,100);
 const currency=String(formData.get('currency')??'EUR').toUpperCase();
 const locale=String(formData.get('locale')??'fr');
 if(!name||!currencies.includes(currency)||!['fr','en'].includes(locale))throw new Error('Paramètres invalides.');
 const {error}=await s.supabase.from('profiles').update({full_name:name,display_currency:currency,locale}).eq('id',s.userId);
 if(error)throw error;
 const {error:settingsError}=await s.supabase.from('user_settings').upsert({user_id:s.userId,notify_in_app:formData.get('notifyInApp')==='on',notify_email:formData.get('notifyEmail')==='on',updated_at:new Date().toISOString()},{onConflict:'user_id'});
 if(settingsError)throw settingsError;
 revalidatePath('/fr/app/settings');revalidatePath('/en/app/settings');
}
