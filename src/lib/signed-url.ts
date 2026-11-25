import crypto from 'node:crypto';

function getSigningSecret(): string {
  return (
    process.env.AUTH_SECRET || 'kinderpath-au-dev-secret-change-in-production-32bytes'
  );
}

export interface SignedMediaPayload {
  kind: 'therapy_video' | 'practice_recording';
  resourceId: string;
  userId: string;
  exp: number;
}

export function createSignedMediaToken(
  kind: SignedMediaPayload['kind'],
  resourceId: string,
  userId: string,
  ttlSeconds = 300
): string {
  const payload: SignedMediaPayload = {
    kind,
    resourceId,
    userId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedMediaToken(token: string): SignedMediaPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedMediaPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
