import { createClient, SupabaseClient } from '@supabase/supabase-js';

function getEnv(name: string): string {
  const raw = (process.env[name] || '').trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) ||
    (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2)
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export type KeyFormatKind = 'sb_publishable' | 'sb_secret' | 'legacy_jwt' | 'unknown' | 'none';

export function classifyPublishableKey(value: string): {
  status: 'valid' | 'invalid_format' | 'missing';
  format: KeyFormatKind;
} {
  if (!value) return { status: 'missing', format: 'none' };
  if (value.startsWith('sb_publishable_')) {
    return { status: 'valid', format: 'sb_publishable' };
  }
  if (value.startsWith('eyJ')) {
    return { status: 'valid', format: 'legacy_jwt' };
  }
  return { status: 'invalid_format', format: 'unknown' };
}

/**
 * Validates SUPABASE_SECRET_KEY purely by key format:
 * - Accepts modern `sb_secret_` keys directly (never parsed, decoded, or verified as JWT).
 * - Also accepts legacy `eyJ` keys without performing any JWT decoding/signature checks.
 */
export function classifySecretKey(value: string): {
  status: 'valid' | 'invalid_format' | 'missing';
  format: KeyFormatKind;
  isJwtValidated: false;
  issue: string | null;
  message: string;
} {
  if (!value) {
    return {
      status: 'missing',
      format: 'none',
      isJwtValidated: false,
      issue: 'missing',
      message: 'SUPABASE_SECRET_KEY is not set.',
    };
  }
  if (value.startsWith('sb_secret_')) {
    return {
      status: 'valid',
      format: 'sb_secret',
      isJwtValidated: false,
      issue: null,
      message: 'Valid modern Supabase secret key format (sb_secret_).',
    };
  }
  if (value.startsWith('eyJ')) {
    return {
      status: 'valid',
      format: 'legacy_jwt',
      isJwtValidated: false,
      issue: null,
      message: 'Valid legacy Supabase secret key format (not JWT-decoded).',
    };
  }

  let issue = 'unrecognized_prefix';
  let message = 'Value does not start with sb_secret_ (or legacy eyJ).';
  if (/^[A-Za-z0-9_]+\s*=/.test(value)) {
    issue = 'contains_env_assignment';
    message = 'Value includes a KEY= prefix. Paste only the raw key value.';
  } else if (/^Bearer\s+/i.test(value)) {
    issue = 'has_bearer_prefix';
    message = 'Value starts with "Bearer ". Paste only the raw key value.';
  } else if (value.startsWith('sb_publishable_')) {
    issue = 'is_publishable_key';
    message = 'This looks like a publishable key (sb_publishable_), not the secret key (sb_secret_).';
  } else if (/^https?:\/\//i.test(value)) {
    issue = 'is_http_url';
    message = 'This looks like an HTTP/HTTPS URL, not a secret key.';
  } else if (/^postgres(ql)?:\/\//i.test(value)) {
    issue = 'is_postgres_uri';
    message = 'This looks like a PostgreSQL connection string, not a secret key.';
  } else if (value.includes('sb_secret_')) {
    issue = 'contains_sb_secret_with_extra_text';
    message = 'Value contains sb_secret_ with extra text before it. Paste only the raw key.';
  } else if (/\s/.test(value)) {
    issue = 'contains_whitespace';
    message = 'Value contains spaces or line breaks. Paste only the single-line key.';
  }

  return {
    status: 'invalid_format',
    format: 'unknown',
    isJwtValidated: false,
    issue,
    message,
  };
}

/**
 * Validates DATABASE_URL independently of API keys without exposing credentials.
 */
export function validateDatabaseUrl(rawValue: string): {
  status: 'valid' | 'invalid_format' | 'missing';
  hostType: 'supabase_pooler' | 'supabase_direct' | 'postgres' | null;
  hasPassword: boolean;
  issue: string | null;
  message: string;
} {
  if (!rawValue) {
    return {
      status: 'missing',
      hostType: null,
      hasPassword: false,
      issue: 'missing',
      message: 'DATABASE_URL is not set.',
    };
  }

  if (/^[A-Za-z0-9_]+\s*=/.test(rawValue)) {
    return {
      status: 'invalid_format',
      hostType: null,
      hasPassword: false,
      issue: 'contains_env_assignment',
      message: 'Value includes a KEY= prefix. Paste only the postgresql:// URI.',
    };
  }
  if (/^https?:\/\//i.test(rawValue)) {
    return {
      status: 'invalid_format',
      hostType: null,
      hasPassword: false,
      issue: 'is_http_url',
      message: 'Value is an HTTP/HTTPS URL instead of a postgresql:// connection URI.',
    };
  }
  if (
    rawValue.startsWith('sb_secret_') ||
    rawValue.startsWith('sb_publishable_') ||
    rawValue.startsWith('eyJ')
  ) {
    return {
      status: 'invalid_format',
      hostType: null,
      hasPassword: false,
      issue: 'is_supabase_api_key',
      message: 'Value looks like a Supabase API key instead of a postgresql:// URI.',
    };
  }
  if (
    rawValue.indexOf('postgresql://', 13) !== -1 ||
    rawValue.indexOf('postgres://', 11) !== -1
  ) {
    return {
      status: 'invalid_format',
      hostType: null,
      hasPassword: false,
      issue: 'duplicate_uri',
      message: 'DATABASE_URL contains two connection strings pasted together. Clear the field and paste it only once.',
    };
  }

  try {
    const parsed = new URL(rawValue);
    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      return {
        status: 'invalid_format',
        hostType: null,
        hasPassword: false,
        issue: 'missing_protocol',
        message: 'DATABASE_URL must start with postgresql:// or postgres://.',
      };
    }

    if (!parsed.hostname || !parsed.username) {
      return {
        status: 'invalid_format',
        hostType: null,
        hasPassword: Boolean(parsed.password),
        issue: 'incomplete_uri',
        message: 'DATABASE_URL must include a database username and host.',
      };
    }

    const host = parsed.hostname.toLowerCase();
    const hostType: 'supabase_pooler' | 'supabase_direct' | 'postgres' = host.includes(
      'pooler.supabase.com'
    )
      ? 'supabase_pooler'
      : host.endsWith('.supabase.co')
        ? 'supabase_direct'
        : 'postgres';

    const rawPassword = parsed.password || '';
    const hasPlaceholder =
      rawPassword.includes('[YOUR-DATABASE-PASSWORD]') ||
      rawPassword.includes('YOUR-DATABASE-PASSWORD');
    const hasPassword = Boolean(rawPassword && !hasPlaceholder);

    if (!hasPassword) {
      return {
        status: 'invalid_format',
        hostType,
        hasPassword: false,
        issue: 'placeholder_or_empty_password',
        message: 'DATABASE_URL is missing a real database password (placeholder detected or empty).',
      };
    }

    if (rawPassword.startsWith('[') && rawPassword.endsWith(']')) {
      return {
        status: 'invalid_format',
        hostType,
        hasPassword: true,
        issue: 'bracketed_password',
        message: 'Remove square brackets [ ] around the database password in DATABASE_URL.',
      };
    }

    return {
      status: 'valid',
      hostType,
      hasPassword: true,
      issue: null,
      message: `Valid PostgreSQL URI (${hostType.replace('_', ' ')}).`,
    };
  } catch {
    const startsPostgres =
      rawValue.startsWith('postgresql://') || rawValue.startsWith('postgres://');
    const hasBrackets = rawValue.includes('[') || rawValue.includes(']');
    const issue = startsPostgres
      ? hasBrackets
        ? 'bracketed_password'
        : 'unencoded_special_chars'
      : 'missing_protocol';
    const message = startsPostgres
      ? hasBrackets
        ? 'Remove square brackets [ ] around the database password in DATABASE_URL.'
        : 'DATABASE_URL starts with postgresql:// but could not be parsed—URL-encode special characters in the password (e.g. @ as %40, # as %23, ? as %3F).'
      : 'DATABASE_URL does not start with postgresql:// (looks like a plain password or non-URI value).';
    return {
      status: 'invalid_format',
      hostType: null,
      hasPassword: false,
      issue,
      message,
    };
  }
}

export function getSupabaseConfig() {
  const rawServerUrl = getEnv('SUPABASE_URL');
  const rawViteUrl = getEnv('VITE_SUPABASE_URL');
  const serverUrlValid = isValidHttpUrl(rawServerUrl);
  const viteUrlValid = isValidHttpUrl(rawViteUrl);

  const url = serverUrlValid ? rawServerUrl : viteUrlValid ? rawViteUrl : '';
  const urlSource: 'SUPABASE_URL' | 'VITE_SUPABASE_URL' | 'none' = serverUrlValid
    ? 'SUPABASE_URL'
    : viteUrlValid
      ? 'VITE_SUPABASE_URL'
      : 'none';
  const invalidServerUrl = Boolean(rawServerUrl && !serverUrlValid);

  const rawServerPub = getEnv('SUPABASE_PUBLISHABLE_KEY');
  const rawVitePub = getEnv('VITE_SUPABASE_PUBLISHABLE_KEY');
  const serverPubCheck = classifyPublishableKey(rawServerPub);
  const vitePubCheck = classifyPublishableKey(rawVitePub);
  const publishableKey =
    serverPubCheck.status === 'valid'
      ? rawServerPub
      : vitePubCheck.status === 'valid'
        ? rawVitePub
        : '';
  const publishableKeyCheck =
    serverPubCheck.status === 'valid'
      ? serverPubCheck
      : vitePubCheck.status === 'valid'
        ? vitePubCheck
        : rawServerPub || rawVitePub
          ? { status: 'invalid_format' as const, format: 'unknown' as const }
          : { status: 'missing' as const, format: 'none' as const };

  const secretKey = getEnv('SUPABASE_SECRET_KEY');
  const secretKeyCheck = classifySecretKey(secretKey);

  const databaseUrl = getEnv('DATABASE_URL');
  const databaseUrlCheck = validateDatabaseUrl(databaseUrl);

  const jwksUrl = getEnv('SUPABASE_JWKS_URL');

  return {
    url,
    urlSource,
    invalidServerUrl,
    publishableKey,
    secretKey,
    hasSecretKey: Boolean(secretKey),
    hasDatabaseUrl: Boolean(databaseUrl),
    jwksUrl,
    isConfigured: Boolean(url && publishableKey),
    validation: {
      supabaseUrl: {
        status: url ? ('valid' as const) : rawServerUrl || rawViteUrl ? ('invalid' as const) : ('missing' as const),
        source: urlSource,
      },
      publishableKey: publishableKeyCheck,
      secretKey: secretKeyCheck,
      databaseUrl: databaseUrlCheck,
    },
  };
}

let cachedPublicClient: SupabaseClient | null = null;
let cachedPublicCacheKey = '';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAdminCacheKey = '';

export function getSupabasePublicClient(): SupabaseClient | null {
  const { url, publishableKey } = getSupabaseConfig();
  if (!url || !publishableKey) return null;
  const cacheKey = `${url}::${publishableKey}`;
  if (cachedPublicClient && cachedPublicCacheKey === cacheKey) {
    return cachedPublicClient;
  }
  cachedPublicClient = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedPublicCacheKey = cacheKey;
  return cachedPublicClient;
}

/**
 * Server-side privileged Supabase client initialized with @supabase/supabase-js createClient().
 * Never import or expose this module or key to browser bundles.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const { url, secretKey, validation } = getSupabaseConfig();
  if (!url || !secretKey || validation.secretKey.status !== 'valid') {
    return null;
  }
  const cacheKey = `${url}::${secretKey}`;
  if (cachedAdminClient && cachedAdminCacheKey === cacheKey) {
    return cachedAdminClient;
  }
  cachedAdminClient = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedAdminCacheKey = cacheKey;
  return cachedAdminClient;
}

export interface SupabaseHealthResult {
  configured: boolean;
  reachable: boolean;
  hasSecretKey: boolean;
  hasDatabaseUrl: boolean;
  projectUrl: string | null;
  exposedTables: string[];
  sampleTable: string | null;
  sampleRows: Record<string, unknown>[];
  validation: ReturnType<typeof getSupabaseConfig>['validation'];
  connections: {
    publicApi: {
      connected: boolean;
      jwksReachable: boolean;
      restReachable: boolean;
      message: string;
    };
    secretApi: {
      initializedWithSdk: boolean;
      connected: boolean;
      verifiedVia: string | null;
      storageBucketsCount: number | null;
      message: string;
    };
  };
  note: string;
}

export async function inspectSupabaseHealth(): Promise<SupabaseHealthResult> {
  const cfg = getSupabaseConfig();

  if (!cfg.url) {
    return {
      configured: false,
      reachable: false,
      hasSecretKey: cfg.hasSecretKey,
      hasDatabaseUrl: cfg.hasDatabaseUrl,
      projectUrl: null,
      exposedTables: [],
      sampleTable: null,
      sampleRows: [],
      validation: cfg.validation,
      connections: {
        publicApi: {
          connected: false,
          jwksReachable: false,
          restReachable: false,
          message: 'Valid SUPABASE_URL is required before connecting.',
        },
        secretApi: {
          initializedWithSdk: false,
          connected: false,
          verifiedVia: null,
          storageBucketsCount: null,
          message: 'Valid SUPABASE_URL is required before initializing admin client.',
        },
      },
      note: cfg.invalidServerUrl
        ? 'SUPABASE_URL is not a valid https:// URL.'
        : 'SUPABASE_URL is missing in environment configuration.',
    };
  }

  try {
    const publicClient = getSupabasePublicClient();
    const adminClient = getSupabaseAdminClient();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    // 1. Verify Auth JWKS endpoint reachability
    const jwksEndpoint = isValidHttpUrl(cfg.jwksUrl)
      ? cfg.jwksUrl
      : `${cfg.url}/auth/v1/.well-known/jwks.json`;
    let jwksReachable = false;
    let tableNames: string[] = [];
    let secretConnected = false;
    let secretVerifiedVia: string | null = null;
    let storageBucketsCount: number | null = null;
    let secretMessage = '';

    try {
      const jwksRes = await fetch(jwksEndpoint, { method: 'GET', signal: controller.signal }).catch(
        () => null
      );
      jwksReachable = Boolean(jwksRes && jwksRes.ok);

      // 2. Verify server-side Secret Key using @supabase/supabase-js createClient() + real API request
      if (cfg.validation.secretKey.status === 'missing') {
        secretMessage = 'SUPABASE_SECRET_KEY is not configured.';
      } else if (cfg.validation.secretKey.status === 'invalid_format') {
        secretMessage =
          'SUPABASE_SECRET_KEY must begin with sb_secret_ (or legacy eyJ token format).';
      } else if (adminClient) {
        // Real Supabase Storage Admin API call via @supabase/supabase-js createClient()
        const { data: buckets, error: storageErr } = await adminClient.storage.listBuckets();
        if (!storageErr && Array.isArray(buckets)) {
          secretConnected = true;
          secretVerifiedVia = 'supabase.storage.listBuckets()';
          storageBucketsCount = buckets.length;
          secretMessage = `Secret key verified via @supabase/supabase-js (${buckets.length} storage bucket(s)).`;
        } else {
          // Also verify via Supabase Auth Admin API in case Storage is restricted/disabled
          const { data: usersData, error: authErr } = await adminClient.auth.admin.listUsers({
            page: 1,
            perPage: 1,
          });
          if (!authErr && usersData) {
            secretConnected = true;
            secretVerifiedVia = 'supabase.auth.admin.listUsers()';
            secretMessage = 'Secret key verified via @supabase/supabase-js Auth Admin API.';
          } else {
            secretConnected = false;
            secretMessage =
              storageErr?.message ||
              authErr?.message ||
              'Supabase rejected the configured SUPABASE_SECRET_KEY.';
          }
        }

        // Discover exposed public tables safely (never send sb_secret_ as Authorization Bearer JWT)
        const openApiHeaders: Record<string, string> = {
          apikey: cfg.secretKey,
          Accept: 'application/openapi+json',
        };
        if (cfg.secretKey.startsWith('eyJ')) {
          openApiHeaders.Authorization = `Bearer ${cfg.secretKey}`;
        }
        const openApiRes = await fetch(`${cfg.url}/rest/v1/`, {
          method: 'GET',
          headers: openApiHeaders,
          signal: controller.signal,
        }).catch(() => null);

        if (openApiRes && openApiRes.ok) {
          const spec = (await openApiRes.json()) as { paths?: Record<string, unknown> };
          tableNames = Object.keys(spec.paths || {})
            .filter((p) => p.startsWith('/') && p.length > 1 && !p.startsWith('/rpc/'))
            .map((p) => p.slice(1));
        }
      }
    } finally {
      clearTimeout(timer);
    }

    // 3. Verify Publishable Client REST API connectivity (always respects RLS)
    const candidateTables =
      tableNames.length > 0 ? tableNames : ['todos', 'ad_campaigns', 'ad_monetization_config'];
    let sampleTable: string | null = null;
    let sampleRows: Record<string, unknown>[] = [];
    let restReachable = false;

    if (publicClient) {
      for (const tbl of candidateTables) {
        const { data, error } = await publicClient.from(tbl).select('*').limit(5);
        if (!error && Array.isArray(data)) {
          restReachable = true;
          sampleTable = tbl;
          sampleRows = data as Record<string, unknown>[];
          if (!tableNames.includes(tbl)) tableNames.push(tbl);
          break;
        }
        if (error && (error.code === 'PGRST205' || error.code === '42501')) {
          restReachable = true;
        }
      }
    }

    const publicConnected = Boolean(publicClient && jwksReachable && restReachable);
    const publicMessage = !publicClient
      ? 'Publishable key is missing or invalid.'
      : publicConnected
        ? 'Publishable client connected (Auth JWKS & REST API verified).'
        : `Publishable client unable to reach Supabase cleanly (JWKS: ${jwksReachable}, REST: ${restReachable}).`;

    const note = !cfg.isConfigured
      ? 'Supabase URL or publishable key is missing or invalid.'
      : !publicConnected && !secretConnected
        ? 'Unable to reach Supabase services cleanly.'
        : sampleTable
          ? `Connected to Supabase. Read ${sampleRows.length} row(s) from "${sampleTable}".`
          : tableNames.length > 0
            ? `Connected to Supabase. Found ${tableNames.length} table(s), guarded by RLS for anon reads.`
            : 'Connected to Supabase (Auth & REST API verified). No public tables found yet.';

    return {
      configured: cfg.isConfigured,
      reachable: publicConnected || secretConnected,
      hasSecretKey: cfg.hasSecretKey,
      hasDatabaseUrl: cfg.hasDatabaseUrl,
      projectUrl: cfg.url,
      exposedTables: tableNames,
      sampleTable,
      sampleRows,
      validation: cfg.validation,
      connections: {
        publicApi: {
          connected: publicConnected,
          jwksReachable,
          restReachable,
          message: publicMessage,
        },
        secretApi: {
          initializedWithSdk: Boolean(adminClient),
          connected: secretConnected,
          verifiedVia: secretVerifiedVia,
          storageBucketsCount,
          message: secretMessage,
        },
      },
      note,
    };
  } catch (err: any) {
    return {
      configured: cfg.isConfigured,
      reachable: false,
      hasSecretKey: cfg.hasSecretKey,
      hasDatabaseUrl: cfg.hasDatabaseUrl,
      projectUrl: cfg.url,
      exposedTables: [],
      sampleTable: null,
      sampleRows: [],
      validation: cfg.validation,
      connections: {
        publicApi: {
          connected: false,
          jwksReachable: false,
          restReachable: false,
          message: err?.message || 'Unable to reach Supabase public API.',
        },
        secretApi: {
          initializedWithSdk: Boolean(getSupabaseAdminClient()),
          connected: false,
          verifiedVia: null,
          storageBucketsCount: null,
          message: err?.message || 'Unable to verify secret key against Supabase.',
        },
      },
      note: err?.message || 'Unable to reach Supabase project.',
    };
  }
}
