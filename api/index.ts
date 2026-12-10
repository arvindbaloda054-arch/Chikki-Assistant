// Vercel serverless entry point for the Chikki backend.
// The Express app is exported as the request handler; vercel.json rewrites
// /api/* here and serves the built SPA from dist/.
import app from '../server';

export default app;
