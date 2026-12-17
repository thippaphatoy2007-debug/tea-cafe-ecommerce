import assert from 'node:assert/strict';
import test from 'node:test';
import { Request, Response } from 'express';
import { AppError } from '../src/middlewares/errorHandler';
import { requireRole } from '../src/middlewares/roleMiddleware';
import { validateSafeImageUrl } from '../src/modules/admin/service';

test('admin routes reject customer role with 403 Forbidden', () => {
  const middleware = requireRole('admin');
  const req = {
    user: { id: 2, email: 'customer@teacafe.dev', role: 'customer' },
  } as Request;
  const res = {} as Response;

  let capturedError: unknown = null;
  middleware(req, res, (err?: unknown) => {
    capturedError = err;
  });

  assert.ok(capturedError instanceof AppError);
  assert.equal((capturedError as AppError).statusCode, 403);
  assert.equal((capturedError as AppError).code, 'FORBIDDEN');
});

test('admin routes allow admin role', () => {
  const middleware = requireRole('admin');
  const req = {
    user: { id: 1, email: 'admin@teacafe.dev', role: 'admin' },
  } as Request;
  const res = {} as Response;

  let capturedError: unknown = null;
  middleware(req, res, (err?: unknown) => {
    capturedError = err;
  });

  assert.equal(capturedError, undefined);
});

test('admin validateSafeImageUrl allows http/https/local uploads and blocks javascript/data URLs', () => {
  assert.equal(validateSafeImageUrl('https://example.com/tea.jpg'), 'https://example.com/tea.jpg');
  assert.equal(
    validateSafeImageUrl('/uploads/products/550e8400-e29b-41d4-a716-446655440000.jpg'),
    '/uploads/products/550e8400-e29b-41d4-a716-446655440000.jpg'
  );
  assert.throws(
    () => validateSafeImageUrl('javascript:alert(1)'),
    (err: unknown) => err instanceof AppError && err.statusCode === 400
  );
  assert.throws(
    () => validateSafeImageUrl('data:text/html,<script>alert(1)</script>'),
    (err: unknown) => err instanceof AppError && err.statusCode === 400
  );
});
