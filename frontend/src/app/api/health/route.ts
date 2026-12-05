export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const backendBase = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/$/, "");
  try {
    const res = await fetch(`${backendBase}/health`, { cache: "no-store" });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch {
    return Response.json({ status: "unhealthy" }, { status: 502 });
  }
}
