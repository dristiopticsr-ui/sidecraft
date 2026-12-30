const SESSION_ISSUER = "brevimo-agent-runtime";
const SESSION_AUDIENCE = "brevimo-agent";
const SESSION_TTL_SECONDS = 300;

type SessionClaims = {
  iss: string;
  aud: string;
  sub: string;
  iat: number;
  exp: number;
  jti: string;
};

export type IssuedAgentSession = {
  token: string;
  userId: string;
  expiresIn: number;
};

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeJson(value: unknown): string {
  return encodeBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodeJson<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

async function getSigningKey(secret: string, usages: KeyUsage[]): Promise<CryptoKey> {
  if (secret.length < 32) {
    throw new Error("BREVIMO_AGENT_SESSION_SECRET must contain at least 32 characters.");
  }

  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usages
  );
}

async function signClaims(claims: SessionClaims, secret: string): Promise<string> {
  const header = encodeJson({ alg: "HS256", typ: "JWT" });
  const payload = encodeJson(claims);
  const signingInput = header + "." + payload;
  const key = await getSigningKey(secret, ["sign"]);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput)
  );

  return signingInput + "." + encodeBase64Url(new Uint8Array(signature));
}

export async function createAgentSession(
  supabaseAccessToken: string,
  env: Cloudflare.Env
): Promise<IssuedAgentSession | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.BREVIMO_AGENT_SESSION_SECRET) {
    throw new Error("Agent session settings are not configured.");
  }

  const userResponse = await fetch(
    env.SUPABASE_URL.replace(/\/+$/, "") + "/auth/v1/user",
    {
      method: "GET",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: "Bearer " + supabaseAccessToken
      },
      signal: AbortSignal.timeout(8000)
    }
  );

  if (!userResponse.ok) return null;

  const user = await userResponse.json() as { id?: unknown };
  if (typeof user.id !== "string" || user.id.length < 10 || user.id.length > 128) {
    return null;
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const claims: SessionClaims = {
    iss: SESSION_ISSUER,
    aud: SESSION_AUDIENCE,
    sub: user.id,
    iat: issuedAt,
    exp: issuedAt + SESSION_TTL_SECONDS,
    jti: crypto.randomUUID()
  };

  return {
    token: await signClaims(claims, env.BREVIMO_AGENT_SESSION_SECRET),
    userId: user.id,
    expiresIn: SESSION_TTL_SECONDS
  };
}

export async function getVerifiedAgentUserId(
  request: Request,
  env: Cloudflare.Env
): Promise<string | null> {
  const bearer = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const token = bearer || new URL(request.url).searchParams.get("session");
  const secret = env.BREVIMO_AGENT_SESSION_SECRET;

  if (!token || !secret || token.length > 2048) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = decodeJson<{ alg?: string; typ?: string }>(parts[0]);
    const claims = decodeJson<SessionClaims>(parts[1]);

    if (header.alg !== "HS256" || header.typ !== "JWT") return null;

    const signingInput = parts[0] + "." + parts[1];
    const key = await getSigningKey(secret, ["verify"]);
    const signatureBytes = decodeBase64Url(parts[2]);
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);
    const signatureValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBuffer,
      new TextEncoder().encode(signingInput)
    );

    if (!signatureValid) return null;

    const now = Math.floor(Date.now() / 1000);
    if (
      claims.iss !== SESSION_ISSUER ||
      claims.aud !== SESSION_AUDIENCE ||
      typeof claims.sub !== "string" ||
      claims.sub.length < 10 ||
      claims.sub.length > 128 ||
      !Number.isInteger(claims.iat) ||
      !Number.isInteger(claims.exp) ||
      claims.iat > now + 30 ||
      claims.exp <= now ||
      claims.exp - claims.iat > SESSION_TTL_SECONDS
    ) {
      return null;
    }

    const path = new URL(request.url).pathname.split("/").filter(Boolean);
    if (path[0] === "agents" && (
      path.length < 3 ||
      path[1] !== "brevimo-agent" ||
      path[2] !== claims.sub
    )) {
      return null;
    }

    return claims.sub;
  } catch {
    return null;
  }
}