-- ============================================================================
-- THE NITRO STATION — Advertising & Monetisation Schema + RLS Policies
-- Compatible with existing Supabase PostgreSQL database without touching
-- bookings, holds, customers, or authentication tables.
-- ============================================================================

-- 1. Global AdSense & Placement Configuration (single-row config table)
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
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Policy guard: AdSense cannot be enabled unless approved and publisher_id is supplied
  CONSTRAINT chk_adsense_approved_before_enable CHECK (
    NOT adsense_enabled OR (adsense_approval_status = 'approved' AND publisher_id ~ '^ca-pub-[0-9]{16}$')
  )
);

-- 2. Direct Brand Sponsorships & Ad Campaigns
CREATE TABLE IF NOT EXISTS public.ad_campaigns (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK (channel IN ('google_adsense', 'direct_sponsor')),
  -- Hero and booking flow are permanently excluded at the database level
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
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_campaign_date_range CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_ad_campaigns_active_schedule
  ON public.ad_campaigns (placement, is_active, start_date, end_date, priority DESC);

-- 3. Sponsorship Revenue Ledger (Admin-only financial records)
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
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ad_revenue_received_date
  ON public.ad_revenue_records (received_date DESC);

-- 4. Daily Impression & Click Telemetry Rollup
CREATE TABLE IF NOT EXISTS public.ad_daily_stats (
  stat_date DATE PRIMARY KEY,
  impressions BIGINT NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  clicks BIGINT NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.ad_monetization_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_revenue_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_daily_stats ENABLE ROW LEVEL SECURITY;

-- Public read-only access ONLY to non-sensitive active scheduled campaigns
DROP POLICY IF EXISTS "public_read_active_ad_campaigns" ON public.ad_campaigns;
CREATE POLICY "public_read_active_ad_campaigns"
  ON public.ad_campaigns
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = TRUE
    AND CURRENT_DATE >= start_date
    AND CURRENT_DATE <= end_date
  );

-- Public read-only access to AdSense config (contains only public publisher ID & consent flags)
DROP POLICY IF EXISTS "public_read_ad_config" ON public.ad_monetization_config;
CREATE POLICY "public_read_ad_config"
  ON public.ad_monetization_config
  FOR SELECT
  TO anon, authenticated
  USING (id = 'main');

-- Admin full access gated by verified JWT role claim ('admin' / 'super_admin')
DROP POLICY IF EXISTS "admin_manage_ad_config" ON public.ad_monetization_config;
CREATE POLICY "admin_manage_ad_config"
  ON public.ad_monetization_config
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'))
  WITH CHECK ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'));

DROP POLICY IF EXISTS "admin_manage_ad_campaigns" ON public.ad_campaigns;
CREATE POLICY "admin_manage_ad_campaigns"
  ON public.ad_campaigns
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'))
  WITH CHECK ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'));

-- Financial sponsorship revenue ledger is strictly restricted to admins
DROP POLICY IF EXISTS "admin_only_ad_revenue" ON public.ad_revenue_records;
CREATE POLICY "admin_only_ad_revenue"
  ON public.ad_revenue_records
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'))
  WITH CHECK ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'));

DROP POLICY IF EXISTS "admin_only_ad_daily_stats" ON public.ad_daily_stats;
CREATE POLICY "admin_only_ad_daily_stats"
  ON public.ad_daily_stats
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'))
  WITH CHECK ((auth.jwt() ->> 'role') IN ('admin', 'super_admin'));

-- Safe public view stripping financial fields (revenue_amount, contract_notes, billing_status)
CREATE OR REPLACE VIEW public.public_active_ads AS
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
