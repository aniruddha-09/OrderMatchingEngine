import { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

function ensureAuthEnv(req: NextRequest) {
  if (!process.env.NEXTAUTH_SECRET && process.env.AUTH_SECRET) {
    process.env.NEXTAUTH_SECRET = process.env.AUTH_SECRET;
  }
  if (!process.env.NEXTAUTH_URL && process.env.AUTH_TRUST_HOST === "true") {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    const proto = req.headers.get("x-forwarded-proto") ?? "https";
    if (host) process.env.NEXTAUTH_URL = `${proto}://${host}`;
  }
}

async function handler(req: NextRequest, ctx: { params: Promise<{ nextauth: string[] }> }) {
  ensureAuthEnv(req);
  return NextAuth(authOptions)(req as never, ctx as never);
}

export { handler as GET, handler as POST };
