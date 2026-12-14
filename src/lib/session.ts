import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "asset_portal_session";
const SESSION_TTL = "7d";

export type SessionPayload = {
  email: string;
  role: "admin";
};

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(getSecret());
}

export async function verifySessionToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (typeof payload.email !== "string" || payload.role !== "admin") {
      return null;
    }
    return {
      email: payload.email,
      role: "admin" as const,
    };
  } catch {
    return null;
  }
}
