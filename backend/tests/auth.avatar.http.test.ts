import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../src/config/env';
import { createApp } from '../src/server';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  PORT: 0,
  DB_HOST: 'localhost',
  DB_PORT: 3306,
  DB_USER: 'root',
  DB_PASSWORD: '',
  DB_NAME: 'tea_cafe_db',
  JWT_SECRET: 'tea-cafe-http-test-secret-at-least-32-chars',
  JWT_EXPIRES_IN: '24h',
  CORS_ORIGIN: '*',
  AI_API_KEY: '',
  AI_API_URL: 'https://api.openai.com/v1',
  AI_MODEL: 'gpt-4o-mini',
};

function createFakeDbPool() {
  let avatarUrl: string | null = null;
  const fakePool = {
    async query(sql: string, params: unknown[]) {
      if (sql.includes('FROM users') && sql.includes('WHERE id = ?')) {
        const id = Number(params[0]);
        if (id !== 1) return [[]];
        return [
          [
            {
              id: 1,
              name: 'Nicha Test',
              email: 'nicha@teacafe.dev',
              role: 'customer',
              phone: '0812345678',
              avatar_url: avatarUrl,
              is_active: 1,
            },
          ],
        ];
      }
      return [[]];
    },
    async execute(sql: string, params: unknown[]) {
      if (sql.includes('UPDATE users') && sql.includes('SET avatar_url = ?')) {
        avatarUrl = (params[0] as string | null) ?? null;
        return [{ affectedRows: 1 }];
      }
      return [{ affectedRows: 0 }];
    },
  };
  return fakePool as unknown as Pool;
}

async function invokeExpress(
  app: ReturnType<typeof createApp>,
  options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: Buffer;
  }
): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }> {
  const socket = Object.assign(new PassThrough(), { remoteAddress: '127.0.0.1' });
  const req = new IncomingMessage(socket as never);
  req.method = options.method;
  req.url = options.url;
  req.headers = {};
  for (const [k, v] of Object.entries(options.headers ?? {})) {
    req.headers[k.toLowerCase()] = v;
  }
  if (options.body) {
    req.headers['content-length'] = String(options.body.length);
  }

  const res = new ServerResponse(req);
  res.assignSocket(socket as never);
  const chunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  return await new Promise((resolve, reject) => {
    res.write = ((chunk: unknown, ...rest: unknown[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      return origWrite(chunk as never, ...(rest as [never]));
    }) as typeof res.write;

    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result = origEnd(chunk as never, ...(rest as [never]));
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: Buffer.concat(chunks),
      });
      return result;
    }) as typeof res.end;

    app(req, res, (err?: unknown) => {
      if (err) reject(err);
    });

    if (options.body) {
      req.push(options.body);
    }
    req.push(null);
    req.complete = true;
  });
}

async function serializeFormData(formData: FormData): Promise<{ contentType: string; body: Buffer }> {
  const req = new Request('http://localhost/upload', { method: 'POST', body: formData });
  const contentType = req.headers.get('content-type')!;
  const ab = await req.arrayBuffer();
  return { contentType, body: Buffer.from(ab) };
}

test('POST & DELETE /api/auth/me/avatar work with FormData, enforce auth/size/MIME, and serve with nosniff', async () => {
  const dbPool = createFakeDbPool();
  const app = createApp(TEST_ENV, dbPool);

  const token = jwt.sign(
    { sub: '1', email: 'nicha@teacafe.dev', role: 'customer' },
    TEST_ENV.JWT_SECRET,
    { expiresIn: '1h' }
  );

  let uploadedFilename: string | null = null;

  try {
    // 1. Unauthenticated request -> 401
    const unauthRes = await invokeExpress(app, {
      method: 'POST',
      url: '/api/auth/me/avatar',
    });
    assert.equal(unauthRes.status, 401);

    // 2. Oversized (> 5 MB) -> 413 with LIMIT_FILE_SIZE
    const bigForm = new FormData();
    const bigBytes = new Uint8Array(5 * 1024 * 1024 + 100);
    bigForm.append('avatar', new Blob([bigBytes], { type: 'image/png' }), 'big.png');
    const bigPayload = await serializeFormData(bigForm);
    const bigRes = await invokeExpress(app, {
      method: 'POST',
      url: '/api/auth/me/avatar',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': bigPayload.contentType,
      },
      body: bigPayload.body,
    });
    assert.equal(bigRes.status, 413);
    const bigBody = JSON.parse(bigRes.body.toString('utf8')) as {
      error: { code: string; message: string };
    };
    assert.equal(bigBody.error.code, 'LIMIT_FILE_SIZE');

    // 3. Invalid MIME -> 400
    const badMimeForm = new FormData();
    badMimeForm.append('avatar', new Blob(['hello'], { type: 'text/plain' }), 'evil.txt');
    const badPayload = await serializeFormData(badMimeForm);
    const badMimeRes = await invokeExpress(app, {
      method: 'POST',
      url: '/api/auth/me/avatar',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': badPayload.contentType,
      },
      body: badPayload.body,
    });
    assert.equal(badMimeRes.status, 400);

    // 4. Valid PNG multipart upload -> 200 & file served with X-Content-Type-Options: nosniff
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validForm = new FormData();
    validForm.append('avatar', new Blob([pngBytes], { type: 'image/png' }), 'avatar.png');
    const validPayload = await serializeFormData(validForm);
    const okRes = await invokeExpress(app, {
      method: 'POST',
      url: '/api/auth/me/avatar',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': validPayload.contentType,
      },
      body: validPayload.body,
    });
    assert.equal(okRes.status, 200);
    const okBody = JSON.parse(okRes.body.toString('utf8')) as {
      user: { avatar_url: string | null };
      avatar_url: string | null;
    };
    assert.ok(okBody.user.avatar_url?.startsWith('/uploads/avatars/'));
    uploadedFilename = path.basename(okBody.user.avatar_url!);

    const staticRes = await invokeExpress(app, {
      method: 'GET',
      url: okBody.user.avatar_url!,
    });
    assert.equal(staticRes.status, 200);
    assert.equal(staticRes.headers['x-content-type-options'], 'nosniff');

    // 5. DELETE /api/auth/me/avatar -> 200 and clears avatar_url
    const delRes = await invokeExpress(app, {
      method: 'DELETE',
      url: '/api/auth/me/avatar',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(delRes.status, 200);
    const delBody = JSON.parse(delRes.body.toString('utf8')) as {
      user: { avatar_url: string | null };
      ok: boolean;
    };
    assert.equal(delBody.ok, true);
    assert.equal(delBody.user.avatar_url, null);
  } finally {
    if (uploadedFilename) {
      await fs
        .unlink(path.resolve(__dirname, '../uploads/avatars', uploadedFilename))
        .catch(() => {});
    }
  }
});
