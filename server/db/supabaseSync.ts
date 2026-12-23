import { DatabaseSchema } from '../../shared/types';
import { getSupabaseAdminClient } from './supabaseClient';

export interface SupabaseTableSyncCount {
  table: string;
  attempted: number;
  deleted?: number;
  ok: boolean;
  error?: string;
}

export interface SupabaseSyncSummary {
  ok: boolean;
  syncedAt: string;
  tables: SupabaseTableSyncCount[];
}

export interface SupabaseSyncOptions {
  /** If provided, only sync these table names (used for safe initial backfill). */
  onlyTables?: Set<string>;
  /**
   * When true, removes remote rows whose primary keys are absent from the local
   * snapshot (for mutable non-log tables only, guarded against accidental wipes).
   */
  reconcileDeletions?: boolean;
}

export const CORE_TABLE_NAMES = [
  'business_settings',
  'gaming_experiences',
  'equipment_stations',
  'games',
  'pricing_tiers',
  'snacks_and_beverages',
  'site_images',
  'offers',
  'customers',
  'bookings',
  'temporary_holds',
  'audit_logs',
] as const;

export const ADMIN_TABLE_NAMES = [
  // Staff, Roles & Security
  'admin_users',
  'permission_roles',
  'admin_security_config',
  'security_events',
  'device_tokens',
  // Admin Settings Singletons
  'admin_notification_settings',
  'whatsapp_config',
  'referral_settings',
  'expense_category_settings',
  // Operations & Desk
  'booking_items',
  'gaming_sessions',
  'waitlist_entries',
  'blocked_time_slots',
  'maintenance_tickets',
  'slot_inquiries',
  'system_notifications',
  // Inventory & Finance
  'payment_records',
  'inventory_records',
  'stock_movements',
  'expense_records',
  'recurring_expenses',
  'daily_closing_records',
  'report_summaries',
  'offline_daily_revenues',
  'financial_period_snapshots',
  // Loyalty, Referrals & Memberships
  'nitro_rewards',
  'reward_redemptions',
  'credit_transactions',
  'referrals',
  'membership_plans',
  'customer_memberships',
  'membership_transactions',
  // WhatsApp & Notification Preferences
  'whatsapp_messages',
  'notification_preferences',
  'customer_notification_preferences',
  // Advertising & Sponsorships
  'ad_monetization_config',
  'ad_campaigns',
  'ad_revenue_records',
  'ad_daily_stats',
] as const;

export const ALL_MANAGED_TABLES = [...CORE_TABLE_NAMES, ...ADMIN_TABLE_NAMES] as const;

const DELETION_GUARDED_EMPTY_TABLES = new Set([
  'admin_users',
  'permission_roles',
  'customers',
  'bookings',
  'business_settings',
  'gaming_experiences',
  'equipment_stations',
  'games',
  'pricing_tiers',
  'site_images',
]);

let startupCloudSyncReady = false;

export function markStartupCloudSyncReady(): void {
  startupCloudSyncReady = true;
}

export function isStartupCloudSyncReady(): boolean {
  return startupCloudSyncReady;
}

function toValidDate(val: unknown): string | null {
  if (!val || typeof val !== 'string') return null;
  const trimmed = val.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function toValidIsoTimestamp(val: unknown): string {
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return new Date(val).toISOString();
  }
  return new Date().toISOString();
}

function toOptionalIsoTimestamp(val: unknown): string | null {
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return new Date(val).toISOString();
  }
  return null;
}

function toNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toNonNegativeNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function isMissingTableError(errorMessage?: string): boolean {
  if (!errorMessage) return false;
  return (
    errorMessage.includes('schema cache') ||
    errorMessage.includes('does not exist') ||
    errorMessage.includes('PGRST205')
  );
}

function shouldSyncTable(table: string, options?: SupabaseSyncOptions): boolean {
  if (!options?.onlyTables) return true;
  return options.onlyTables.has(table);
}

function dedupeByKey(
  rows: Record<string, unknown>[],
  pk: string
): Record<string, unknown>[] {
  const map = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const key = row[pk];
    if (key === undefined || key === null || String(key).trim() === '') continue;
    map.set(String(key), row);
  }
  return Array.from(map.values());
}

async function upsertRows(
  table: string,
  rawRows: Record<string, unknown>[],
  onConflict = 'id',
  options?: { reconcileDeletions?: boolean; allowDeleteWhenEmpty?: boolean }
): Promise<SupabaseTableSyncCount> {
  const rows = dedupeByKey(rawRows, onConflict);
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return {
      table,
      attempted: rows.length,
      ok: false,
      error: 'Server-side Supabase secret client is not configured.',
    };
  }

  // Chunk into batches of 100 to stay well within PostgREST payload ceilings
  const chunkSize = 100;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await admin.from(table).upsert(chunk, { onConflict });
    if (error) {
      return {
        table,
        attempted: rows.length,
        ok: false,
        error: error.message,
      };
    }
  }

  let deleted = 0;
  const shouldReconcile =
    Boolean(options?.reconcileDeletions) &&
    (rows.length > 0 ||
      (Boolean(options?.allowDeleteWhenEmpty) && !DELETION_GUARDED_EMPTY_TABLES.has(table)));

  if (shouldReconcile) {
    const localKeys = new Set(rows.map((r) => String(r[onConflict])));
    const remoteKeys: string[] = [];
    const pageSize = 1000;
    let from = 0;
    let fetchFailed = false;

    while (true) {
      const { data: existing, error: fetchErr } = await admin
        .from(table)
        .select(onConflict)
        .range(from, from + pageSize - 1);
      if (fetchErr) {
        fetchFailed = true;
        break;
      }
      const batch = (existing || []) as unknown as Record<string, unknown>[];
      for (const item of batch) {
        const key = item[onConflict];
        if (key !== undefined && key !== null) {
          remoteKeys.push(String(key));
        }
      }
      if (batch.length < pageSize) break;
      from += pageSize;
    }

    if (!fetchFailed) {
      const staleKeys = remoteKeys.filter((k) => !localKeys.has(k));
      for (let i = 0; i < staleKeys.length; i += 100) {
        const batch = staleKeys.slice(i, i + 100);
        const { error: delErr } = await admin.from(table).delete().in(onConflict, batch);
        if (!delErr) {
          deleted += batch.length;
        }
      }
    }
  }

  return deleted > 0
    ? { table, attempted: rows.length, deleted, ok: true }
    : { table, attempted: rows.length, ok: true };
}

/**
 * Idempotently syncs ALL 51 Nitro Station tables (12 core + 39 admin/ads) from
 * the in-memory DatabaseSchema into Supabase PostgreSQL via SUPABASE_SECRET_KEY.
 * Every full object is stored in `payload` JSONB so no optional field is lost.
 */
export async function syncDatabaseSnapshotToSupabase(
  data: DatabaseSchema,
  options?: SupabaseSyncOptions
): Promise<SupabaseSyncSummary> {
  const syncedAt = new Date().toISOString();
  const tables: SupabaseTableSyncCount[] = [];
  const reconcile = Boolean(options?.reconcileDeletions);

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      syncedAt,
      tables: [
        {
          table: 'all',
          attempted: 0,
          ok: false,
          error: 'Supabase admin client is not configured.',
        },
      ],
    };
  }

  const push = async (
    table: string,
    rows: Record<string, unknown>[],
    onConflict = 'id',
    allowDelete = false,
    allowDeleteWhenEmpty = false
  ) => {
    if (!shouldSyncTable(table, options)) return;
    if (rows.length === 0 && !allowDeleteWhenEmpty && !reconcile) {
      tables.push({ table, attempted: 0, ok: true });
      return;
    }
    tables.push(
      await upsertRows(table, rows, onConflict, {
        reconcileDeletions: reconcile && allowDelete,
        allowDeleteWhenEmpty,
      })
    );
  };

  // ==================== 12 CORE TABLES ====================
  const experiences = data.gamingExperiences || [];
  const validExpIds = new Set(experiences.map((e) => e.id));

  if (data.businessSettings) {
    const s = data.businessSettings as any;
    await push('business_settings', [
      {
        id: s.id || 'biz_nitro_main',
        business_name: s.businessName || 'The Nitro Station – Gaming Adda',
        tagline: s.tagline ?? null,
        phone: s.phone ?? null,
        whatsapp_number: s.whatsappNumber ?? s.phone ?? null,
        email: s.supportEmail ?? s.email ?? null,
        address:
          typeof s.address === 'string'
            ? s.address
            : s.address?.fullFormatted ?? null,
        city: s.address?.city ?? s.city ?? null,
        opening_hour: s.openingTime ?? null,
        closing_hour: s.closingTime ?? null,
        payload: s,
      },
    ]);
  }

  await push(
    'gaming_experiences',
    experiences.map((e: any, idx: number) => ({
      id: e.id,
      slug: e.slug || e.id,
      name: e.name || 'Experience',
      tagline: e.tagline ?? null,
      description: e.description ?? null,
      image: e.image ?? null,
      active: e.isActive !== false,
      sort_order: typeof e.sortOrder === 'number' ? e.sortOrder : idx,
      payload: e,
    })),
    'id',
    true
  );

  await push(
    'equipment_stations',
    (data.equipmentStations || []).map((st: any) => ({
      id: st.id,
      experience_id: validExpIds.has(st.experienceId) ? st.experienceId : null,
      name: st.name || st.id,
      status: st.status || 'AVAILABLE',
      active: st.isActive !== false,
      payload: st,
    })),
    'id',
    true
  );

  await push(
    'games',
    (data.games || []).map((g: any) => ({
      id: g.id,
      slug: g.slug || g.id,
      name: g.name || g.id,
      platform: g.platform ?? null,
      genre: g.genre ?? null,
      image: g.image ?? null,
      active: g.isActive !== false,
      featured: Boolean(g.featured),
      payload: g,
    })),
    'id',
    true
  );

  await push(
    'pricing_tiers',
    (data.pricingTiers || []).map((p: any) => ({
      id: p.id,
      experience_id: validExpIds.has(p.experienceId) ? p.experienceId : null,
      title: p.title || p.id,
      rate_per_unit: toNonNegativeNumber(p.ratePerUnit, 0),
      active: p.isActive !== false,
      payload: p,
    })),
    'id',
    true
  );

  await push(
    'snacks_and_beverages',
    (data.snacksAndBeverages || []).map((sn: any) => ({
      id: sn.id,
      name: sn.name || sn.id,
      category: sn.category ?? null,
      price: toNonNegativeNumber(sn.price, 0),
      stock_quantity: Math.floor(toNonNegativeNumber(sn.stockQuantity ?? sn.stock ?? 0, 0)),
      active: sn.isAvailable !== false && sn.isActive !== false,
      payload: sn,
    })),
    'id',
    true,
    true
  );

  await push(
    'site_images',
    (data.siteImages || []).map((img: any) => ({
      id: img.id,
      category: img.category || 'OTHER',
      item_type: img.itemType ?? null,
      item_id: img.itemId ?? null,
      title: img.title || img.id,
      image_url: img.imageUrl || '',
      default_image_url: img.defaultImageUrl ?? null,
      is_custom_uploaded: Boolean(img.isCustomUploaded),
      storage_path: img.storagePath ?? null,
      file_type: img.fileType ?? null,
      original_format: img.originalFormat ?? null,
      output_format: img.outputFormat ?? null,
      compression_mode: img.compressionMode ?? null,
      original_size_bytes:
        typeof img.originalSizeBytes === 'number' ? Math.round(img.originalSizeBytes) : null,
      saved_size_bytes:
        typeof img.savedSizeBytes === 'number' ? Math.round(img.savedSizeBytes) : null,
      savings_percent: typeof img.savingsPercent === 'number' ? img.savingsPercent : null,
      width: typeof img.width === 'number' ? Math.round(img.width) : null,
      height: typeof img.height === 'number' ? Math.round(img.height) : null,
      has_alpha: typeof img.hasAlpha === 'boolean' ? img.hasAlpha : null,
      active: img.active !== false,
      updated_by: img.updatedBy ?? null,
      created_at: toValidIsoTimestamp(img.createdAt),
    })),
    'id',
    true
  );

  const offers = ((data as any).offers || (data as any).offerDiscounts || []) as any[];
  await push(
    'offers',
    offers.map((o: any) => ({
      id: o.id,
      code: o.code ?? null,
      title: o.title || o.name || o.id,
      active: Boolean(o.active ?? o.isActive),
      show_on_website: Boolean(o.showOnWebsite ?? o.isPublic ?? false),
      start_date: toValidDate(o.startDate ?? o.validFrom),
      end_date: toValidDate(o.endDate ?? o.validTo),
      payload: o,
    })),
    'id',
    true,
    true
  );

  const seenPhones = new Set<string>();
  const validCustomerIds = new Set<string>();
  const dedupedCustomers: Record<string, unknown>[] = [];
  for (const c of (data.customers || []) as any[]) {
    if (!c?.id || !c?.phone) continue;
    const phoneKey = String(c.phone).trim();
    if (seenPhones.has(phoneKey)) continue;
    seenPhones.add(phoneKey);
    validCustomerIds.add(c.id);
    dedupedCustomers.push({
      id: c.id,
      name: c.name || 'Customer',
      phone: phoneKey,
      email: c.email ?? null,
      nitro_credits: toNumber(c.nitroCredits, 0),
      payload: c,
      created_at: toValidIsoTimestamp(c.createdAt),
    });
  }
  await push('customers', dedupedCustomers, 'id', false);

  const seenBookingRefs = new Set<string>();
  const bookingRows: Record<string, unknown>[] = [];
  for (const b of (data.bookings || []) as any[]) {
    if (!b?.id) continue;
    let bookingRef = String(b.bookingCode || b.bookingRef || b.id).trim();
    if (seenBookingRefs.has(bookingRef)) {
      bookingRef = `${bookingRef}_${b.id.slice(-4)}`;
    }
    seenBookingRefs.add(bookingRef);
    const rawTotal = b.pricing?.totalAmount ?? b.pricing?.grandTotal ?? b.totalAmount ?? 0;
    bookingRows.push({
      id: b.id,
      booking_ref: bookingRef,
      customer_id: validCustomerIds.has(b.customerId) ? b.customerId : null,
      experience_id: validExpIds.has(b.experienceId) ? b.experienceId : null,
      booking_date: toValidDate(b.date) || new Date().toISOString().slice(0, 10),
      start_time: String(b.startTime || '00:00'),
      end_time: b.endTime ?? null,
      status: String(b.status || 'PENDING'),
      total_amount: toNonNegativeNumber(rawTotal, 0),
      payment_status: String(b.paymentStatus || b.pricing?.paymentStatus || 'PENDING'),
      payload: b,
      created_at: toValidIsoTimestamp(b.createdAt),
    });
  }
  await push('bookings', bookingRows, 'id', false);

  const seenHoldTokens = new Set<string>();
  const holdRows: Record<string, unknown>[] = [];
  for (const h of (data.temporaryHolds || []) as any[]) {
    const token = String(h?.holdToken || h?.id || '').trim();
    if (!token || seenHoldTokens.has(token)) continue;
    seenHoldTokens.add(token);
    holdRows.push({
      hold_token: token,
      experience_id: validExpIds.has(h.experienceId) ? h.experienceId : null,
      booking_date: toValidDate(h.date) || new Date().toISOString().slice(0, 10),
      start_time: String(h.startTime || '00:00'),
      expires_at: toValidIsoTimestamp(h.expiresAt),
      payload: h,
      created_at: toValidIsoTimestamp(h.createdAt),
    });
  }
  await push('temporary_holds', holdRows, 'hold_token', true, true);

  await push(
    'audit_logs',
    (data.auditLogs || []).map((a: any) => ({
      id: a.id,
      user_id: a.userId ?? null,
      user_name: a.userName ?? null,
      action: String(a.action || 'UNKNOWN'),
      record_type: a.recordType ?? null,
      record_id: a.recordId ?? null,
      details: {
        oldValue: a.oldValue ?? null,
        newValue: a.newValue ?? null,
        ipAddress: a.ipAddress ?? null,
      },
      created_at: toValidIsoTimestamp(a.timestamp || a.createdAt),
    })),
    'id',
    false
  );

  // ==================== 39 NEW ADMIN & ADS TABLES ====================

  // A. Staff, Roles & Security (5)
  await push(
    'admin_users',
    (data.users || []).map((u: any) => ({
      id: u.id,
      username: u.username ?? null,
      email: u.email ?? null,
      phone: u.phone ?? null,
      role_id: u.roleId ?? null,
      role: u.role ?? null,
      status: u.status ?? 'active',
      is_active: u.isActive !== false,
      payload: u,
      created_at: toValidIsoTimestamp(u.createdAt),
    })),
    'id',
    true
  );

  await push(
    'permission_roles',
    (data.permissionRoles || []).map((r: any) => ({
      id: r.id,
      name: r.name || r.id,
      description: r.description ?? null,
      permissions: Array.isArray(r.permissions) ? r.permissions : [],
      payload: r,
    })),
    'id',
    true
  );

  if (data.securitySettings || typeof data.adminBootstrapClaimed === 'boolean') {
    await push('admin_security_config', [
      {
        id: 'main',
        admin_bootstrap_claimed: Boolean(data.adminBootstrapClaimed),
        payload: data.securitySettings || {},
      },
    ]);
  }

  await push(
    'security_events',
    (data.securityEvents || []).map((ev: any) => ({
      id: ev.id,
      severity: ev.severity ?? null,
      category: ev.category ?? null,
      action: String(ev.action || 'UNKNOWN'),
      actor_id: ev.actorId ?? null,
      actor_name: ev.actorName ?? null,
      payload: ev,
      created_at: toValidIsoTimestamp(ev.timestamp || ev.createdAt),
    })),
    'id',
    false
  );

  await push(
    'device_tokens',
    (data.deviceTokens || []).map((dt: any) => ({
      id: dt.id,
      user_id: dt.userId ?? null,
      token: dt.token ?? null,
      platform: dt.platform ?? null,
      is_active: dt.isActive !== false,
      payload: dt,
      created_at: toValidIsoTimestamp(dt.createdAt),
    })),
    'id',
    true,
    true
  );

  // B. Admin Settings Singletons (4)
  if (data.adminNotificationSettings) {
    await push('admin_notification_settings', [
      {
        id: 'main',
        payload: data.adminNotificationSettings,
      },
    ]);
  }

  if (data.whatsAppConfig) {
    const wc = data.whatsAppConfig as any;
    await push('whatsapp_config', [
      {
        id: 'main',
        is_enabled: Boolean(wc.isEnabled),
        auto_reply_enabled: Boolean(wc.autoReplyEnabled),
        display_phone_number: wc.displayPhoneNumber ?? null,
        payload: wc,
      },
    ]);
  }

  if (data.referralSettings) {
    const rs = data.referralSettings as any;
    await push('referral_settings', [
      {
        id: 'main',
        enabled: Boolean(rs.enabled),
        payload: rs,
      },
    ]);
  }

  if (
    Array.isArray(data.customExpenseCategories) ||
    Array.isArray(data.disabledExpenseCategories) ||
    Array.isArray(data.hiddenDefaultExpenseCategories)
  ) {
    await push('expense_category_settings', [
      {
        id: 'main',
        custom_categories: data.customExpenseCategories || [],
        disabled_categories: data.disabledExpenseCategories || [],
        hidden_default_categories: data.hiddenDefaultExpenseCategories || [],
      },
    ]);
  }

  // C. Operations & Desk (7)
  await push(
    'booking_items',
    (data.bookingItems || []).map((bi: any) => ({
      id: bi.id,
      booking_id: bi.bookingId ?? null,
      experience_id: bi.experienceId ?? null,
      payload: bi,
      created_at: toValidIsoTimestamp(bi.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'gaming_sessions',
    (data.gamingSessions || []).map((gs: any) => ({
      id: gs.id,
      booking_id: gs.bookingId ?? null,
      station_id: gs.stationId ?? null,
      status: gs.status ?? null,
      payload: gs,
      created_at: toValidIsoTimestamp(gs.createdAt || gs.startedAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'waitlist_entries',
    (data.waitlistEntries || []).map((w: any) => ({
      id: w.id,
      experience_id: w.experienceId ?? null,
      customer_phone: w.customerPhone ?? null,
      preferred_date: toValidDate(w.date),
      status: w.status ?? null,
      payload: w,
      created_at: toValidIsoTimestamp(w.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'blocked_time_slots',
    (data.blockedTimeSlots || []).map((bt: any) => ({
      id: bt.id,
      experience_id: bt.experienceId ?? null,
      station_id: bt.stationId ?? null,
      slot_date: toValidDate(bt.date),
      start_time: bt.startTime ?? null,
      end_time: bt.endTime ?? null,
      payload: bt,
      created_at: toValidIsoTimestamp(bt.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'maintenance_tickets',
    (data.maintenanceTickets || []).map((mt: any) => ({
      id: mt.id,
      station_id: mt.stationId ?? null,
      priority: mt.priority ?? null,
      status: mt.status ?? null,
      payload: mt,
      created_at: toValidIsoTimestamp(mt.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'slot_inquiries',
    (data.slotInquiries || []).map((si: any) => ({
      id: si.id,
      experience_id: si.experienceId ?? null,
      customer_name: si.customerName ?? null,
      phone: si.phone ?? null,
      preferred_date: toValidDate(si.preferredDate),
      status: si.status ?? 'PENDING',
      payload: si,
      created_at: toValidIsoTimestamp(si.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'system_notifications',
    (data.systemNotifications || []).map((sn: any) => ({
      id: sn.id || sn.notification_id,
      recipient_user_id: sn.recipientUserId ?? sn.recipient_id ?? null,
      recipient_phone: sn.recipientPhone ?? null,
      type: sn.type ?? null,
      priority: sn.priority ?? null,
      is_read: Boolean(sn.read ?? sn.isRead),
      payload: sn,
      created_at: toValidIsoTimestamp(sn.createdAt),
    })),
    'id',
    true,
    true
  );

  // D. Inventory & Finance (9)
  await push(
    'payment_records',
    (data.paymentRecords || []).map((pr: any) => ({
      id: pr.id,
      booking_id: pr.bookingId ?? null,
      booking_code: pr.bookingCode ?? null,
      customer_phone: pr.customerPhone ?? null,
      entry_type: pr.entryType ?? null,
      category: pr.category ?? null,
      amount: toNumber(pr.amount, 0),
      payment_method: pr.paymentMethod ?? null,
      status: pr.status ?? pr.paymentStatus ?? null,
      payload: pr,
      created_at: toValidIsoTimestamp(pr.createdAt || pr.paidAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'inventory_records',
    (data.inventoryRecords || []).map((ir: any) => ({
      id: ir.id,
      item_id: ir.itemId ?? null,
      payload: ir,
    })),
    'id',
    true,
    true
  );

  await push(
    'stock_movements',
    (data.stockMovements || []).map((sm: any) => ({
      id: sm.id,
      product_id: sm.productId ?? sm.itemId ?? null,
      movement_type: sm.movementType ?? null,
      quantity: toNumber(sm.quantity, 0),
      payload: sm,
      created_at: toValidIsoTimestamp(sm.createdAt || sm.timestamp),
    })),
    'id',
    true,
    true
  );

  await push(
    'expense_records',
    (data.expenseRecords || []).map((ex: any) => ({
      id: ex.id,
      expense_code: ex.expenseCode ?? null,
      title: ex.title ?? null,
      category: ex.category ?? null,
      expense_date: toValidDate(ex.date),
      amount: toNonNegativeNumber(ex.amount, 0),
      payment_method: ex.paymentMethod ?? null,
      payment_status: ex.paymentStatus ?? null,
      payload: ex,
      created_at: toValidIsoTimestamp(ex.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'recurring_expenses',
    (data.recurringExpenses || []).map((re: any) => ({
      id: re.id,
      title: re.title ?? null,
      category: re.category ?? null,
      expected_amount: toNonNegativeNumber(re.expectedAmount ?? re.amount, 0),
      is_active: re.isActive !== false,
      payload: re,
      created_at: toValidIsoTimestamp(re.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'daily_closing_records',
    (data.dailyClosingRecords || []).map((dc: any) => ({
      id: dc.id,
      closing_date: toValidDate(dc.closingDate),
      status: dc.status ?? null,
      payload: dc,
      created_at: toValidIsoTimestamp(dc.openedAt || dc.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'report_summaries',
    (data.reportSummaries || []).map((rs: any) => ({
      id: rs.id,
      report_type: rs.type ?? null,
      payload: rs,
      created_at: toValidIsoTimestamp(rs.createdAt || rs.generatedAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'offline_daily_revenues',
    (data.offlineDailyRevenues || []).map((ov: any) => ({
      id: ov.id,
      revenue_date: toValidDate(ov.date),
      amount: toNonNegativeNumber(ov.amount, 0),
      payment_method: ov.paymentMethod ?? null,
      payload: ov,
      created_at: toValidIsoTimestamp(ov.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'financial_period_snapshots',
    (data.financialPeriodSnapshots || []).map((fsn: any) => ({
      id: fsn.id,
      period_type: fsn.periodType ?? null,
      period_key: fsn.periodKey ?? null,
      is_latest: Boolean(fsn.isLatest),
      payload: fsn,
      created_at: toValidIsoTimestamp(fsn.createdAt || fsn.generatedAt),
    })),
    'id',
    true,
    true
  );

  // E. Loyalty, Referrals & Memberships (7)
  await push(
    'nitro_rewards',
    (data.nitroRewards || []).map((rw: any) => ({
      id: rw.id,
      title: rw.title || rw.id,
      category: rw.category ?? null,
      credits_cost: toNonNegativeNumber(rw.creditsCost, 0),
      is_active: rw.isActive !== false,
      payload: rw,
    })),
    'id',
    true
  );

  await push(
    'reward_redemptions',
    (data.rewardRedemptions || []).map((rr: any) => ({
      id: rr.id,
      reward_id: rr.rewardId ?? null,
      customer_phone: rr.customerPhone ?? null,
      status: rr.status ?? null,
      payload: rr,
      created_at: toValidIsoTimestamp(rr.redeemedAt || rr.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'credit_transactions',
    (data.creditTransactions || []).map((ct: any) => ({
      id: ct.id,
      customer_phone: ct.customerPhone ?? null,
      tx_type: ct.type ?? null,
      amount: toNumber(ct.amount, 0),
      payload: ct,
      created_at: toValidIsoTimestamp(ct.createdAt),
    })),
    'id',
    false
  );

  await push(
    'referrals',
    (data.referrals || []).map((rf: any) => ({
      id: rf.id,
      referrer_customer_id: rf.referrerCustomerId ?? null,
      referred_customer_id: rf.referredCustomerId ?? null,
      status: rf.status ?? null,
      payload: rf,
      created_at: toValidIsoTimestamp(rf.registeredAt || rf.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'membership_plans',
    (data.membershipPlans || []).map((mp: any, idx: number) => ({
      id: mp.id,
      name: mp.name || mp.id,
      price: toNonNegativeNumber(mp.price, 0),
      duration_days: Math.max(1, Math.floor(toNonNegativeNumber(mp.durationDays, 30))),
      is_active: mp.isActive !== false,
      sort_order: typeof mp.sortOrder === 'number' ? mp.sortOrder : idx,
      payload: mp,
      created_at: toValidIsoTimestamp(mp.createdAt),
    })),
    'id',
    true
  );

  await push(
    'customer_memberships',
    (data.customerMemberships || []).map((cm: any) => ({
      id: cm.id,
      customer_id: cm.customerId ?? null,
      customer_phone: cm.customerPhone ?? null,
      plan_id: cm.planId ?? null,
      status: cm.status ?? null,
      start_date: toValidDate(cm.startDate),
      expiry_date: toValidDate(cm.expiryDate),
      payload: cm,
      created_at: toValidIsoTimestamp(cm.createdAt),
    })),
    'id',
    true,
    true
  );

  await push(
    'membership_transactions',
    (data.membershipTransactions || []).map((mt: any) => ({
      id: mt.id,
      membership_id: mt.membershipId ?? null,
      customer_id: mt.customerId ?? null,
      plan_id: mt.planId ?? null,
      amount: toNumber(mt.amount, 0),
      action: mt.action ?? null,
      payload: mt,
      created_at: toValidIsoTimestamp(mt.createdAt),
    })),
    'id',
    false
  );

  // F. WhatsApp & Notification Preferences (3)
  await push(
    'whatsapp_messages',
    (data.whatsAppMessages || []).map((wm: any) => ({
      id: wm.id,
      conversation_id: wm.conversationId ?? null,
      direction: wm.direction ?? null,
      customer_phone: wm.customerPhone ?? null,
      booking_id: wm.bookingId ?? null,
      status: wm.status ?? null,
      sent_at: toOptionalIsoTimestamp(wm.timestamp || wm.createdAt),
      payload: wm,
      created_at: toValidIsoTimestamp(wm.timestamp || wm.createdAt),
    })),
    'id',
    false
  );

  await push(
    'notification_preferences',
    (data.notificationPreferences || []).map((np: any) => ({
      user_id: np.userId,
      payload: np,
    })),
    'user_id',
    true,
    true
  );

  await push(
    'customer_notification_preferences',
    (data.customerNotificationPreferences || []).map((cp: any) => ({
      customer_phone: cp.customerPhone,
      payload: cp,
    })),
    'customer_phone',
    true,
    true
  );

  // G. Advertising & Sponsorships (4 hardened tables)
  if (data.adMonetizationConfig) {
    const ac = data.adMonetizationConfig as any;
    const rawPubId = String(ac.publisherId || '').trim();
    const validPubId = /^ca-pub-\d{16}$/.test(rawPubId) ? rawPubId : '';
    const allowedStatuses = new Set(['not_configured', 'pending_review', 'approved', 'paused']);
    const status = allowedStatuses.has(ac.adsenseApprovalStatus)
      ? ac.adsenseApprovalStatus
      : 'not_configured';
    const allowedModes = new Set(['global', 'eea_uk_only']);
    const mode = allowedModes.has(ac.consentRegionMode) ? ac.consentRegionMode : 'global';
    const adsenseEnabled = Boolean(ac.adsenseEnabled && status === 'approved' && validPubId);

    await push('ad_monetization_config', [
      {
        id: 'main',
        adsense_enabled: adsenseEnabled,
        adsense_approval_status: status,
        publisher_id: validPubId,
        require_consent: ac.requireConsent !== false,
        consent_region_mode: mode,
        partner_inquiry_cta: String(ac.partnerInquiryCta || 'Partner with The Nitro Station'),
        placements: ac.placements && typeof ac.placements === 'object' ? ac.placements : {},
        payload: ac,
        updated_by: ac.updatedBy ?? null,
      },
    ]);
  }

  const allowedPlacements = new Set([
    'featured_partners',
    'below_games_banner',
    'between_store_and_pricing',
    'above_location_banner',
    'games_catalogue_footer',
  ]);
  const allowedChannels = new Set(['google_adsense', 'direct_sponsor']);
  const allowedTiers = new Set(['title', 'featured', 'community']);
  const allowedFormats = new Set(['responsive', 'horizontal', 'in_feed', 'card']);
  const allowedBilling = new Set(['pending', 'invoiced', 'paid']);

  const validCampaignIds = new Set<string>();
  const campaignRows: Record<string, unknown>[] = [];
  for (const camp of (data.adCampaigns || []) as any[]) {
    if (!camp?.id) continue;
    const channel = allowedChannels.has(camp.channel) ? camp.channel : 'direct_sponsor';
    const placement = allowedPlacements.has(camp.placement) ? camp.placement : 'featured_partners';
    const dest = String(camp.destinationUrl || '').trim();
    if (!/^https?:\/\//.test(dest)) continue;
    const startDate = toValidDate(camp.startDate) || new Date().toISOString().slice(0, 10);
    const rawEnd = toValidDate(camp.endDate) || startDate;
    const endDate = rawEnd >= startDate ? rawEnd : startDate;
    const sponsorName = String(camp.sponsorName || '').trim();
    const title = String(camp.title || '').trim();
    const description = String(camp.description || '').trim();
    if (sponsorName.length < 2 || title.length < 2 || description.length < 4) continue;
    const rawSlot = String(camp.adSlotId || '').trim();
    const adSlotId = /^\d{6,16}$/.test(rawSlot) ? rawSlot : null;

    validCampaignIds.add(camp.id);
    campaignRows.push({
      id: camp.id,
      channel,
      placement,
      sponsor_name: sponsorName.slice(0, 120),
      title: title.slice(0, 160),
      tagline: camp.tagline ? String(camp.tagline).slice(0, 180) : null,
      description: description.slice(0, 600),
      cta_label: String(camp.ctaLabel || 'Learn more').trim().slice(0, 48) || 'Learn more',
      destination_url: dest,
      logo_url: camp.logoUrl ?? null,
      banner_url: camp.bannerUrl ?? null,
      tier: allowedTiers.has(camp.tier) ? camp.tier : 'featured',
      ad_slot_id: adSlotId,
      ad_format: allowedFormats.has(camp.adFormat) ? camp.adFormat : 'responsive',
      start_date: startDate,
      end_date: endDate,
      is_active: Boolean(camp.isActive),
      priority: Math.min(1000, Math.max(0, Math.floor(toNonNegativeNumber(camp.priority, 10)))),
      impressions: Math.floor(toNonNegativeNumber(camp.impressions, 0)),
      clicks: Math.floor(toNonNegativeNumber(camp.clicks, 0)),
      revenue_amount: toNonNegativeNumber(camp.revenueAmount, 0),
      revenue_currency: String(camp.revenueCurrency || 'INR'),
      billing_status: allowedBilling.has(camp.billingStatus) ? camp.billingStatus : 'pending',
      contract_notes: camp.contractNotes ?? null,
      payload: camp,
      created_by: camp.createdBy ?? null,
      created_at: toValidIsoTimestamp(camp.createdAt),
    });
  }
  await push('ad_campaigns', campaignRows, 'id', true, true);

  const allowedAdPayMethods = new Set(['UPI', 'Bank Transfer', 'Cash', 'Cheque', 'Other']);
  const allowedRevStatuses = new Set(['paid', 'pending', 'invoiced']);
  const adRevRows: Record<string, unknown>[] = [];
  for (const rev of (data.adRevenueRecords || []) as any[]) {
    if (!rev?.id) continue;
    const amount = Number(rev.amount);
    const sponsorName = String(rev.sponsorName || '').trim();
    if (!Number.isFinite(amount) || amount <= 0 || sponsorName.length < 2) continue;
    adRevRows.push({
      id: rev.id,
      campaign_id: validCampaignIds.has(rev.campaignId) ? rev.campaignId : null,
      sponsor_name: sponsorName.slice(0, 120),
      amount,
      currency: String(rev.currency || 'INR'),
      payment_method: allowedAdPayMethods.has(rev.paymentMethod) ? rev.paymentMethod : 'Other',
      invoice_ref: rev.invoiceRef ?? null,
      received_date: toValidDate(rev.receivedDate) || new Date().toISOString().slice(0, 10),
      status: allowedRevStatuses.has(rev.status) ? rev.status : 'paid',
      notes: rev.notes ?? null,
      payload: rev,
      recorded_by: String(rev.recordedBy || 'admin'),
      created_at: toValidIsoTimestamp(rev.createdAt),
    });
  }
  await push('ad_revenue_records', adRevRows, 'id', true, true);

  const adDailyRows: Record<string, unknown>[] = [];
  for (const ds of (data.adDailyStats || []) as any[]) {
    const statDate = toValidDate(ds?.date);
    if (!statDate) continue;
    adDailyRows.push({
      stat_date: statDate,
      impressions: Math.floor(toNonNegativeNumber(ds.impressions, 0)),
      clicks: Math.floor(toNonNegativeNumber(ds.clicks, 0)),
      payload: ds,
    });
  }
  await push('ad_daily_stats', adDailyRows, 'stat_date', true, true);

  const ok = tables.every((t) => t.ok);
  return { ok, syncedAt, tables };
}

let syncTimer: NodeJS.Timeout | null = null;
let syncInFlight = false;
let pendingData: DatabaseSchema | null = null;

/**
 * Debounced non-blocking background sync invoked after database.persist().
 * Skips deletion reconciliation until startup cloud restore/backfill completes.
 */
export function scheduleSupabaseSync(data: DatabaseSchema, delayMs = 1500): void {
  if (!getSupabaseAdminClient()) return;
  pendingData = data;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    if (syncInFlight || !pendingData) return;
    const snapshot = pendingData;
    pendingData = null;
    syncInFlight = true;
    syncDatabaseSnapshotToSupabase(snapshot, {
      reconcileDeletions: startupCloudSyncReady,
    })
      .then((res) => {
        if (!res.ok) {
          const failed = res.tables.filter((t) => !t.ok && !isMissingTableError(t.error));
          if (failed.length > 0) {
            console.warn('[SupabaseSync] Partial sync issues:', failed);
          }
        }
      })
      .catch((err) => {
        console.warn('[SupabaseSync] Sync error:', err?.message || err);
      })
      .finally(() => {
        syncInFlight = false;
        if (pendingData) {
          scheduleSupabaseSync(pendingData, delayMs);
        }
      });
  }, delayMs);
  syncTimer.unref?.();
}

/**
 * Fetches exact live row counts for all 51 Nitro Station tables + todos check table.
 * Returns `null` for tables that have not been created yet (no row data exposed).
 */
export async function getSupabaseTableCounts(): Promise<Record<string, number | null>> {
  const admin = getSupabaseAdminClient();
  if (!admin) return {};

  const names = [...ALL_MANAGED_TABLES, 'todos'];
  const entries = await Promise.all(
    names.map(async (name) => {
      const { count, error } = await admin
        .from(name)
        .select('*', { count: 'exact', head: true });
      return [name, error || typeof count !== 'number' ? null : count] as const;
    })
  );

  return Object.fromEntries(entries);
}

export interface SupabaseRestoreSummary {
  ok: boolean;
  restoredAt: string;
  restoredCounts: Record<string, number>;
  errors: string[];
  missingTables?: string[];
}

async function fetchAllTableRows(
  table: string,
  pageSize = 500
): Promise<{ rows: Record<string, any>[]; error?: string; missing?: boolean }> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return { rows: [], error: 'Supabase admin client is not configured.' };
  }

  const all: Record<string, any>[] = [];
  let from = 0;
  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await admin.from(table).select('*').range(from, to);
    if (error) {
      return {
        rows: all,
        error: `${table}: ${error.message}`,
        missing: isMissingTableError(error.message),
      };
    }
    const batch = (data || []) as Record<string, any>[];
    all.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }
  return { rows: all };
}

function extractPayloads(
  rows: Record<string, any>[],
  requireId = true
): any[] {
  return rows
    .map((r) => r.payload)
    .filter((p): p is any => Boolean(p && typeof p === 'object' && (!requireId || p.id)));
}

/**
 * Restores all populated Nitro Station tables (core + admin/staff/security/
 * operations/finance/loyalty/memberships/whatsapp/ads) from Supabase back into
 * memory. Never overwrites a local collection when its remote table is empty,
 * missing, or unreachable.
 */
export async function restoreDatabaseFromSupabase(
  currentData: DatabaseSchema
): Promise<SupabaseRestoreSummary> {
  const restoredAt = new Date().toISOString();
  const restoredCounts: Record<string, number> = {};
  const errors: string[] = [];
  const missingTables: string[] = [];

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      restoredAt,
      restoredCounts,
      errors: ['Server-side Supabase secret client is not configured.'],
    };
  }

  const resultsArray = await Promise.all(
    ALL_MANAGED_TABLES.map(async (name) => [name, await fetchAllTableRows(name)] as const)
  );
  const resMap = new Map(resultsArray);

  for (const [name, res] of resMap.entries()) {
    if (res.missing) {
      missingTables.push(name);
    } else if (res.error) {
      errors.push(res.error);
    }
  }

  const getRows = (name: string) => resMap.get(name as any)?.rows || [];

  const restoreArray = (
    table: string,
    assign: (items: any[]) => void,
    options?: { sortBy?: (a: any, b: any) => number; requireId?: boolean }
  ) => {
    const rows = getRows(table);
    if (rows.length === 0) return;
    const items = extractPayloads(rows, options?.requireId ?? true);
    if (items.length === 0) return;
    if (options?.sortBy) items.sort(options.sortBy);
    assign(items);
    restoredCounts[table] = items.length;
  };

  // ==================== 12 CORE TABLES ====================
  const settingsRows = getRows('business_settings');
  if (settingsRows.length > 0) {
    const mainRow =
      settingsRows.find((r) => r.id === 'biz_nitro_main') || settingsRows[0];
    if (mainRow?.payload && typeof mainRow.payload === 'object') {
      currentData.businessSettings = {
        ...currentData.businessSettings,
        ...mainRow.payload,
      };
      restoredCounts.business_settings = 1;
    }
  }

  restoreArray(
    'gaming_experiences',
    (items) => (currentData.gamingExperiences = items),
    { sortBy: (a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) }
  );
  restoreArray('equipment_stations', (items) => (currentData.equipmentStations = items));
  restoreArray(
    'games',
    (items) => (currentData.games = items),
    { sortBy: (a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) }
  );
  restoreArray(
    'pricing_tiers',
    (items) => (currentData.pricingTiers = items),
    { sortBy: (a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) }
  );
  restoreArray(
    'snacks_and_beverages',
    (items) => (currentData.snacksAndBeverages = items),
    { sortBy: (a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) }
  );

  const siteImagesRows = getRows('site_images');
  if (siteImagesRows.length > 0) {
    currentData.siteImages = siteImagesRows.map((r) => ({
      id: r.id,
      category: r.category,
      itemType: r.item_type ?? undefined,
      itemId: r.item_id ?? undefined,
      title: r.title,
      imageUrl: r.image_url || '',
      defaultImageUrl: r.default_image_url ?? undefined,
      isCustomUploaded: Boolean(r.is_custom_uploaded),
      storagePath: r.storage_path ?? undefined,
      fileType: r.file_type ?? undefined,
      originalFormat: r.original_format ?? undefined,
      outputFormat: r.output_format ?? undefined,
      compressionMode: r.compression_mode ?? undefined,
      originalSizeBytes:
        r.original_size_bytes !== null && r.original_size_bytes !== undefined
          ? Number(r.original_size_bytes)
          : undefined,
      savedSizeBytes:
        r.saved_size_bytes !== null && r.saved_size_bytes !== undefined
          ? Number(r.saved_size_bytes)
          : undefined,
      savingsPercent:
        r.savings_percent !== null && r.savings_percent !== undefined
          ? Number(r.savings_percent)
          : undefined,
      width: typeof r.width === 'number' ? r.width : undefined,
      height: typeof r.height === 'number' ? r.height : undefined,
      hasAlpha: typeof r.has_alpha === 'boolean' ? r.has_alpha : undefined,
      active: r.active !== false,
      updatedBy: r.updated_by ?? undefined,
      createdAt: r.created_at || restoredAt,
      updatedAt: r.updated_at || restoredAt,
    }));
    restoredCounts.site_images = currentData.siteImages.length;
  }

  restoreArray('offers', (items) => ((currentData as any).offers = items));
  restoreArray('customers', (items) => (currentData.customers = items));
  restoreArray('bookings', (items) => (currentData.bookings = items));
  restoreArray(
    'temporary_holds',
    (items) => (currentData.temporaryHolds = items),
    { requireId: false }
  );

  const auditRows = getRows('audit_logs');
  if (auditRows.length > 0) {
    const items = auditRows.map((r) => ({
      id: r.id,
      userId: r.user_id || '',
      userName: r.user_name || '',
      action: r.action,
      recordType: r.record_type || 'settings',
      recordId: r.record_id || '',
      oldValue: r.details?.oldValue ?? undefined,
      newValue: r.details?.newValue ?? undefined,
      timestamp: r.created_at || restoredAt,
      ipAddress: r.details?.ipAddress ?? undefined,
    }));
    items.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    currentData.auditLogs = items as any;
    restoredCounts.audit_logs = items.length;
  }

  // ==================== 39 NEW ADMIN & ADS TABLES ====================

  // A. Staff, Roles & Security
  restoreArray('admin_users', (items) => (currentData.users = items));
  restoreArray('permission_roles', (items) => (currentData.permissionRoles = items));

  const secCfgRows = getRows('admin_security_config');
  if (secCfgRows.length > 0) {
    const main = secCfgRows.find((r) => r.id === 'main') || secCfgRows[0];
    if (main?.payload && typeof main.payload === 'object' && Object.keys(main.payload).length > 0) {
      currentData.securitySettings = {
        ...currentData.securitySettings,
        ...main.payload,
      };
    }
    if (typeof main?.admin_bootstrap_claimed === 'boolean') {
      currentData.adminBootstrapClaimed = main.admin_bootstrap_claimed;
    }
    restoredCounts.admin_security_config = 1;
  }

  restoreArray(
    'security_events',
    (items) => (currentData.securityEvents = items),
    { sortBy: (a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0) }
  );
  restoreArray('device_tokens', (items) => (currentData.deviceTokens = items));

  // B. Admin Settings Singletons
  const notifCfgRows = getRows('admin_notification_settings');
  if (notifCfgRows.length > 0) {
    const main = notifCfgRows.find((r) => r.id === 'main') || notifCfgRows[0];
    if (main?.payload && typeof main.payload === 'object') {
      currentData.adminNotificationSettings = main.payload;
      restoredCounts.admin_notification_settings = 1;
    }
  }

  const waCfgRows = getRows('whatsapp_config');
  if (waCfgRows.length > 0) {
    const main = waCfgRows.find((r) => r.id === 'main') || waCfgRows[0];
    if (main?.payload && typeof main.payload === 'object') {
      currentData.whatsAppConfig = main.payload;
      restoredCounts.whatsapp_config = 1;
    }
  }

  const refCfgRows = getRows('referral_settings');
  if (refCfgRows.length > 0) {
    const main = refCfgRows.find((r) => r.id === 'main') || refCfgRows[0];
    if (main?.payload && typeof main.payload === 'object') {
      currentData.referralSettings = main.payload;
      restoredCounts.referral_settings = 1;
    }
  }

  const expCatRows = getRows('expense_category_settings');
  if (expCatRows.length > 0) {
    const main = expCatRows.find((r) => r.id === 'main') || expCatRows[0];
    if (Array.isArray(main?.custom_categories)) {
      currentData.customExpenseCategories = main.custom_categories;
    }
    if (Array.isArray(main?.disabled_categories)) {
      currentData.disabledExpenseCategories = main.disabled_categories;
    }
    if (Array.isArray(main?.hidden_default_categories)) {
      currentData.hiddenDefaultExpenseCategories = main.hidden_default_categories;
    }
    restoredCounts.expense_category_settings = 1;
  }

  // C. Operations & Desk
  restoreArray('booking_items', (items) => (currentData.bookingItems = items));
  restoreArray('gaming_sessions', (items) => (currentData.gamingSessions = items));
  restoreArray('waitlist_entries', (items) => (currentData.waitlistEntries = items));
  restoreArray('blocked_time_slots', (items) => (currentData.blockedTimeSlots = items));
  restoreArray('maintenance_tickets', (items) => (currentData.maintenanceTickets = items));
  restoreArray(
    'slot_inquiries',
    (items) => (currentData.slotInquiries = items),
    { sortBy: (a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0) }
  );
  restoreArray(
    'system_notifications',
    (items) => (currentData.systemNotifications = items),
    {
      requireId: false,
      sortBy: (a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0),
    }
  );

  // D. Inventory & Finance
  restoreArray('payment_records', (items) => (currentData.paymentRecords = items));
  restoreArray('inventory_records', (items) => (currentData.inventoryRecords = items));
  restoreArray('stock_movements', (items) => (currentData.stockMovements = items));
  restoreArray('expense_records', (items) => (currentData.expenseRecords = items));
  restoreArray('recurring_expenses', (items) => (currentData.recurringExpenses = items));
  restoreArray('daily_closing_records', (items) => (currentData.dailyClosingRecords = items));
  restoreArray('report_summaries', (items) => (currentData.reportSummaries = items));
  restoreArray('offline_daily_revenues', (items) => (currentData.offlineDailyRevenues = items));
  restoreArray(
    'financial_period_snapshots',
    (items) => (currentData.financialPeriodSnapshots = items)
  );

  // E. Loyalty, Referrals & Memberships
  restoreArray('nitro_rewards', (items) => (currentData.nitroRewards = items));
  restoreArray('reward_redemptions', (items) => (currentData.rewardRedemptions = items));
  restoreArray('credit_transactions', (items) => (currentData.creditTransactions = items));
  restoreArray('referrals', (items) => (currentData.referrals = items));
  restoreArray(
    'membership_plans',
    (items) => (currentData.membershipPlans = items),
    { sortBy: (a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) }
  );
  restoreArray('customer_memberships', (items) => (currentData.customerMemberships = items));
  restoreArray(
    'membership_transactions',
    (items) => (currentData.membershipTransactions = items)
  );

  // F. WhatsApp & Notification Preferences
  restoreArray(
    'whatsapp_messages',
    (items) => (currentData.whatsAppMessages = items),
    { sortBy: (a, b) => Date.parse(a.timestamp || 0) - Date.parse(b.timestamp || 0) }
  );
  restoreArray(
    'notification_preferences',
    (items) => (currentData.notificationPreferences = items),
    { requireId: false }
  );
  restoreArray(
    'customer_notification_preferences',
    (items) => (currentData.customerNotificationPreferences = items),
    { requireId: false }
  );

  // G. Advertising & Sponsorships
  const adCfgRows = getRows('ad_monetization_config');
  if (adCfgRows.length > 0) {
    const main = adCfgRows.find((r) => r.id === 'main') || adCfgRows[0];
    if (main?.payload && typeof main.payload === 'object') {
      currentData.adMonetizationConfig = main.payload;
      restoredCounts.ad_monetization_config = 1;
    }
  }
  restoreArray('ad_campaigns', (items) => (currentData.adCampaigns = items));
  restoreArray('ad_revenue_records', (items) => (currentData.adRevenueRecords = items));
  restoreArray(
    'ad_daily_stats',
    (items) => (currentData.adDailyStats = items),
    {
      requireId: false,
      sortBy: (a, b) => String(a.date || '').localeCompare(String(b.date || '')),
    }
  );

  return {
    ok: errors.length === 0,
    restoredAt,
    restoredCounts,
    errors,
    ...(missingTables.length > 0 ? { missingTables } : {}),
  };
}
