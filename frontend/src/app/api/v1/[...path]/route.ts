import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function proxyRequest(
  req: NextRequest,
  context: { params: { path: string[] } }
) {
  const backendBase = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/$/, "");
  const slug = context.params.path.join("/");
  const search = req.nextUrl.search || "";
  const targetUrl = `${backendBase}/api/v1/${slug}${search}`;

  const forwardHeaders = new Headers();
  const passthroughHeaders = [
    "authorization",
    "content-type",
    "cookie",
    "origin",
    "referer",
    "x-csrf-token",
    "accept",
    "user-agent",
  ];
  for (const key of passthroughHeaders) {
    const val = req.headers.get(key);
    if (val) forwardHeaders.set(key, val);
  }

  const hasBody = !["GET", "HEAD"].includes(req.method);
  const bodyBuffer = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: "manual",
    });

    const respHeaders = new Headers(upstream.headers);
    respHeaders.delete("content-encoding");
    respHeaders.delete("content-length");
    respHeaders.delete("transfer-encoding");

    if (typeof upstream.headers.getSetCookie === "function") {
      const cookies = upstream.headers.getSetCookie();
      if (cookies.length > 0) {
        respHeaders.delete("set-cookie");
        for (const c of cookies) {
          respHeaders.append("set-cookie", c);
        }
      }
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: respHeaders,
    });
  } catch {
    return Response.json(
      {
        success: false,
        error: { code: "BAD_GATEWAY", message: "Backend API gateway is unreachable." },
      },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;
