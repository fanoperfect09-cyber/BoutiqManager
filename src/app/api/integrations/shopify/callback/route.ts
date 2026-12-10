import { createHmac,timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptSecret } from '@/lib/crypto';
import { shopDomain,shopifyGraphql } from '@/lib/shopify/client';

function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function validHmac(params:URLSearchParams,secret:string){
 const supplied=params.get('hmac')??'';
 const pairs=[...params.entries()].filter(([k])=>k!=='hmac'&&k!=='signature').sort(([a],[b])=>a.localeCompare(b));
 const message=pairs.map(([k,v])=>`${k}=${v}`).join('&');
 return equal(createHmac('sha256',secret).update(message).digest('hex'),supplied);
}
export async function GET(request:Request){
 const url=new URL(request.url);const jar=await cookies();const state=url.searchParams.get('state')??'';const shop=(url.searchParams.get('shop')??'').toLowerCase();
 const expectedState=jar.get('bm_shopify_state')?.value??'';const expectedShop=jar.get('bm_shopify_shop')?.value??'';const locale=jar.get('bm_shopify_locale')?.value==='en'?'en':'fr';
 const clear=(status:string)=>{const r=NextResponse.redirect(new URL(`/${locale}/app/stores?shopify=${status}`,url));r.cookies.delete('bm_shopify_state');r.cookies.delete('bm_shopify_shop');r.cookies.delete('bm_shopify_locale');return r;};
 if(!state||!expectedState||!equal(state,expectedState)||shop!==expectedShop||!shopDomain(shop))return clear('error');
 const timestamp=Number(url.searchParams.get('timestamp')??0);
 if(!timestamp||Math.abs(Date.now()/1000-timestamp)>600)return clear('error');
 const clientId=process.env.SHOPIFY_API_KEY,clientSecret=process.env.SHOPIFY_API_SECRET,appUrl=process.env.NEXT_PUBLIC_APP_URL,code=url.searchParams.get('code');
 if(!clientId||!clientSecret||!appUrl||!code||!validHmac(url.searchParams,clientSecret))return clear('error');
 const s=await getSession();if(!s||!['owner','admin'].includes(s.role))return clear('error');
 const tokenRes=await fetch(`https://${shop}/admin/oauth/access_token`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,expiring:'1'}),signal:AbortSignal.timeout(15000),cache:'no-store'});
 if(!tokenRes.ok)return clear('error');
 const token=await tokenRes.json() as any;
 if(typeof token.access_token!=='string'||typeof token.refresh_token!=='string'||!Number(token.expires_in))return clear('error');
 const requested=(process.env.SHOPIFY_SCOPES||'read_products,read_orders,read_customers').split(',').map(x=>x.trim()).filter(Boolean);
 const granted=String(token.scope??'').split(',').map((x:string)=>x.trim()).filter(Boolean);
 const missing=requested.filter(x=>!granted.includes(x)&&!(x.startsWith('read_')&&granted.includes(`write_${x.slice(5)}`)));
 if(missing.length)return clear('error');
 let remoteShop:any={};
 try{const data=await shopifyGraphql<{shop:{id:string;name:string;myshopifyDomain:string}}>(shop,token.access_token,'query { shop { id name myshopifyDomain } }');remoteShop=data.shop;}catch{return clear('error');}
 const admin=createAdminClient();const externalId=shop;
 const {data:store,error}=await admin.from('stores').upsert({workspace_id:s.workspaceId,platform:'shopify',name:String(remoteShop.name??shop).slice(0,120),external_id:externalId,domain:shop,status:'connected',last_error:null},{onConflict:'workspace_id,platform,external_id'}).select('id').single();
 if(error||!store)return clear('error');
 const bundle={access_token:token.access_token,refresh_token:token.refresh_token,expires_at:Date.now()+Number(token.expires_in)*1000,refresh_expires_at:token.refresh_token_expires_in?Date.now()+Number(token.refresh_token_expires_in)*1000:null,scope:String(token.scope??'')};
 const {error:connError}=await admin.from('store_connections').upsert({store_id:store.id,credentials_encrypted:encryptSecret(JSON.stringify(bundle)),scopes:granted,token_expires_at:new Date(bundle.expires_at).toISOString(),updated_at:new Date().toISOString()},{onConflict:'store_id'});
 if(connError)return clear('error');
 return clear('connected');
}
