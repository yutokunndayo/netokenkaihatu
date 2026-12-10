import type { NextFunction, Request, Response } from 'express';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';

export interface AuthenticatedRequest extends Request {
  authenticatedUser?: {
    id: string;
    email?: string;
  };
}

export async function requireAuth(
  request: AuthenticatedRequest,
  response: Response,
  next: NextFunction,
) {
  const authorization = request.header('authorization');
  const [scheme, token] = authorization?.split(' ') ?? [];

  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    response.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (!isSupabaseConfigured || !supabase) {
    response.status(503).json({ error: 'Authentication service is not configured' });
    return;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);

  if (error || !user) {
    response.status(401).json({ error: 'Invalid or expired access token' });
    return;
  }

  request.authenticatedUser = {
    id: user.id,
    ...(user.email ? { email: user.email } : {}),
  };
  next();
}
