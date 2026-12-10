#!/usr/bin/env node
/**
 * Envoie un Pulse Chariow SIMULÉ et correctement signé à votre instance, pour tester l'endpoint
 * (signature, déduplication, activation) sans effectuer de vrai paiement.
 * Ce n'est PAS un test avec un vrai événement Chariow : voir docs/CHARIOW.md pour le test réel.
 *
 * Usage :
 *   CHARIOW_PULSE_SECRET=whsec_xxx node scripts/send-test-pulse.mjs <url> <pro|business> <email> [successful.sale|failed.sale]
 *   ex. : node scripts/send-test-pulse.mjs http://localhost:3000/api/webhooks/chariow pro moi@example.com
 */
import { createHmac, randomUUID } from 'node:crypto';

const [url, plan, email, event = 'successful.sale'] = process.argv.slice(2);
const secret = process.env.CHARIOW_PULSE_SECRET;
const PRODUCTS = {
  pro: process.env.CHARIOW_PRO_PRODUCT_ID || 'prd_r2bvxfio',
  business: process.env.CHARIOW_BUSINESS_PRODUCT_ID || 'prd_jc2ebfpa',
};

if (!url || !PRODUCTS[plan] || !email || !secret) {
  console.error('Usage : CHARIOW_PULSE_SECRET=whsec_... node scripts/send-test-pulse.mjs <url> <pro|business> <email> [event]');
  process.exit(1);
}

const saleId = `sal_test_${Date.now()}`;
const body = JSON.stringify({
  event,
  sale: { id: saleId, status: event === 'successful.sale' ? 'completed' : 'failed', amount: { value: plan === 'pro' ? 5.34 : 11.43, currency: 'EUR' } },
  product: { id: PRODUCTS[plan], name: `BOUTIQMANAGER ${plan.toUpperCase()}` },
  customer: { id: 'cus_test', name: 'Test', email },
});
const signature = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const deliveryId = process.env.DELIVERY_ID || randomUUID();

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'x-chariow-signature': signature,
    'x-pulse-id': 'pulse_test',
    'x-pulse-delivery-id': deliveryId,
    'x-pulse-event': event,
  },
  body,
});
console.log(`HTTP ${res.status}`, await res.text());
console.log(`sale=${saleId} delivery=${deliveryId}  (relancez avec DELIVERY_ID=${deliveryId} pour tester la déduplication)`);
