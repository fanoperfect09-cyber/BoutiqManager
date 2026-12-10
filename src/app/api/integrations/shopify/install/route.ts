import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { getSession } from '@/lib/auth/session';
import { getEntitlements,assertCanCreate } from '@/lib/entitlements';
import { createAdminClient } from '@/lib/supabase/admin';
import { shopDomain } from '@/lib/shopify/client';

export async function GET(request:Request){
 const url=new URL(request.url);const shop=(url.searchParams.get('shop')??'').toLowerCase();
 if(!shopDomain(shop))return NextResponse.json({error:'Domaine Shopify invalide.'},{status:400});
 const s=await getSession();if(!s)return NextResponse.redirect(new URL('/fr/login',url));
 if(!['owner','admin'].includes(s.role))return NextResponse.json({error:'Accès administrateur requis.'},{status:403});
 const clientId=process.env.SHOPIFY_API_KEY,appUrl=process.env.NEXT_PUBLIC_APP_URL;
 if(!clientId||!appUrl)return NextResponse.json({error:'SHOPIFY_API_KEY ou NEXT_PUBLIC_APP_URL manquant.'},{status:503});
 const admin=createAdminClient();
 const {data:existing}=await admin.from('stores').select('id').eq('workspace_id',s.workspaceId).eq('platform','shopify').eq('external_id',shop).maybeSingle();
 if(!existing){const ent=await getEntitlements(s.workspaceId);assertCanCreate(ent,'stores');}
 const state=randomBytes(32).toString('hex');const jar=await cookies();
 const secure=process.env.NODE_ENV==='production';
 jar.set('bm_shopify_state',state,{httpOnly:true,secure,sameSite:'lax',path:'/',maxAge:600});
 jar.set('bm_shopify_shop',shop,{httpOnly:true,secure,sameSite:'lax',path:'/',maxAge:600});
 jar.set('bm_shopify_locale',s.locale,{httpOnly:true,secure,sameSite:'lax',path:'/',maxAge:600});
 const scopes=(process.env.SHOPIFY_SCOPES||'read_products,read_orders,read_customers').split(',').map(x=>x.trim()).filter(Boolean).join(',');
 const redirectUri=`${appUrl.replace(/\/$/,'')}/api/integrations/shopify/callback`;
 const auth=new URL(`https://${shop}/admin/oauth/authorize`);
 auth.searchParams.set('client_id',clientId);auth.searchParams.set('scope',scopes);auth.searchParams.set('redirect_uri',redirectUri);auth.searchParams.set('state',state);
 return NextResponse.redirect(auth);
}
