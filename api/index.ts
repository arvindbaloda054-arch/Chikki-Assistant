// Vercel serverless entry point for the Chikki backend.
// The Express app is imported lazily so any startup error is returned in the
// response instead of an opaque FUNCTION_INVOCATION_FAILED.
import type { IncomingMessage, ServerResponse } from 'http';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const serverModule = await import('../server.ts');
    const app = serverModule.default;
    return app(req as never, res as never);
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Server startup failed', detail: message.slice(0, 400) }));
  }
}
