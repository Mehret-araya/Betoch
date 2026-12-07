import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import mongoose from 'mongoose';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = 'HttpError'; }
}

export const asyncHandler = (handler: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError(404, 'Route not found'));

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Validation failed', details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message })) });
    return;
  }
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: 'The submitted data is invalid' });
    return;
  }
  if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
    res.status(409).json({ error: 'A record with that value already exists' });
    return;
  }
  if (error && typeof error === 'object' && 'name' in error && error.name === 'MulterError') {
    const code = 'code' in error ? error.code : undefined;
    res.status(400).json({ error: code === 'LIMIT_FILE_SIZE' ? 'Each image must be 5 MB or smaller' : 'The image upload does not meet the upload limits' });
    return;
  }
  const status = error instanceof HttpError ? error.status : 500;
  if (status >= 500) {
    // Avoid logging raw database/driver errors, which may contain connection details.
    console.error('Unhandled API error', { type: error instanceof Error ? error.constructor.name : 'UnknownError' });
  }
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : (error as Error).message });
};
