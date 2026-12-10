import { requireSession } from '@/lib/auth/session';
import { saveSettings } from './actions';
export const dynamic='force-dynamic';
export default async function SettingsPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;const en=locale==='en';const s=await requireSession();
 const [{data:profile},{data:prefs}]=await Promise.all([
  s.supabase.from('profiles').select('full_name,email,locale,display_currency').eq('id',s.userId).single(),
  s.supabase.from('user_settings').select('notify_in_app,notify_email').eq('user_id',s.userId).maybeSingle()
 ]);
 return <div className="mx-auto max-w-3xl space-y-5"><header><h1 className="text-2xl font-semibold">{en?'Settings':'Paramètres'}</h1><p className="mt-1 text-sm text-ink-muted">{en?'Manage your profile, currency and notifications.':'Gérez votre profil, votre devise et vos notifications.'}</p></header>
 <form action={saveSettings} className="card space-y-5 p-5"><div><h2 className="font-semibold">{en?'Profile':'Profil'}</h2><p className="mt-1 text-xs text-ink-muted">{profile?.email}</p></div>
 <label className="block text-sm">{en?'Full name':'Nom complet'}<input className="input mt-1" name="fullName" defaultValue={profile?.full_name??''} required maxLength={100}/></label>
 <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">{en?'Display currency':'Devise d’affichage'}<select className="input mt-1" name="currency" defaultValue={profile?.display_currency??'EUR'}>{['EUR','XOF','USD','GBP','NGN','GHS','KES','ZAR','CAD','AUD'].map(c=><option key={c}>{c}</option>)}</select></label><label className="text-sm">{en?'Language':'Langue'}<select className="input mt-1" name="locale" defaultValue={profile?.locale??locale}><option value="fr">Français</option><option value="en">English</option></select></label></div>
 <div><h2 className="font-semibold">{en?'Notifications':'Notifications'}</h2><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="notifyInApp" defaultChecked={prefs?.notify_in_app??true}/>{en?'In-app notifications':'Notifications dans l’application'}</label><label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" name="notifyEmail" defaultChecked={prefs?.notify_email??true}/>{en?'Email notifications (requires email provider)':'Notifications par e-mail (nécessite un fournisseur email)'}</label></div>
 <button className="btn-primary">{en?'Save settings':'Enregistrer les paramètres'}</button></form>
 <p className="text-xs text-ink-muted">{en?'Subscription contract prices are fixed in EUR. Your selected currency only changes indicative display conversions.':'Les prix contractuels des abonnements restent fixés en EUR. La devise choisie ne modifie que les conversions indicatives.'}</p></div>;
}
