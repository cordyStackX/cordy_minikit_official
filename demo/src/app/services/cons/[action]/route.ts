import { cordyServer } from "@/lib/cordy-server";

const handlers = cordyServer.handler();
type RouteContext = Parameters<typeof handlers.GET>[1];
type RouteHandler = (request: Request, context: RouteContext) => Promise<Response>;

async function logRequest(method: string, handler: RouteHandler, request: Request, context: RouteContext) {
  const { action } = await context.params;
  const startedAt = Date.now();
  let chain = "unknown";
  let accountHint = "unknown";

  if (request.method === "POST") {
    try {
      const body = await request.clone().json() as { chain?: unknown; account?: unknown };
      if (typeof body.chain === "string") chain = body.chain;
      if (typeof body.account === "string") accountHint = `…${body.account.slice(-6)}`;
    } catch {
      // Keep route tracing safe when the body is absent or malformed.
    }
  }

  console.log("[Cordy auth] request received", { method, action, chain, accountHint });
  try {
    const response = await handler(request, context);
    console.log("[Cordy auth] request completed", { method, action, chain, accountHint, status: response.status, durationMs: Date.now() - startedAt });
    return response;
  } catch (error) {
    console.error("[Cordy auth] request failed", { method, action, chain, accountHint, durationMs: Date.now() - startedAt, error: error instanceof Error ? error.message : "Unknown route error" });
    throw error;
  }
}

export const GET = (request: Request, context: RouteContext) => logRequest("GET", handlers.GET, request, context);
export const POST = (request: Request, context: RouteContext) => logRequest("POST", handlers.POST, request, context);
export const DELETE = (request: Request, context: RouteContext) => logRequest("DELETE", handlers.DELETE, request, context);
