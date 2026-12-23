-- ============================================================================
-- THE NITRO STATION – GAMING ADDA
-- Full Admin, Staff, Security, Operations, Finance, Loyalty, Memberships,
-- WhatsApp & Advertising PostgreSQL Schema (39 Dedicated Tables + 1 Safe View)
--
-- Security design:
-- - RLS is enabled on EVERY table in the public schema (zero exceptions).
-- - ALL 37 admin/private tables have NO public/anon/authenticated GRANTs or
--   policies. Only the Express server holding SUPABASE_SECRET_KEY can read or
--   write them (passwords stay hashed; tokens/configs never reach browsers).
-- - Only the 2 public-facing advertising tables (`ad_monetization_config` and
--   `ad_campaigns`) grant read-only SELECT to anon/authenticated with strict
--   row filters. `ad_revenue_records` and `ad_daily_stats` remain strictly
--   private.
-- - `public.public_active_ads` view uses WITH (security_invoker = true) so
--   Postgres never bypasses RLS.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- A. STAFF, ROLES & SECURITY (5 private tables)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_users (
  id TEXT PRIMARY KEY,
  username TEXT,
  email TEXT,
  phone TEXT,
  role_id TEXT,
  role TEXT,
  status TEXT DEFAULT 'active',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_users_username ON public.admin_users (username);
CREATE INDEX IF NOT EXISTS idx_admin_users_active ON public.admin_users (is_active, role_id);

CREATE TABLE IF NOT EXISTS public.permission_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_security_config (
  id TEXT PRIMARY KEY DEFAULT 'main',
  admin_bootstrap_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.security_events (
  id TEXT PRIMARY KEY,
  severity TEXT,
  category TEXT,
  action TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_security_events_created_at
  ON public.security_events (created_at DESC);

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  token TEXT,
  platform TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON public.device_tokens (user_id, is_active);

-- ============================================================================
-- B. ADMIN SETTINGS SINGLETONS (4 private tables)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_notification_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_config (
  id TEXT PRIMARY KEY DEFAULT 'main',
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  auto_reply_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  display_phone_number TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.referral_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expense_category_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  custom_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  disabled_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  hidden_default_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- C. OPERATIONS & DESK (7 private tables)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.booking_items (
  id TEXT PRIMARY KEY,
  booking_id TEXT,
  experience_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_items_booking ON public.booking_items (booking_id);

CREATE TABLE IF NOT EXISTS public.gaming_sessions (
  id TEXT PRIMARY KEY,
  booking_id TEXT,
  station_id TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gaming_sessions_status ON public.gaming_sessions (status);

CREATE TABLE IF NOT EXISTS public.waitlist_entries (
  id TEXT PRIMARY KEY,
  experience_id TEXT,
  customer_phone TEXT,
  preferred_date DATE,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_waitlist_date_status
  ON public.waitlist_entries (preferred_date, status);

CREATE TABLE IF NOT EXISTS public.blocked_time_slots (
  id TEXT PRIMARY KEY,
  experience_id TEXT,
  station_id TEXT,
  slot_date DATE,
  start_time TEXT,
  end_time TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_blocked_slots_date ON public.blocked_time_slots (slot_date);

CREATE TABLE IF NOT EXISTS public.maintenance_tickets (
  id TEXT PRIMARY KEY,
  station_id TEXT,
  priority TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maintenance_status ON public.maintenance_tickets (status, priority);

CREATE TABLE IF NOT EXISTS public.slot_inquiries (
  id TEXT PRIMARY KEY,
  experience_id TEXT,
  customer_name TEXT,
  phone TEXT,
  preferred_date DATE,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_slot_inquiries_created_at
  ON public.slot_inquiries (created_at DESC);

CREATE TABLE IF NOT EXISTS public.system_notifications (
  id TEXT PRIMARY KEY,
  recipient_user_id TEXT,
  recipient_phone TEXT,
  type TEXT,
  priority TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_system_notifications_created_at
  ON public.system_notifications (created_at DESC);

-- ============================================================================
-- D. INVENTORY & FINANCE (9 private tables)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payment_records (
  id TEXT PRIMARY KEY,
  booking_id TEXT,
  booking_code TEXT,
  customer_phone TEXT,
  entry_type TEXT,
  category TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_records_booking ON public.payment_records (booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_created_at
  ON public.payment_records (created_at DESC);

CREATE TABLE IF NOT EXISTS public.inventory_records (
  id TEXT PRIMARY KEY,
  item_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT,
  movement_type TEXT,
  quantity NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at
  ON public.stock_movements (created_at DESC);

CREATE TABLE IF NOT EXISTS public.expense_records (
  id TEXT PRIMARY KEY,
  expense_code TEXT,
  title TEXT,
  category TEXT,
  expense_date DATE,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method TEXT,
  payment_status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expense_records_date
  ON public.expense_records (expense_date DESC, category);

CREATE TABLE IF NOT EXISTS public.recurring_expenses (
  id TEXT PRIMARY KEY,
  title TEXT,
  category TEXT,
  expected_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (expected_amount >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.daily_closing_records (
  id TEXT PRIMARY KEY,
  closing_date DATE,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_daily_closing_date
  ON public.daily_closing_records (closing_date DESC);

CREATE TABLE IF NOT EXISTS public.report_summaries (
  id TEXT PRIMARY KEY,
  report_type TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.offline_daily_revenues (
  id TEXT PRIMARY KEY,
  revenue_date DATE,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_offline_daily_revenues_date
  ON public.offline_daily_revenues (revenue_date DESC);

CREATE TABLE IF NOT EXISTS public.financial_period_snapshots (
  id TEXT PRIMARY KEY,
  period_type TEXT,
  period_key TEXT,
  is_latest BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fin_snapshots_period
  ON public.financial_period_snapshots (period_type, period_key);

-- ============================================================================
-- E. LOYALTY, REFERRALS & MEMBERSHIPS (7 private tables)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.nitro_rewards (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT,
  credits_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (credits_cost >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reward_redemptions (
  id TEXT PRIMARY KEY,
  reward_id TEXT,
  customer_phone TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reward_redemptions_phone
  ON public.reward_redemptions (customer_phone);

CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id TEXT PRIMARY KEY,
  customer_phone TEXT,
  tx_type TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_credit_tx_phone
  ON public.credit_transactions (customer_phone, created_at DESC);

CREATE TABLE IF NOT EXISTS public.referrals (
  id TEXT PRIMARY KEY,
  referrer_customer_id TEXT,
  referred_customer_id TEXT,
  status TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.membership_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  duration_days INTEGER NOT NULL DEFAULT 30 CHECK (duration_days > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_memberships (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  customer_phone TEXT,
  plan_id TEXT,
  status TEXT,
  start_date DATE,
  expiry_date DATE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_memberships_phone
  ON public.customer_memberships (customer_phone, status);

CREATE TABLE IF NOT EXISTS public.membership_transactions (
  id TEXT PRIMARY KEY,
  membership_id TEXT,
  customer_id TEXT,
  plan_id TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  action TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_membership_tx_created_at
  ON public.membership_transactions (created_at DESC);

-- ============================================================================
-- F. WHATSAPP & NOTIFICATION PREFERENCES (3 private tables)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT,
  direction TEXT,
  customer_phone TEXT,
  booking_id TEXT,
  status TEXT,
  sent_at TIMESTAMPTZ,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_conv
  ON public.whatsapp_messages (conversation_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_notification_preferences (
  customer_phone TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- G. ADVERTISING & SPONSORSHIPS (4 hardened tables + 1 security_invoker view)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ad_monetization_config (
  id TEXT PRIMARY KEY DEFAULT 'main',
  adsense_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  adsense_approval_status TEXT NOT NULL DEFAULT 'not_configured'
    CHECK (adsense_approval_status IN ('not_configured', 'pending_review', 'approved', 'paused')),
  publisher_id TEXT NOT NULL DEFAULT ''
    CHECK (publisher_id = '' OR publisher_id ~ '^ca-pub-[0-9]{16}$'),
  require_consent BOOLEAN NOT NULL DEFAULT TRUE,
  consent_region_mode TEXT NOT NULL DEFAULT 'global'
    CHECK (consent_region_mode IN ('global', 'eea_uk_only')),
  partner_inquiry_cta TEXT NOT NULL DEFAULT 'Partner with The Nitro Station',
  placements JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_adsense_approved_before_enable CHECK (
    NOT adsense_enabled OR (adsense_approval_status = 'approved' AND publisher_id ~ '^ca-pub-[0-9]{16}$')
  )
);

CREATE TABLE IF NOT EXISTS public.ad_campaigns (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK (channel IN ('google_adsense', 'direct_sponsor')),
  placement TEXT NOT NULL CHECK (
    placement IN (
      'featured_partners',
      'below_games_banner',
      'between_store_and_pricing',
      'above_location_banner',
      'games_catalogue_footer'
    )
  ),
  sponsor_name TEXT NOT NULL CHECK (char_length(trim(sponsor_name)) BETWEEN 2 AND 120),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  tagline TEXT CHECK (tagline IS NULL OR char_length(tagline) <= 180),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 4 AND 600),
  cta_label TEXT NOT NULL DEFAULT 'Learn more' CHECK (char_length(trim(cta_label)) BETWEEN 2 AND 48),
  destination_url TEXT NOT NULL CHECK (destination_url ~ '^https?://'),
  logo_url TEXT,
  banner_url TEXT,
  tier TEXT NOT NULL DEFAULT 'featured' CHECK (tier IN ('title', 'featured', 'community')),
  ad_slot_id TEXT CHECK (ad_slot_id IS NULL OR ad_slot_id = '' OR ad_slot_id ~ '^[0-9]{6,16}$'),
  ad_format TEXT DEFAULT 'responsive' CHECK (ad_format IN ('responsive', 'horizontal', 'in_feed', 'card')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  priority INTEGER NOT NULL DEFAULT 10 CHECK (priority BETWEEN 0 AND 1000),
  impressions BIGINT NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  clicks BIGINT NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  revenue_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (revenue_amount >= 0),
  revenue_currency TEXT NOT NULL DEFAULT 'INR',
  billing_status TEXT NOT NULL DEFAULT 'pending' CHECK (billing_status IN ('pending', 'invoiced', 'paid')),
  contract_notes TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_campaign_date_range CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_active_schedule
  ON public.ad_campaigns (placement, is_active, start_date, end_date, priority DESC);

CREATE TABLE IF NOT EXISTS public.ad_revenue_records (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES public.ad_campaigns(id) ON DELETE SET NULL,
  sponsor_name TEXT NOT NULL CHECK (char_length(trim(sponsor_name)) BETWEEN 2 AND 120),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'Bank Transfer', 'Cash', 'Cheque', 'Other')),
  invoice_ref TEXT,
  received_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending', 'invoiced')),
  notes TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ad_revenue_received_date
  ON public.ad_revenue_records (received_date DESC);

CREATE TABLE IF NOT EXISTS public.ad_daily_stats (
  stat_date DATE PRIMARY KEY,
  impressions BIGINT NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  clicks BIGINT NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe public view with security_invoker = true (never bypasses RLS)
CREATE OR REPLACE VIEW public.public_active_ads
WITH (security_invoker = true) AS
SELECT
  id,
  channel,
  placement,
  sponsor_name,
  title,
  tagline,
  description,
  cta_label,
  destination_url,
  logo_url,
  banner_url,
  tier,
  ad_slot_id,
  ad_format,
  priority
FROM public.ad_campaigns
WHERE is_active = TRUE
  AND CURRENT_DATE >= start_date
  AND CURRENT_DATE <= end_date
ORDER BY priority DESC, created_at DESC;

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users',
    'permission_roles',
    'admin_security_config',
    'device_tokens',
    'admin_notification_settings',
    'whatsapp_config',
    'referral_settings',
    'expense_category_settings',
    'booking_items',
    'gaming_sessions',
    'waitlist_entries',
    'blocked_time_slots',
    'maintenance_tickets',
    'slot_inquiries',
    'inventory_records',
    'expense_records',
    'recurring_expenses',
    'daily_closing_records',
    'report_summaries',
    'offline_daily_revenues',
    'financial_period_snapshots',
    'nitro_rewards',
    'reward_redemptions',
    'referrals',
    'membership_plans',
    'customer_memberships',
    'notification_preferences',
    'customer_notification_preferences',
    'ad_monetization_config',
    'ad_campaigns',
    'ad_daily_stats'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Enabled on ALL 39 new tables
-- Only ad_monetization_config (main) & active ad_campaigns allow public read.
-- All other 37 tables are strictly private (server SUPABASE_SECRET_KEY only).
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users',
    'permission_roles',
    'admin_security_config',
    'security_events',
    'device_tokens',
    'admin_notification_settings',
    'whatsapp_config',
    'referral_settings',
    'expense_category_settings',
    'booking_items',
    'gaming_sessions',
    'waitlist_entries',
    'blocked_time_slots',
    'maintenance_tickets',
    'slot_inquiries',
    'system_notifications',
    'payment_records',
    'inventory_records',
    'stock_movements',
    'expense_records',
    'recurring_expenses',
    'daily_closing_records',
    'report_summaries',
    'offline_daily_revenues',
    'financial_period_snapshots',
    'nitro_rewards',
    'reward_redemptions',
    'credit_transactions',
    'referrals',
    'membership_plans',
    'customer_memberships',
    'membership_transactions',
    'whatsapp_messages',
    'notification_preferences',
    'customer_notification_preferences',
    'ad_monetization_config',
    'ad_campaigns',
    'ad_revenue_records',
    'ad_daily_stats'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END;
$$;

-- Read-only public storefront access ONLY for active ads & public ad config
GRANT SELECT ON public.ad_monetization_config TO anon, authenticated;
GRANT SELECT ON public.ad_campaigns TO anon, authenticated;
GRANT SELECT ON public.public_active_ads TO anon, authenticated;

DROP POLICY IF EXISTS "public_read_ad_config" ON public.ad_monetization_config;
CREATE POLICY "public_read_ad_config"
  ON public.ad_monetization_config
  FOR SELECT TO anon, authenticated
  USING (id = 'main');

DROP POLICY IF EXISTS "public_read_active_ad_campaigns" ON public.ad_campaigns;
CREATE POLICY "public_read_active_ad_campaigns"
  ON public.ad_campaigns
  FOR SELECT TO anon, authenticated
  USING (
    is_active = TRUE
    AND CURRENT_DATE >= start_date
    AND CURRENT_DATE <= end_date
  );
