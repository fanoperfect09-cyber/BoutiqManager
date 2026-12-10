import { NextResponse } from 'next/server';
import { PULSE_HEADERS, verifyPulseSignature } from '@/lib/chariow/pulse';
import { processChariowPulse } from '@/lib/billing/pulse-processor';
import { createAdminClient } from '@/lib/supabase/admin';
import { logError } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Endpoint Pulse Chariow. Configuration côté Chariow : Automation > Pulses > Add Pulse,
 * URL HTTPS = https://<votre-domaine>/api/webhooks/chariow, événements : successful.sale, failed.sale
 * (filtrer sur les 2 produits BOUTIQMANAGER). Secret de signature (whsec_...) -> CHARIOW_PULSE_SECRET.
 *
 * Ordre des contrôles : secret configuré -> signature valide sur le CORPS BRUT -> déduplication
 * (x-pulse-delivery-id) -> traitement. Aucune activation n'a lieu sans signature valide.
 */
export async function POST(req: Request) {
  const secret = process.env.CHARIOW_PULSE_SECRET;
  if (!secret) {
    // Non configuré : on refuse plutôt que d'accepter des événements non vérifiables.
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 503 });
  }

  const raw = await req.text(); // corps brut, jamais re-sérialisé
  const signature = req.headers.get(PULSE_HEADERS.signature);
  const deliveryId = req.headers.get(PULSE_HEADERS.deliveryId);
  const eventHeader = req.headers.get(PULSE_HEADERS.event);

  if (!verifyPulseSignature(raw, signature, secret)) {
    // Journal sans le contenu (évite de stocker des données non authentifiées)
    try {
      await createAdminClient().from('webhook_events').insert({
        provider: 'chariow',
        delivery_id: `invalid-${crypto.randomUUID()}`,
        event: eventHeader,
        signature_valid: false,
        status: 'failed',
        error: 'invalid signature',
      });
    } catch {
      /* journalisation best-effort */
    }
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  if (!deliveryId) return NextResponse.json({ error: 'missing_delivery_id' }, { status: 400 });

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const event = eventHeader ?? (typeof (payload as { event?: unknown })?.event === 'string' ? (payload as { event: string }).event : 'unknown');

  const admin = createAdminClient();

  // Déduplication : la contrainte unique (provider, delivery_id) rend les relances inoffensives.
  const { data: row, error: insertErr } = await admin
    .from('webhook_events')
    .insert({ provider: 'chariow', delivery_id: deliveryId, event, signature_valid: true, status: 'received', payload: payload as object })
    .select('id')
    .single();

  if (insertErr) {
    if (insertErr.code === '23505') return NextResponse.json({ ok: true, duplicate: true }, { status: 200 });
    await logError('webhook.chariow.insert', insertErr);
    return NextResponse.json({ error: 'storage_error' }, { status: 500 });
  }

  try {
    const outcome = await processChariowPulse(event, payload);

    if (outcome.status === 'retry') {
      // On libère la livraison pour que la relance de Chariow puisse être retraitée
      await admin.from('webhook_events').delete().eq('id', row.id);
      return NextResponse.json({ error: 'temporarily_unavailable' }, { status: 503 });
    }

    await admin
      .from('webhook_events')
      .update({ status: outcome.status, error: outcome.status === 'ignored' ? outcome.detail : null, processed_at: new Date().toISOString() })
      .eq('id', row.id);
    return NextResponse.json({ ok: true, result: outcome.status });
  } catch (err) {
    await admin
      .from('webhook_events')
      .update({ status: 'failed', error: err instanceof Error ? err.message.slice(0, 500) : 'unknown', processed_at: new Date().toISOString() })
      .eq('id', row.id);
    await logError('webhook.chariow.process', err, { deliveryId, event });
    // 500 : Chariow relancera ; la ligne « failed » est conservée pour diagnostic (voir admin)
    return NextResponse.json({ error: 'processing_failed' }, { status: 500 });
  }
}

// Les autres méthodes ne sont pas acceptées
export async function GET() {
  return NextResponse.json({ error: 'method_not_allowed' }, { status: 405 });
}
