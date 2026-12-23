import fs from 'fs';
import path from 'path';
import { Client } from 'pg';
import { fileURLToPath } from 'url';
import { ensureNitroSiteImagesBucket } from '../utils/supabaseStorage';
import { getSupabaseConfig } from './supabaseClient';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');
const STATUS_FILE = path.resolve(__dirname, '../../data/.supabase_setup_result.json');

export interface SupabaseSetupStepResult {
  name: string;
  ok: boolean;
  message: string;
}

export async function runApprovedSupabaseSetupOnce(): Promise<void> {
  const results: SupabaseSetupStepResult[] = [];

  // Step 1: Create public-read Storage bucket for lossless storefront images
  try {
    const bucket = await ensureNitroSiteImagesBucket();
    results.push({
      name: 'storage_bucket_nitro_site_images',
      ok: bucket.ok,
      message: bucket.message,
    });
  } catch (err: any) {
    results.push({
      name: 'storage_bucket_nitro_site_images',
      ok: false,
      message: err?.message || 'Failed to create Storage bucket.',
    });
  }

  // Step 2 & 3: Execute approved SQL migrations over DATABASE_URL
  const cfg = getSupabaseConfig();
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  const cleanedDbUrl =
    (dbUrl.startsWith('"') && dbUrl.endsWith('"') && dbUrl.length >= 2) ||
    (dbUrl.startsWith("'") && dbUrl.endsWith("'") && dbUrl.length >= 2)
      ? dbUrl.slice(1, -1).trim()
      : dbUrl;

  if (cfg.validation.databaseUrl.status !== 'valid' || !cleanedDbUrl) {
    results.push({
      name: 'postgres_migrations',
      ok: false,
      message: cfg.validation.databaseUrl.message || 'DATABASE_URL is not valid.',
    });
  } else {
    const client = new Client({
      connectionString: cleanedDbUrl,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 12000,
    });

    try {
      await client.connect();

      const migrationFiles = [
        '20261219_todos_connection_check.sql',
        '20261219_nitro_station_core.sql',
      ];

      for (const fileName of migrationFiles) {
        const filePath = path.join(MIGRATIONS_DIR, fileName);
        if (!fs.existsSync(filePath)) {
          results.push({
            name: fileName,
            ok: false,
            message: `Migration file not found: ${fileName}`,
          });
          continue;
        }
        const sql = fs.readFileSync(filePath, 'utf8');
        try {
          await client.query('BEGIN');
          await client.query(sql);
          await client.query('COMMIT');
          results.push({
            name: fileName,
            ok: true,
            message: `Applied ${fileName} successfully.`,
          });
        } catch (err: any) {
          await client.query('ROLLBACK').catch(() => {});
          results.push({
            name: fileName,
            ok: false,
            message: err?.message || `Failed to execute ${fileName}.`,
          });
        }
      }

      // Reload PostgREST schema cache so newly created tables are immediately queryable
      await client.query("NOTIFY pgrst, 'reload schema';").catch(() => {});

      const tablesRes = await client.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;"
      );
      const tableList = tablesRes.rows.map((r) => String(r.table_name));
      results.push({
        name: 'verify_public_tables',
        ok: true,
        message: `Found ${tableList.length} public table(s): ${tableList.join(', ')}`,
      });
    } catch (err: any) {
      results.push({
        name: 'postgres_connection',
        ok: false,
        message: err?.message || 'Unable to connect to PostgreSQL using DATABASE_URL.',
      });
    } finally {
      await client.end().catch(() => {});
    }
  }

  try {
    fs.writeFileSync(
      STATUS_FILE,
      JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2),
      'utf8'
    );
  } catch {
    // Non-fatal
  }

  console.log('[SupabaseSetup]', JSON.stringify(results));
}
