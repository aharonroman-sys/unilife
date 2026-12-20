import { FieldValue, getAdminFirestore, getAdminMessaging } from './firebaseAdmin.ts';

export type PushTopicType = 'quedadas' | 'fiestas';

export interface PushDispatchResult {
  sent: number;
  failed: number;
  cleanedTokens: number;
  skipped?: boolean;
  reason?: string;
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

export async function dispatchTopicPush(params: {
  topic: PushTopicType;
  targetId: string;
  title: string;
  body: string;
  url: string;
  excludeUid?: string;
}): Promise<PushDispatchResult> {
  const adminDb = getAdminFirestore();
  const messaging = getAdminMessaging();
  if (!adminDb || !messaging) {
    return {
      sent: 0,
      failed: 0,
      cleanedTokens: 0,
      skipped: true,
      reason: 'admin_not_configured',
    };
  }

  const safeTargetId = params.targetId.trim().slice(0, 120);
  const logId = `push-${params.topic}-${safeTargetId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const logRef = adminDb.collection('pushDispatchLog').doc(logId);

  // Dedupe: never send duplicate notifications for the same meetup/fiesta.
  const shouldSend = await adminDb.runTransaction(async (tx) => {
    const existing = await tx.get(logRef);
    if (existing.exists) return false;
    tx.set(logRef, {
      id: logId,
      topic: params.topic,
      targetId: safeTargetId,
      status: 'sending',
      createdAt: FieldValue.serverTimestamp(),
    });
    return true;
  });

  if (!shouldSend) {
    return {
      sent: 0,
      failed: 0,
      cleanedTokens: 0,
      skipped: true,
      reason: 'already_dispatched',
    };
  }

  const tokensSnap = await adminDb
    .collection('pushTokens')
    .where('enabled', '==', true)
    .get();

  const recipients: Array<{ docId: string; token: string }> = [];
  const seenTokens = new Set<string>();

  tokensSnap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const token = typeof data.token === 'string' ? data.token.trim() : '';
    const userId = typeof data.userId === 'string' ? data.userId : '';
    const topics = Array.isArray(data.topics) ? data.topics : ['quedadas', 'fiestas'];

    if (!token || seenTokens.has(token)) return;
    if (params.excludeUid && userId === params.excludeUid) return;
    if (!topics.includes(params.topic)) return;

    seenTokens.add(token);
    recipients.push({ docId: docSnap.id, token });
  });

  if (recipients.length === 0) {
    await logRef.update({
      status: 'no_recipients',
      sentCount: 0,
      failedCount: 0,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { sent: 0, failed: 0, cleanedTokens: 0 };
  }

  const cleanTitle = params.title.trim().slice(0, 90);
  const cleanBody = params.body.trim().slice(0, 180);
  const cleanUrl = params.url.startsWith('/') ? params.url : '/';

  let sent = 0;
  let failed = 0;
  const staleDocIds: string[] = [];

  for (let i = 0; i < recipients.length; i += 500) {
    const chunk = recipients.slice(i, i + 500);
    const response = await messaging.sendEachForMulticast({
      tokens: chunk.map((r) => r.token),
      notification: {
        title: cleanTitle,
        body: cleanBody,
      },
      data: {
        title: cleanTitle,
        body: cleanBody,
        url: cleanUrl,
        type: params.topic,
        targetId: safeTargetId,
        tag: logId,
      },
      webpush: {
        fcmOptions: {
          link: cleanUrl,
        },
        notification: {
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: logId,
        },
      },
    });

    response.responses.forEach((res, idx) => {
      if (res.success) {
        sent += 1;
      } else {
        failed += 1;
        const code = res.error?.code || '';
        if (INVALID_TOKEN_CODES.has(code)) {
          staleDocIds.push(chunk[idx].docId);
        }
      }
    });
  }

  // Cleanup invalid/expired tokens in batches
  for (let i = 0; i < staleDocIds.length; i += 400) {
    const batch = adminDb.batch();
    staleDocIds.slice(i, i + 400).forEach((docId) => {
      batch.delete(adminDb.collection('pushTokens').doc(docId));
    });
    await batch.commit();
  }

  await logRef.update({
    status: 'sent',
    sentCount: sent,
    failedCount: failed,
    cleanedTokens: staleDocIds.length,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { sent, failed, cleanedTokens: staleDocIds.length };
}
