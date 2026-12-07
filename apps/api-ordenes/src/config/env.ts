import { z } from 'zod';

const secret = z.string().min(32).refine(value => !/CHANGE_ME|example|placeholder/i.test(value), 'Provide a generated secret');
const databaseUrl = z.url().refine(value => ['postgres:', 'postgresql:'].includes(new URL(value).protocol), 'Expected PostgreSQL URL');
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.enum(['0.0.0.0','::']).default('0.0.0.0'),
  PROXY_SHARED_SECRET: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  APP_ORIGIN: z.url().refine(value => { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && url.origin === value; }, 'Expected exact HTTP origin'),
  DATABASE_URL: databaseUrl,
  MIGRATION_DATABASE_URL: databaseUrl.optional(),
  REDIS_URL: z.url().refine(value => ['redis:', 'rediss:'].includes(new URL(value).protocol), 'Expected Redis URL').optional(),
  BETTER_AUTH_SECRET: secret,
  OUTBOX_ENCRYPTION_KEY: z.string().regex(/^[a-f0-9]{64}$/i, 'Expected 32-byte hex key'),
  SECURITY_KEY_SECRET: secret,
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.string().min(1),
  DOCUMENT_STORAGE_DIR: z.string().min(1).default('.local-documents'),
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().min(1).optional(),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && !env.APP_ORIGIN.startsWith('https://')) {
    ctx.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'HTTPS required in production' });
  }
  if (env.MIGRATION_DATABASE_URL && env.MIGRATION_DATABASE_URL === env.DATABASE_URL) {
    ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Runtime and migration credentials must differ' });
  }
  const storageFields=[env.S3_ENDPOINT,env.S3_REGION,env.S3_BUCKET,env.S3_ACCESS_KEY_ID,env.S3_SECRET_ACCESS_KEY];
  if(storageFields.some(Boolean)&&storageFields.some(value=>!value))ctx.addIssue({code:'custom',path:['S3_ENDPOINT'],message:'S3 storage variables must be complete'});
});

export function parseEnv(source: Record<string, string | undefined>) {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    // Do not include Zod input, URLs, credentials or secret values in errors.
    throw new Error('Invalid configuration fields: ' + [...new Set(parsed.error.issues.map(issue => issue.path.join('.')))].join(', '));
  }
  return parsed.data;
}

