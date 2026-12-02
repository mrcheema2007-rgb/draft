import { app, initializeServerless } from '../server';

// Vercel Node.js Serverless Function catch-all for every /api/* endpoint.
export default async function handler(req: any, res: any) {
  try {
    await initializeServerless();
    return app(req, res);
  } catch (error: any) {
    console.error('[vercel api init]', error?.message || error);
    return res.status(500).json({
      success: false,
      message: 'Backend initialization failed. Check the Vercel Supabase environment variables and database schema.'
    });
  }
}
