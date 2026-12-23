-- ============================================================================
-- THE NITRO STATION – GAMING ADDA
-- Core PostgreSQL Schema (Bookings, Experiences, Games, Pricing, Storefront
-- Images, Offers, Snacks, Customers, Holds & Audit Logs)
--
-- Security design:
-- - RLS is enabled on EVERY table in the public schema.
-- - Public storefront read-only access is granted ONLY to non-sensitive
--   catalog/settings/images/offers tables (never customers, bookings, holds,
--   snacks hidden from storefront, or audit logs).
-- - Server-side Express backend writes using SUPABASE_SECRET_KEY (never sent
--   to browsers).
-- ============================================================================

-- Shared updated_at trigger function (SECURITY INVOKER)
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

-- 1. Business Settings (single-row storefront configuration)
CREATE TABLE IF NOT EXISTS public.business_settings (
  id TEXT PRIMARY KEY DEFAULT 'biz_nitro_main',
  business_name TEXT NOT NULL,
  tagline TEXT,
  phone TEXT,
  whatsapp_number TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  opening_hour TEXT,
  closing_hour TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Gaming Experiences (PS5, Racing Sim, VR, etc.)
CREATE TABLE IF NOT EXISTS public.gaming_experiences (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT,
  description TEXT,
  image TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gaming_experiences_active
  ON public.gaming_experiences (active, sort_order);

-- 3. Equipment Stations (physical consoles/rigs)
CREATE TABLE IF NOT EXISTS public.equipment_stations (
  id TEXT PRIMARY KEY,
  experience_id TEXT REFERENCES public.gaming_experiences(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'AVAILABLE',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_equipment_stations_experience
  ON public.equipment_stations (experience_id, active);

-- 4. Game Library
CREATE TABLE IF NOT EXISTS public.games (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  platform TEXT,
  genre TEXT,
  image TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_games_active_featured
  ON public.games (active, featured);

-- 5. Pricing Tiers
CREATE TABLE IF NOT EXISTS public.pricing_tiers (
  id TEXT PRIMARY KEY,
  experience_id TEXT REFERENCES public.gaming_experiences(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  rate_per_unit NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rate_per_unit >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pricing_tiers_experience
  ON public.pricing_tiers (experience_id, active);

-- 6. Café Snacks & Beverages (Admin/pos-only — hidden from public storefront)
CREATE TABLE IF NOT EXISTS public.snacks_and_beverages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Storefront Site Images (tracks Supabase Storage URLs & lossless stats)
CREATE TABLE IF NOT EXISTS public.site_images (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  item_type TEXT,
  item_id TEXT,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  default_image_url TEXT,
  is_custom_uploaded BOOLEAN NOT NULL DEFAULT FALSE,
  storage_path TEXT,
  file_type TEXT,
  original_format TEXT,
  output_format TEXT,
  compression_mode TEXT,
  original_size_bytes BIGINT,
  saved_size_bytes BIGINT,
  savings_percent NUMERIC(5, 2),
  width INTEGER,
  height INTEGER,
  has_alpha BOOLEAN,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_site_images_category
  ON public.site_images (category, active);

-- 8. Offers & Discounts (only active public offers exposed to storefront)
CREATE TABLE IF NOT EXISTS public.offers (
  id TEXT PRIMARY KEY,
  code TEXT,
  title TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  show_on_website BOOLEAN NOT NULL DEFAULT FALSE,
  start_date DATE,
  end_date DATE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_offers_public
  ON public.offers (active, show_on_website, start_date, end_date);

-- 9. Customers (strictly private — NO public/anon read access)
CREATE TABLE IF NOT EXISTS public.customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  email TEXT,
  nitro_credits NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (phone);

-- 10. Bookings (strictly private — NO public/anon read access)
CREATE TABLE IF NOT EXISTS public.bookings (
  id TEXT PRIMARY KEY,
  booking_ref TEXT UNIQUE NOT NULL,
  customer_id TEXT REFERENCES public.customers(id) ON DELETE SET NULL,
  experience_id TEXT REFERENCES public.gaming_experiences(id) ON DELETE SET NULL,
  booking_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'PENDING',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_date_status
  ON public.bookings (booking_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_bookings_customer
  ON public.bookings (customer_id);

-- 11. Temporary Slot Holds (server-only)
CREATE TABLE IF NOT EXISTS public.temporary_holds (
  hold_token TEXT PRIMARY KEY,
  experience_id TEXT REFERENCES public.gaming_experiences(id) ON DELETE CASCADE,
  booking_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_temporary_holds_expiry
  ON public.temporary_holds (expires_at);

-- 12. Audit Logs (server/admin-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  action TEXT NOT NULL,
  record_type TEXT,
  record_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

-- Attach updated_at triggers
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'business_settings',
    'gaming_experiences',
    'equipment_stations',
    'games',
    'pricing_tiers',
    'snacks_and_beverages',
    'site_images',
    'offers',
    'customers',
    'bookings'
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
-- ROW LEVEL SECURITY (RLS) + Explicit Data API Grants
-- ============================================================================
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gaming_experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.snacks_and_beverages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temporary_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read grants ONLY on non-sensitive storefront tables
GRANT SELECT ON public.business_settings TO anon, authenticated;
GRANT SELECT ON public.gaming_experiences TO anon, authenticated;
GRANT SELECT ON public.games TO anon, authenticated;
GRANT SELECT ON public.pricing_tiers TO anon, authenticated;
GRANT SELECT ON public.site_images TO anon, authenticated;
GRANT SELECT ON public.offers TO anon, authenticated;

-- Storefront read-only policies
DROP POLICY IF EXISTS "public_read_business_settings" ON public.business_settings;
CREATE POLICY "public_read_business_settings"
  ON public.business_settings FOR SELECT TO anon, authenticated
  USING (id = 'biz_nitro_main');

DROP POLICY IF EXISTS "public_read_active_experiences" ON public.gaming_experiences;
CREATE POLICY "public_read_active_experiences"
  ON public.gaming_experiences FOR SELECT TO anon, authenticated
  USING (active = TRUE);

DROP POLICY IF EXISTS "public_read_active_games" ON public.games;
CREATE POLICY "public_read_active_games"
  ON public.games FOR SELECT TO anon, authenticated
  USING (active = TRUE);

DROP POLICY IF EXISTS "public_read_active_pricing" ON public.pricing_tiers;
CREATE POLICY "public_read_active_pricing"
  ON public.pricing_tiers FOR SELECT TO anon, authenticated
  USING (active = TRUE);

DROP POLICY IF EXISTS "public_read_active_site_images" ON public.site_images;
CREATE POLICY "public_read_active_site_images"
  ON public.site_images FOR SELECT TO anon, authenticated
  USING (active = TRUE);

DROP POLICY IF EXISTS "public_read_public_offers" ON public.offers;
CREATE POLICY "public_read_public_offers"
  ON public.offers FOR SELECT TO anon, authenticated
  USING (
    active = TRUE
    AND show_on_website = TRUE
    AND (start_date IS NULL OR CURRENT_DATE >= start_date)
    AND (end_date IS NULL OR CURRENT_DATE <= end_date)
  );
