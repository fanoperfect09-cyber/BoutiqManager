import crypto from 'node:crypto';
export default function handler(req,res){
 const {shop}=req.query; if(!shop || !/^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop)) return res.status(400).send('Nom de boutique Shopify invalide.');
 const {SHOPIFY_CLIENT_ID,APP_BASE_URL}=process.env; if(!SHOPIFY_CLIENT_ID||!APP_BASE_URL) return res.status(503).send('OAuth Shopify non configuré dans Vercel.');
 const state=crypto.randomBytes(24).toString('hex'); const nonce=Buffer.from(JSON.stringify({state,shop,created:Date.now()})).toString('base64url');
 res.setHeader('Set-Cookie',`bm_shopify_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`);
 const redirect=new URL(`https://${shop}/admin/oauth/authorize`); redirect.searchParams.set('client_id',SHOPIFY_CLIENT_ID); redirect.searchParams.set('scope',process.env.SHOPIFY_SCOPES||'read_products,read_orders,read_customers'); redirect.searchParams.set('redirect_uri',`${APP_BASE_URL}/api/shopify/callback`); redirect.searchParams.set('state',state); redirect.searchParams.set('grant_options[]','per-user');
 return res.redirect(302,redirect.toString());
}
