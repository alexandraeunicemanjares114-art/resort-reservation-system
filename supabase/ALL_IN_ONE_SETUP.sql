-- ============================================================================
-- Azure Cove Resort & Sanctuary - Phase 2: Initial Relational Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('customer', 'staff', 'owner');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.reservation_status AS ENUM (
    'pending',
    'awaiting_payment',
    'payment_verification',
    'confirmed',
    'checked_in',
    'checked_out',
    'completed',
    'cancelled',
    'rejected'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM (
    'unpaid',
    'partially_paid',
    'awaiting_verification',
    'paid',
    'rejected',
    'refunded'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.availability_status AS ENUM (
    'available',
    'occupied',
    'maintenance',
    'archived'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.reservation_item_type AS ENUM (
    'room',
    'pool',
    'facility',
    'venue',
    'package',
    'service'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- TIMESTAMP TRIGGER HELPER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. USER AND AUTHENTICATION TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  avatar_url TEXT,
  address TEXT,
  theme_preference TEXT NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('light', 'dark', 'system')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  nationality TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL DEFAULT 'Front Desk',
  position TEXT NOT NULL DEFAULT 'Resort Associate',
  hire_date DATE DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  can_create_reservations BOOLEAN NOT NULL DEFAULT TRUE,
  can_verify_payments BOOLEAN NOT NULL DEFAULT TRUE,
  can_manage_checkin_checkout BOOLEAN NOT NULL DEFAULT TRUE,
  can_edit_prices BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_inquiries BOOLEAN NOT NULL DEFAULT TRUE,
  can_record_maintenance BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. RESORT INFORMATION TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resort_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resort_name TEXT NOT NULL DEFAULT 'Azure Cove Resort & Sanctuary',
  tagline TEXT DEFAULT 'Coastal Serenity & Bespoke Hospitality',
  contact_email TEXT NOT NULL DEFAULT 'concierge@azurecove.resort',
  contact_phone TEXT NOT NULL DEFAULT '+63 917 555 0198',
  address TEXT NOT NULL DEFAULT 'Azure Cove Peninsula, El Nido, Palawan',
  check_in_time TEXT NOT NULL DEFAULT '14:00',
  check_out_time TEXT NOT NULL DEFAULT '12:00',
  down_payment_percentage NUMERIC(5,2) NOT NULL DEFAULT 30.00 CHECK (down_payment_percentage >= 0 AND down_payment_percentage <= 100),
  tax_percentage NUMERIC(5,2) NOT NULL DEFAULT 12.00 CHECK (tax_percentage >= 0 AND tax_percentage <= 100),
  cancellation_hours_notice INTEGER NOT NULL DEFAULT 24 CHECK (cancellation_hours_notice >= 0),
  currency TEXT NOT NULL DEFAULT 'PHP',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.room_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  base_rate NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (base_rate >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.room_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  room_number TEXT UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 2 CHECK (capacity > 0),
  rate_per_night NUMERIC(12,2) NOT NULL CHECK (rate_per_night >= 0),
  amenities TEXT[] NOT NULL DEFAULT '{}',
  images TEXT[] NOT NULL DEFAULT '{}',
  status public.availability_status NOT NULL DEFAULT 'available',
  maintenance_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.swimming_pools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  pool_type TEXT NOT NULL DEFAULT 'infinity' CHECK (pool_type IN ('public', 'private', 'infinity', 'kiddie')),
  description TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 20 CHECK (capacity > 0),
  operating_hours TEXT NOT NULL DEFAULT '06:00 AM - 10:00 PM',
  hourly_rate NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (hourly_rate >= 0),
  day_pass_rate NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (day_pass_rate >= 0),
  images TEXT[] NOT NULL DEFAULT '{}',
  status public.availability_status NOT NULL DEFAULT 'available',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Recreation',
  description TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 10 CHECK (capacity > 0),
  operating_hours TEXT NOT NULL DEFAULT '07:00 AM - 09:00 PM',
  rate NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (rate >= 0),
  rate_unit TEXT NOT NULL DEFAULT 'per_session' CHECK (rate_unit IN ('per_hour', 'per_session', 'per_day')),
  images TEXT[] NOT NULL DEFAULT '{}',
  status public.availability_status NOT NULL DEFAULT 'available',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.event_venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  max_capacity INTEGER NOT NULL DEFAULT 100 CHECK (max_capacity > 0),
  base_rate NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (base_rate >= 0),
  amenities TEXT[] NOT NULL DEFAULT '{}',
  available_event_types TEXT[] NOT NULL DEFAULT '{}',
  images TEXT[] NOT NULL DEFAULT '{}',
  status public.availability_status NOT NULL DEFAULT 'available',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.resort_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Hospitality',
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  unit_label TEXT NOT NULL DEFAULT 'per booking',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.resort_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  package_type TEXT NOT NULL DEFAULT 'Day Tour',
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  guest_capacity INTEGER NOT NULL DEFAULT 4 CHECK (guest_capacity > 0),
  duration_label TEXT NOT NULL DEFAULT '1 Day',
  included_services TEXT[] NOT NULL DEFAULT '{}',
  included_facilities TEXT[] NOT NULL DEFAULT '{}',
  images TEXT[] NOT NULL DEFAULT '{}',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. RESERVATION MANAGEMENT TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_code TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reservation_type TEXT NOT NULL DEFAULT 'accommodation' CHECK (reservation_type IN ('accommodation', 'pool', 'facility', 'event', 'package', 'mixed')),
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  guest_count INTEGER NOT NULL DEFAULT 1 CHECK (guest_count > 0),
  event_type TEXT,
  special_requests TEXT,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  down_payment_required NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (down_payment_required >= 0),
  amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status public.reservation_status NOT NULL DEFAULT 'pending',
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  cancellation_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_reservation_dates CHECK (check_out_date >= check_in_date)
);

CREATE TABLE IF NOT EXISTS public.reservation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  item_type public.reservation_item_type NOT NULL,
  item_id UUID NOT NULL,
  item_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  nights_or_units INTEGER NOT NULL DEFAULT 1 CHECK (nights_or_units > 0),
  total_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.reservation_guests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  age_group TEXT NOT NULL DEFAULT 'adult' CHECK (age_group IN ('adult', 'child', 'senior')),
  id_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reservation_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  previous_status public.reservation_status,
  new_status public.reservation_status NOT NULL,
  changed_by UUID REFERENCES public.profiles(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.availability_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  item_type public.reservation_item_type NOT NULL,
  item_id UUID NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  guests_reserved INTEGER NOT NULL DEFAULT 1 CHECK (guests_reserved > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. PAYMENT MANAGEMENT TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  account_name TEXT,
  account_number TEXT,
  instructions TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  payment_method_name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reference_number TEXT,
  status public.payment_status NOT NULL DEFAULT 'awaiting_verification',
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE RESTRICT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  processed_by UUID REFERENCES public.profiles(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'rejected')),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. CUSTOMER MANAGEMENT TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reservation_id UUID REFERENCES public.reservations(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT NOT NULL,
  comment TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  staff_reply TEXT,
  replied_by UUID REFERENCES public.profiles(id),
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. STAFF OPERATIONS TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.maintenance_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('room', 'pool', 'facility', 'venue', 'general')),
  target_id UUID,
  target_name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  reported_by UUID NOT NULL REFERENCES public.profiles(id),
  assigned_to UUID REFERENCES public.profiles(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.check_in_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL UNIQUE REFERENCES public.reservations(id) ON DELETE CASCADE,
  processed_by UUID NOT NULL REFERENCES public.profiles(id),
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  id_verified BOOLEAN NOT NULL DEFAULT TRUE,
  keycard_number TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS public.check_out_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL UNIQUE REFERENCES public.reservations(id) ON DELETE CASCADE,
  processed_by UUID NOT NULL REFERENCES public.profiles(id),
  checked_out_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  extra_charges NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (extra_charges >= 0),
  inspection_notes TEXT
);

-- ----------------------------------------------------------------------------
-- 7. SYSTEM MANAGEMENT TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  action_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'customers', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_rooms_category_status ON public.rooms(category_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_customer ON public.reservations(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reservations_dates_status ON public.reservations(check_in_date, check_out_date, status);
CREATE INDEX IF NOT EXISTS idx_reservation_items_res_id ON public.reservation_items(reservation_id);
CREATE INDEX IF NOT EXISTS idx_reservation_items_item ON public.reservation_items(item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_availability_lookup ON public.availability_schedules(item_type, item_id, start_date, end_date) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_payments_reservation ON public.payments(reservation_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_maintenance_status ON public.maintenance_requests(status, priority);

-- ----------------------------------------------------------------------------
-- UPDATED_AT TRIGGERS
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_customer_profiles_updated_at ON public.customer_profiles;
CREATE TRIGGER trg_customer_profiles_updated_at BEFORE UPDATE ON public.customer_profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_staff_profiles_updated_at ON public.staff_profiles;
CREATE TRIGGER trg_staff_profiles_updated_at BEFORE UPDATE ON public.staff_profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_staff_permissions_updated_at ON public.staff_permissions;
CREATE TRIGGER trg_staff_permissions_updated_at BEFORE UPDATE ON public.staff_permissions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_rooms_updated_at ON public.rooms;
CREATE TRIGGER trg_rooms_updated_at BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_pools_updated_at ON public.swimming_pools;
CREATE TRIGGER trg_pools_updated_at BEFORE UPDATE ON public.swimming_pools FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_facilities_updated_at ON public.facilities;
CREATE TRIGGER trg_facilities_updated_at BEFORE UPDATE ON public.facilities FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_venues_updated_at ON public.event_venues;
CREATE TRIGGER trg_venues_updated_at BEFORE UPDATE ON public.event_venues FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_packages_updated_at ON public.resort_packages;
CREATE TRIGGER trg_packages_updated_at BEFORE UPDATE ON public.resort_packages FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_reservations_updated_at ON public.reservations;
CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_maintenance_updated_at ON public.maintenance_requests;
CREATE TRIGGER trg_maintenance_updated_at BEFORE UPDATE ON public.maintenance_requests FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
-- ============================================================================
-- Azure Cove Resort & Sanctuary - Phase 2: Security Helpers, RLS & Atomic RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SECURITY DEFINER ROLE & PERMISSION HELPERS (Prevent RLS Recursion)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid() AND ur.role = 'owner' AND p.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_or_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('staff', 'owner')
      AND p.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.staff_has_permission(perm_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.app_role;
  v_allowed BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT ur.role INTO v_role
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.user_id = auth.uid() AND p.is_active = TRUE;

  IF v_role = 'owner' THEN
    RETURN TRUE;
  END IF;

  IF v_role <> 'staff' THEN
    RETURN FALSE;
  END IF;

  SELECT CASE perm_name
    WHEN 'can_create_reservations' THEN sp.can_create_reservations
    WHEN 'can_verify_payments' THEN sp.can_verify_payments
    WHEN 'can_manage_checkin_checkout' THEN sp.can_manage_checkin_checkout
    WHEN 'can_edit_prices' THEN sp.can_edit_prices
    WHEN 'can_manage_inquiries' THEN sp.can_manage_inquiries
    WHEN 'can_record_maintenance' THEN sp.can_record_maintenance
    ELSE FALSE
  END INTO v_allowed
  FROM public.staff_permissions sp
  JOIN public.staff_profiles st ON st.user_id = sp.staff_user_id
  WHERE sp.staff_user_id = auth.uid() AND st.is_active = TRUE;

  RETURN COALESCE(v_allowed, FALSE);
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. AUTH USER SIGNUP TRIGGER (Always defaults new signups to 'customer')
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_phone TEXT;
BEGIN
  v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1));
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '');

  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (NEW.id, NEW.email, v_full_name, v_phone)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name);

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.customer_profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. SECURE FIRST-OWNER BOOTSTRAP (Only succeeds when 0 owners exist)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bootstrap_first_owner()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner') THEN
    RAISE EXCEPTION 'An owner account already exists. Ask the owner to provision roles.';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (auth.uid(), 'owner')
  ON CONFLICT (user_id) DO UPDATE SET role = 'owner';

  INSERT INTO public.activity_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'owner', 'owner_bootstrapped', 'user_roles', auth.uid()::text, '{}'::jsonb);

  RETURN TRUE;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resort_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.swimming_pools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resort_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resort_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.check_in_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.check_out_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. RLS POLICIES
-- ----------------------------------------------------------------------------

-- PROFILES
CREATE POLICY "Users view own profile or staff/owner view profiles" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_staff_or_owner());

CREATE POLICY "Users update own profile (excluding active flag)" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_owner())
  WITH CHECK (
    public.is_owner()
    OR (
      id = auth.uid()
      AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

-- USER ROLES
CREATE POLICY "Users read own role; staff/owner read roles" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_or_owner());

CREATE POLICY "Only owner manages user_roles" ON public.user_roles
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- CUSTOMER PROFILES
CREATE POLICY "Customers read/update own customer_profile; staff/owner read" ON public.customer_profiles
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_or_owner());

CREATE POLICY "Customers update own customer_profile" ON public.customer_profiles
  FOR UPDATE USING (user_id = auth.uid() OR public.is_owner())
  WITH CHECK (user_id = auth.uid() OR public.is_owner());

-- STAFF PROFILES & PERMISSIONS
CREATE POLICY "Staff read own staff_profile; owner full access" ON public.staff_profiles
  FOR SELECT USING (user_id = auth.uid() OR public.is_owner() OR public.is_staff_or_owner());

CREATE POLICY "Only owner writes staff_profiles" ON public.staff_profiles
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Staff read own permissions; owner full access" ON public.staff_permissions
  FOR SELECT USING (staff_user_id = auth.uid() OR public.is_owner());

CREATE POLICY "Only owner writes staff_permissions" ON public.staff_permissions
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- RESORT SETTINGS & SYSTEM SETTINGS
CREATE POLICY "Anyone authenticated or anon reads resort_settings" ON public.resort_settings
  FOR SELECT USING (TRUE);

CREATE POLICY "Only owner modifies resort_settings" ON public.resort_settings
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Only owner accesses system_settings" ON public.system_settings
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- CATALOG TABLES (Public read, Owner write; authorized staff can update room prices if permitted)
CREATE POLICY "Public read room_categories" ON public.room_categories FOR SELECT USING (TRUE);
CREATE POLICY "Owner manages room_categories" ON public.room_categories FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Public read rooms" ON public.rooms FOR SELECT USING (TRUE);
CREATE POLICY "Owner inserts/deletes rooms" ON public.rooms FOR INSERT WITH CHECK (public.is_owner());
CREATE POLICY "Owner or authorized staff updates rooms" ON public.rooms FOR UPDATE
  USING (public.is_owner() OR public.staff_has_permission('can_manage_checkin_checkout') OR public.staff_has_permission('can_edit_prices'))
  WITH CHECK (
    public.is_owner()
    OR (
      public.is_staff_or_owner()
      AND (
        public.staff_has_permission('can_edit_prices')
        OR rate_per_night = (SELECT r.rate_per_night FROM public.rooms r WHERE r.id = rooms.id)
      )
    )
  );
CREATE POLICY "Owner deletes rooms" ON public.rooms FOR DELETE USING (public.is_owner());

CREATE POLICY "Public read swimming_pools" ON public.swimming_pools FOR SELECT USING (TRUE);
CREATE POLICY "Owner manages swimming_pools" ON public.swimming_pools FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Public read facilities" ON public.facilities FOR SELECT USING (TRUE);
CREATE POLICY "Owner manages facilities" ON public.facilities FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Public read event_venues" ON public.event_venues FOR SELECT USING (TRUE);
CREATE POLICY "Owner manages event_venues" ON public.event_venues FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Public read resort_services" ON public.resort_services FOR SELECT USING (TRUE);
CREATE POLICY "Owner manages resort_services" ON public.resort_services FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Public read resort_packages" ON public.resort_packages FOR SELECT USING (TRUE);
CREATE POLICY "Owner manages resort_packages" ON public.resort_packages FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- RESERVATIONS & RELATED
CREATE POLICY "Customers view own reservations; staff/owner view all" ON public.reservations
  FOR SELECT USING (customer_id = auth.uid() OR public.is_staff_or_owner());

CREATE POLICY "Owner manages reservations directly" ON public.reservations
  FOR UPDATE USING (public.is_staff_or_owner()) WITH CHECK (public.is_staff_or_owner());

CREATE POLICY "View reservation_items for accessible reservations" ON public.reservation_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.reservations r
      WHERE r.id = reservation_items.reservation_id
        AND (r.customer_id = auth.uid() OR public.is_staff_or_owner())
    )
  );

CREATE POLICY "View reservation_guests for accessible reservations" ON public.reservation_guests
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.reservations r
      WHERE r.id = reservation_guests.reservation_id
        AND (r.customer_id = auth.uid() OR public.is_staff_or_owner())
    )
  );

CREATE POLICY "View reservation_status_history for accessible reservations" ON public.reservation_status_history
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.reservations r
      WHERE r.id = reservation_status_history.reservation_id
        AND (r.customer_id = auth.uid() OR public.is_staff_or_owner())
    )
  );

CREATE POLICY "Authenticated users check availability_schedules" ON public.availability_schedules
  FOR SELECT USING (TRUE);

-- PAYMENTS & RECEIPTS
CREATE POLICY "Customers read active payment_methods; owner manages all" ON public.payment_methods
  FOR SELECT USING (is_active = TRUE OR public.is_owner() OR public.is_staff_or_owner());
CREATE POLICY "Owner manages payment_methods" ON public.payment_methods
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Customers view own payments; staff/owner view all" ON public.payments
  FOR SELECT USING (customer_id = auth.uid() OR public.is_staff_or_owner());

-- Note: Payment inserts & verifications go through SECURITY DEFINER RPCs so customers cannot self-verify.
CREATE POLICY "View payment_receipts for own payments or staff/owner" ON public.payment_receipts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.payments p
      WHERE p.id = payment_receipts.payment_id
        AND (p.customer_id = auth.uid() OR public.is_staff_or_owner())
    )
  );

CREATE POLICY "Staff/owner view refunds; owner manages" ON public.refunds
  FOR SELECT USING (
    public.is_staff_or_owner()
    OR EXISTS (SELECT 1 FROM public.payments p WHERE p.id = refunds.payment_id AND p.customer_id = auth.uid())
  );
CREATE POLICY "Only owner manages refunds" ON public.refunds
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

-- CUSTOMER REVIEWS & INQUIRIES
CREATE POLICY "Published reviews readable by all; own reviews readable" ON public.customer_reviews
  FOR SELECT USING (is_published = TRUE OR customer_id = auth.uid() OR public.is_staff_or_owner());
CREATE POLICY "Customers insert own reviews" ON public.customer_reviews
  FOR INSERT WITH CHECK (customer_id = auth.uid());
CREATE POLICY "Owner moderates reviews" ON public.customer_reviews
  FOR UPDATE USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Customers view own inquiries; staff/owner view all" ON public.customer_inquiries
  FOR SELECT USING (customer_id = auth.uid() OR public.is_staff_or_owner());
CREATE POLICY "Authenticated users create inquiries" ON public.customer_inquiries
  FOR INSERT WITH CHECK (customer_id = auth.uid() OR customer_id IS NULL);
CREATE POLICY "Authorized staff/owner reply to inquiries" ON public.customer_inquiries
  FOR UPDATE USING (public.staff_has_permission('can_manage_inquiries') OR public.is_owner())
  WITH CHECK (public.staff_has_permission('can_manage_inquiries') OR public.is_owner());

-- MAINTENANCE, CHECK-IN, CHECK-OUT
CREATE POLICY "Staff/owner read maintenance_requests" ON public.maintenance_requests
  FOR SELECT USING (public.is_staff_or_owner());
CREATE POLICY "Authorized staff/owner create/update maintenance" ON public.maintenance_requests
  FOR INSERT WITH CHECK (public.staff_has_permission('can_record_maintenance') OR public.is_owner());
CREATE POLICY "Authorized staff/owner update maintenance" ON public.maintenance_requests
  FOR UPDATE USING (public.staff_has_permission('can_record_maintenance') OR public.is_owner())
  WITH CHECK (public.staff_has_permission('can_record_maintenance') OR public.is_owner());

CREATE POLICY "Staff/owner view check_in_records" ON public.check_in_records
  FOR SELECT USING (public.is_staff_or_owner());
CREATE POLICY "Staff/owner view check_out_records" ON public.check_out_records
  FOR SELECT USING (public.is_staff_or_owner());

-- NOTIFICATIONS, ANNOUNCEMENTS, ACTIVITY LOGS
CREATE POLICY "Users view and update own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users mark own notifications read" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users read announcements for their audience" ON public.announcements
  FOR SELECT USING (
    public.is_owner()
    OR (
      is_active = TRUE
      AND (
        audience = 'all'
        OR (audience = 'staff' AND public.is_staff_or_owner())
        OR (audience = 'customers' AND public.current_user_role() = 'customer')
      )
    )
  );
CREATE POLICY "Owner manages announcements" ON public.announcements
  FOR ALL USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Staff view own/operational logs; owner views all" ON public.activity_logs
  FOR SELECT USING (public.is_owner() OR (public.is_staff_or_owner() AND actor_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- 6. SERVER-SIDE AVAILABILITY & ATOMIC RESERVATION RPCS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_item_availability(
  p_item_type public.reservation_item_type,
  p_item_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status public.availability_status;
  v_capacity INTEGER := 1;
  v_conflict_count INTEGER := 0;
  v_guests_booked INTEGER := 0;
BEGIN
  IF p_end_date < p_start_date THEN
    RETURN jsonb_build_object('available', FALSE, 'reason', 'End date must be on or after start date');
  END IF;

  IF p_item_type = 'room' THEN
    SELECT status, capacity INTO v_status, v_capacity FROM public.rooms WHERE id = p_item_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('available', FALSE, 'reason', 'Room not found');
    END IF;
    IF v_status IN ('maintenance', 'archived') THEN
      RETURN jsonb_build_object('available', FALSE, 'reason', 'Room is currently under ' || v_status::text);
    END IF;

    SELECT COUNT(*) INTO v_conflict_count
    FROM public.availability_schedules s
    JOIN public.reservations r ON r.id = s.reservation_id
    WHERE s.is_active = TRUE
      AND s.item_type = 'room'
      AND s.item_id = p_item_id
      AND r.status NOT IN ('cancelled', 'rejected', 'checked_out', 'completed')
      AND (
        (p_start_date < s.end_date AND p_end_date > s.start_date)
        OR (p_start_date = p_end_date AND p_start_date BETWEEN s.start_date AND s.end_date)
      );

    RETURN jsonb_build_object(
      'available', v_conflict_count = 0,
      'remaining_capacity', CASE WHEN v_conflict_count = 0 THEN v_capacity ELSE 0 END,
      'reason', CASE WHEN v_conflict_count = 0 THEN NULL ELSE 'Already reserved for selected dates' END
    );

  ELSIF p_item_type = 'venue' THEN
    SELECT status, max_capacity INTO v_status, v_capacity FROM public.event_venues WHERE id = p_item_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('available', FALSE, 'reason', 'Venue not found');
    END IF;
    IF v_status IN ('maintenance', 'archived') THEN
      RETURN jsonb_build_object('available', FALSE, 'reason', 'Venue is currently under ' || v_status::text);
    END IF;

    SELECT COUNT(*) INTO v_conflict_count
    FROM public.availability_schedules s
    JOIN public.reservations r ON r.id = s.reservation_id
    WHERE s.is_active = TRUE
      AND s.item_type = 'venue'
      AND s.item_id = p_item_id
      AND r.status NOT IN ('cancelled', 'rejected', 'checked_out', 'completed')
      AND s.start_date <= p_end_date
      AND s.end_date >= p_start_date;

    RETURN jsonb_build_object(
      'available', v_conflict_count = 0,
      'remaining_capacity', CASE WHEN v_conflict_count = 0 THEN v_capacity ELSE 0 END,
      'reason', CASE WHEN v_conflict_count = 0 THEN NULL ELSE 'Event venue is already booked on selected dates' END
    );

  ELSIF p_item_type IN ('pool', 'facility') THEN
    IF p_item_type = 'pool' THEN
      SELECT status, capacity INTO v_status, v_capacity FROM public.swimming_pools WHERE id = p_item_id;
    ELSE
      SELECT status, capacity INTO v_status, v_capacity FROM public.facilities WHERE id = p_item_id;
    END IF;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('available', FALSE, 'reason', 'Facility not found');
    END IF;
    IF v_status IN ('maintenance', 'archived') THEN
      RETURN jsonb_build_object('available', FALSE, 'reason', 'Currently unavailable (' || v_status::text || ')');
    END IF;

    SELECT COALESCE(SUM(s.guests_reserved), 0) INTO v_guests_booked
    FROM public.availability_schedules s
    JOIN public.reservations r ON r.id = s.reservation_id
    WHERE s.is_active = TRUE
      AND s.item_type = p_item_type
      AND s.item_id = p_item_id
      AND r.status NOT IN ('cancelled', 'rejected', 'checked_out', 'completed')
      AND s.start_date <= p_end_date
      AND s.end_date >= p_start_date;

    RETURN jsonb_build_object(
      'available', (v_capacity - v_guests_booked) > 0,
      'remaining_capacity', GREATEST(v_capacity - v_guests_booked, 0),
      'reason', CASE WHEN (v_capacity - v_guests_booked) > 0 THEN NULL ELSE 'Capacity fully booked for selected dates' END
    );
  END IF;

  RETURN jsonb_build_object('available', TRUE, 'remaining_capacity', 999);
END;
$$;

-- Atomic Reservation Creation RPC
CREATE OR REPLACE FUNCTION public.create_reservation_atomic(
  p_customer_id UUID,
  p_reservation_type TEXT,
  p_check_in_date DATE,
  p_check_out_date DATE,
  p_guest_count INTEGER,
  p_items JSONB,
  p_event_type TEXT DEFAULT NULL,
  p_start_time TIME DEFAULT NULL,
  p_end_time TIME DEFAULT NULL,
  p_special_requests TEXT DEFAULT NULL,
  p_guests JSONB DEFAULT '[]'::jsonb
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role public.app_role;
  v_target_customer UUID;
  v_nights INTEGER;
  v_subtotal NUMERIC(12,2) := 0;
  v_tax_pct NUMERIC(5,2) := 12.00;
  v_dp_pct NUMERIC(5,2) := 30.00;
  v_tax_amount NUMERIC(12,2) := 0;
  v_total_amount NUMERIC(12,2) := 0;
  v_dp_required NUMERIC(12,2) := 0;
  v_res_code TEXT;
  v_res public.reservations;
  v_item JSONB;
  v_item_type public.reservation_item_type;
  v_item_id UUID;
  v_qty INTEGER;
  v_unit_price NUMERIC(12,2);
  v_item_name TEXT;
  v_units INTEGER;
  v_line_total NUMERIC(12,2);
  v_avail JSONB;
  v_remaining INTEGER;
  v_guest JSONB;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_actor_role := public.current_user_role();
  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION 'User role not found';
  END IF;

  IF v_actor_role = 'customer' THEN
    v_target_customer := v_actor_id;
  ELSE
    IF NOT public.staff_has_permission('can_create_reservations') THEN
      RAISE EXCEPTION 'Insufficient permissions to create reservations';
    END IF;
    v_target_customer := COALESCE(p_customer_id, v_actor_id);
  END IF;

  IF p_check_out_date < p_check_in_date THEN
    RAISE EXCEPTION 'Check-out date cannot precede check-in date';
  END IF;

  IF p_guest_count <= 0 THEN
    RAISE EXCEPTION 'Guest count must be at least 1';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one reservation item is required';
  END IF;

  v_nights := GREATEST((p_check_out_date - p_check_in_date), 1);

  SELECT tax_percentage, down_payment_percentage
  INTO v_tax_pct, v_dp_pct
  FROM public.resort_settings
  LIMIT 1;

  v_tax_pct := COALESCE(v_tax_pct, 12.00);
  v_dp_pct := COALESCE(v_dp_pct, 30.00);
  v_res_code := 'AC-' || to_char(NOW(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  INSERT INTO public.reservations (
    reservation_code, customer_id, created_by, reservation_type,
    check_in_date, check_out_date, start_time, end_time,
    guest_count, event_type, special_requests,
    status, payment_status
  )
  VALUES (
    v_res_code, v_target_customer, v_actor_id, p_reservation_type,
    p_check_in_date, p_check_out_date, p_start_time, p_end_time,
    p_guest_count, NULLIF(TRIM(p_event_type), ''), NULLIF(TRIM(p_special_requests), ''),
    'awaiting_payment', 'unpaid'
  )
  RETURNING * INTO v_res;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_type := (v_item->>'item_type')::public.reservation_item_type;
    v_item_id := (v_item->>'item_id')::UUID;
    v_qty := GREATEST(COALESCE((v_item->>'quantity')::INTEGER, 1), 1);

    -- Acquire transaction-scoped advisory lock per item to prevent concurrent double bookings
    PERFORM pg_advisory_xact_lock(hashtext(v_item_type::text || ':' || v_item_id::text));

    IF v_item_type IN ('room', 'venue', 'pool', 'facility') THEN
      v_avail := public.check_item_availability(v_item_type, v_item_id, p_check_in_date, p_check_out_date);
      IF NOT COALESCE((v_avail->>'available')::BOOLEAN, FALSE) THEN
        RAISE EXCEPTION 'Item unavailable: %', COALESCE(v_avail->>'reason', 'Scheduling conflict');
      END IF;
      v_remaining := COALESCE((v_avail->>'remaining_capacity')::INTEGER, 0);
      IF v_item_type IN ('pool', 'facility') AND p_guest_count > v_remaining THEN
        RAISE EXCEPTION 'Requested guest count (%) exceeds remaining capacity (%)', p_guest_count, v_remaining;
      END IF;
    END IF;

    -- Fetch authoritative price and name from database
    IF v_item_type = 'room' THEN
      SELECT name, rate_per_night INTO v_item_name, v_unit_price FROM public.rooms WHERE id = v_item_id;
      v_units := v_nights;
    ELSIF v_item_type = 'pool' THEN
      SELECT name, day_pass_rate INTO v_item_name, v_unit_price FROM public.swimming_pools WHERE id = v_item_id;
      v_units := GREATEST((p_check_out_date - p_check_in_date) + 1, 1);
    ELSIF v_item_type = 'facility' THEN
      SELECT name, rate INTO v_item_name, v_unit_price FROM public.facilities WHERE id = v_item_id;
      v_units := 1;
    ELSIF v_item_type = 'venue' THEN
      SELECT name, base_rate INTO v_item_name, v_unit_price FROM public.event_venues WHERE id = v_item_id;
      v_units := GREATEST((p_check_out_date - p_check_in_date) + 1, 1);
    ELSIF v_item_type = 'package' THEN
      SELECT name, price INTO v_item_name, v_unit_price FROM public.resort_packages WHERE id = v_item_id AND is_available = TRUE;
      v_units := 1;
    ELSIF v_item_type = 'service' THEN
      SELECT name, price INTO v_item_name, v_unit_price FROM public.resort_services WHERE id = v_item_id AND is_active = TRUE;
      v_units := 1;
    END IF;

    IF v_item_name IS NULL THEN
      RAISE EXCEPTION 'Selected item (%) could not be found or is inactive', v_item_id;
    END IF;

    v_line_total := ROUND(v_unit_price * v_qty * v_units, 2);
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO public.reservation_items (
      reservation_id, item_type, item_id, item_name,
      quantity, unit_price, nights_or_units, total_price
    )
    VALUES (
      v_res.id, v_item_type, v_item_id, v_item_name,
      v_qty, v_unit_price, v_units, v_line_total
    );

    IF v_item_type IN ('room', 'venue', 'pool', 'facility') THEN
      INSERT INTO public.availability_schedules (
        reservation_id, item_type, item_id,
        start_date, end_date, start_time, end_time, guests_reserved
      )
      VALUES (
        v_res.id, v_item_type, v_item_id,
        p_check_in_date, p_check_out_date, p_start_time, p_end_time,
        CASE WHEN v_item_type IN ('pool', 'facility') THEN p_guest_count ELSE 1 END
      );
    END IF;
  END LOOP;

  v_tax_amount := ROUND(v_subtotal * (v_tax_pct / 100.0), 2);
  v_total_amount := ROUND(v_subtotal + v_tax_amount, 2);
  v_dp_required := ROUND(v_total_amount * (v_dp_pct / 100.0), 2);

  UPDATE public.reservations
  SET subtotal = v_subtotal,
      tax_amount = v_tax_amount,
      total_amount = v_total_amount,
      down_payment_required = v_dp_required
  WHERE id = v_res.id
  RETURNING * INTO v_res;

  IF p_guests IS NOT NULL AND jsonb_array_length(p_guests) > 0 THEN
    FOR v_guest IN SELECT * FROM jsonb_array_elements(p_guests)
    LOOP
      INSERT INTO public.reservation_guests (reservation_id, full_name, age_group, id_reference)
      VALUES (
        v_res.id,
        COALESCE(NULLIF(TRIM(v_guest->>'full_name'), ''), 'Guest'),
        COALESCE(NULLIF(v_guest->>'age_group', ''), 'adult'),
        NULLIF(TRIM(v_guest->>'id_reference'), '')
      );
    END LOOP;
  END IF;

  INSERT INTO public.reservation_status_history (reservation_id, previous_status, new_status, changed_by, note)
  VALUES (v_res.id, NULL, 'awaiting_payment', v_actor_id, 'Reservation created');

  -- Notify customer
  INSERT INTO public.notifications (user_id, title, message, category, action_url)
  VALUES (
    v_target_customer,
    'Reservation Submitted (' || v_res_code || ')',
    'Your reservation has been created. Please submit your payment proof to confirm.',
    'reservation',
    '/customer/reservations'
  );

  -- Notify active staff and owners
  INSERT INTO public.notifications (user_id, title, message, category, action_url)
  SELECT ur.user_id,
         'New Reservation ' || v_res_code,
         'A new reservation totaling ' || v_total_amount::text || ' was submitted.',
         'reservation',
         CASE WHEN ur.role = 'owner' THEN '/owner/reservations' ELSE '/staff/reservations' END
  FROM public.user_roles ur
  WHERE ur.role IN ('staff', 'owner') AND ur.user_id <> v_actor_id;

  INSERT INTO public.activity_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (
    v_actor_id, v_actor_role::text, 'reservation_created', 'reservations', v_res.id::text,
    jsonb_build_object('reservation_code', v_res_code, 'total_amount', v_total_amount)
  );

  RETURN v_res;
END;
$$;

-- Submit Payment Proof RPC (Customer / Staff submits payment; status always starts awaiting_verification)
CREATE OR REPLACE FUNCTION public.submit_payment_proof(
  p_reservation_id UUID,
  p_payment_method_id UUID,
  p_amount NUMERIC,
  p_reference_number TEXT,
  p_notes TEXT DEFAULT NULL,
  p_file_path TEXT DEFAULT NULL,
  p_file_url TEXT DEFAULT NULL,
  p_file_name TEXT DEFAULT NULL
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role public.app_role := public.current_user_role();
  v_res public.reservations;
  v_method public.payment_methods;
  v_payment public.payments;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found';
  END IF;

  IF v_actor_role = 'customer' AND v_res.customer_id <> v_actor_id THEN
    RAISE EXCEPTION 'Unauthorized to submit payment for this reservation';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT * INTO v_method FROM public.payment_methods WHERE id = p_payment_method_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected payment method is invalid or inactive';
  END IF;

  INSERT INTO public.payments (
    reservation_id, customer_id, payment_method_id, payment_method_name,
    amount, reference_number, status, notes
  )
  VALUES (
    v_res.id, v_res.customer_id, v_method.id, v_method.name,
    p_amount, NULLIF(TRIM(p_reference_number), ''), 'awaiting_verification', NULLIF(TRIM(p_notes), '')
  )
  RETURNING * INTO v_payment;

  IF p_file_path IS NOT NULL AND p_file_url IS NOT NULL THEN
    INSERT INTO public.payment_receipts (payment_id, file_path, file_url, file_name, uploaded_by)
    VALUES (v_payment.id, p_file_path, p_file_url, COALESCE(p_file_name, 'receipt'), v_actor_id);
  END IF;

  UPDATE public.reservations
  SET status = CASE WHEN status IN ('pending', 'awaiting_payment') THEN 'payment_verification' ELSE status END,
      payment_status = CASE WHEN payment_status = 'unpaid' THEN 'awaiting_verification' ELSE payment_status END
  WHERE id = v_res.id;

  INSERT INTO public.reservation_status_history (reservation_id, previous_status, new_status, changed_by, note)
  VALUES (v_res.id, v_res.status, 'payment_verification', v_actor_id, 'Payment proof submitted (' || v_method.name || ')');

  INSERT INTO public.notifications (user_id, title, message, category, action_url)
  SELECT ur.user_id,
         'Payment Verification Needed (' || v_res.reservation_code || ')',
         'Payment of ' || p_amount::text || ' via ' || v_method.name || ' awaits verification.',
         'payment',
         CASE WHEN ur.role = 'owner' THEN '/owner/payments' ELSE '/staff/payments' END
  FROM public.user_roles ur
  WHERE ur.role IN ('staff', 'owner');

  INSERT INTO public.activity_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_actor_id, v_actor_role::text, 'payment_submitted', 'payments', v_payment.id::text,
          jsonb_build_object('reservation_id', v_res.id, 'amount', p_amount, 'method', v_method.name));

  RETURN v_payment;
END;
$$;

-- Verify or Reject Payment RPC (Only Owner or Staff with can_verify_payments)
CREATE OR REPLACE FUNCTION public.verify_payment(
  p_payment_id UUID,
  p_approved BOOLEAN,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role public.app_role := public.current_user_role();
  v_payment public.payments;
  v_res public.reservations;
  v_total_verified NUMERIC(12,2);
  v_new_pay_status public.payment_status;
  v_new_res_status public.reservation_status;
BEGIN
  IF NOT public.staff_has_permission('can_verify_payments') THEN
    RAISE EXCEPTION 'You are not authorized to verify payments';
  END IF;

  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found';
  END IF;

  SELECT * INTO v_res FROM public.reservations WHERE id = v_payment.reservation_id FOR UPDATE;

  IF p_approved THEN
    UPDATE public.payments
    SET status = 'paid',
        verified_by = v_actor_id,
        verified_at = NOW(),
        rejection_reason = NULL
    WHERE id = v_payment.id
    RETURNING * INTO v_payment;

    SELECT COALESCE(SUM(amount), 0) INTO v_total_verified
    FROM public.payments
    WHERE reservation_id = v_res.id AND status = 'paid';

    IF v_total_verified >= v_res.total_amount THEN
      v_new_pay_status := 'paid';
    ELSE
      v_new_pay_status := 'partially_paid';
    END IF;

    v_new_res_status := CASE
      WHEN v_res.status IN ('pending', 'awaiting_payment', 'payment_verification') THEN 'confirmed'
      ELSE v_res.status
    END;

    UPDATE public.reservations
    SET amount_paid = v_total_verified,
        payment_status = v_new_pay_status,
        status = v_new_res_status
    WHERE id = v_res.id;

    INSERT INTO public.reservation_status_history (reservation_id, previous_status, new_status, changed_by, note)
    VALUES (v_res.id, v_res.status, v_new_res_status, v_actor_id, 'Payment verified (' || v_payment.amount::text || ')');

    INSERT INTO public.notifications (user_id, title, message, category, action_url)
    VALUES (
      v_res.customer_id,
      'Payment Verified (' || v_res.reservation_code || ')',
      'Your payment has been verified and your reservation is now ' || v_new_res_status::text || '.',
      'payment',
      '/customer/reservations'
    );
  ELSE
    UPDATE public.payments
    SET status = 'rejected',
        verified_by = v_actor_id,
        verified_at = NOW(),
        rejection_reason = COALESCE(NULLIF(TRIM(p_rejection_reason), ''), 'Receipt could not be verified')
    WHERE id = v_payment.id
    RETURNING * INTO v_payment;

    UPDATE public.reservations
    SET payment_status = CASE WHEN amount_paid > 0 THEN 'partially_paid' ELSE 'rejected' END,
        status = CASE WHEN status = 'payment_verification' THEN 'awaiting_payment' ELSE status END
    WHERE id = v_res.id;

    INSERT INTO public.notifications (user_id, title, message, category, action_url)
    VALUES (
      v_res.customer_id,
      'Payment Rejected (' || v_res.reservation_code || ')',
      'Reason: ' || v_payment.rejection_reason,
      'payment',
      '/customer/reservations'
    );
  END IF;

  INSERT INTO public.activity_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_actor_id, v_actor_role::text, CASE WHEN p_approved THEN 'payment_verified' ELSE 'payment_rejected' END,
          'payments', v_payment.id::text, jsonb_build_object('reservation_id', v_res.id, 'amount', v_payment.amount));

  RETURN v_payment;
END;
$$;

-- Update Reservation Status RPC (Confirm, Reject, Check-in, Check-out, Complete, Cancel)
CREATE OR REPLACE FUNCTION public.update_reservation_status(
  p_reservation_id UUID,
  p_new_status public.reservation_status,
  p_note TEXT DEFAULT NULL,
  p_keycard_number TEXT DEFAULT NULL,
  p_extra_charges NUMERIC DEFAULT 0
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role public.app_role := public.current_user_role();
  v_res public.reservations;
  v_prev public.reservation_status;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_res FROM public.reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found';
  END IF;

  v_prev := v_res.status;

  IF v_actor_role = 'customer' THEN
    IF v_res.customer_id <> v_actor_id THEN
      RAISE EXCEPTION 'Unauthorized';
    END IF;
    IF p_new_status <> 'cancelled' THEN
      RAISE EXCEPTION 'Customers may only cancel their own reservations';
    END IF;
    IF v_res.status IN ('checked_in', 'checked_out', 'completed', 'cancelled', 'rejected') THEN
      RAISE EXCEPTION 'This reservation can no longer be cancelled';
    END IF;
  ELSE
    IF NOT public.is_staff_or_owner() THEN
      RAISE EXCEPTION 'Unauthorized';
    END IF;
    IF p_new_status IN ('checked_in', 'checked_out') AND NOT public.staff_has_permission('can_manage_checkin_checkout') THEN
      RAISE EXCEPTION 'Missing check-in/check-out permission';
    END IF;
  END IF;

  UPDATE public.reservations
  SET status = p_new_status,
      cancellation_reason = CASE WHEN p_new_status = 'cancelled' THEN COALESCE(NULLIF(TRIM(p_note), ''), 'Cancelled by user') ELSE cancellation_reason END,
      cancelled_at = CASE WHEN p_new_status = 'cancelled' THEN NOW() ELSE cancelled_at END,
      total_amount = CASE WHEN p_new_status = 'checked_out' AND COALESCE(p_extra_charges, 0) > 0 THEN total_amount + p_extra_charges ELSE total_amount END
  WHERE id = v_res.id
  RETURNING * INTO v_res;

  IF p_new_status IN ('cancelled', 'rejected', 'checked_out', 'completed') THEN
    UPDATE public.availability_schedules SET is_active = FALSE WHERE reservation_id = v_res.id;
  END IF;

  IF p_new_status = 'checked_in' THEN
    INSERT INTO public.check_in_records (reservation_id, processed_by, keycard_number, notes)
    VALUES (v_res.id, v_actor_id, NULLIF(TRIM(p_keycard_number), ''), p_note)
    ON CONFLICT (reservation_id) DO NOTHING;

    UPDATE public.rooms SET status = 'occupied'
    WHERE id IN (SELECT item_id FROM public.reservation_items WHERE reservation_id = v_res.id AND item_type = 'room');
  ELSIF p_new_status IN ('checked_out', 'completed') THEN
    IF p_new_status = 'checked_out' THEN
      INSERT INTO public.check_out_records (reservation_id, processed_by, extra_charges, inspection_notes)
      VALUES (v_res.id, v_actor_id, COALESCE(p_extra_charges, 0), p_note)
      ON CONFLICT (reservation_id) DO NOTHING;
    END IF;

    UPDATE public.rooms SET status = 'available'
    WHERE id IN (SELECT item_id FROM public.reservation_items WHERE reservation_id = v_res.id AND item_type = 'room')
      AND status = 'occupied';
  END IF;

  INSERT INTO public.reservation_status_history (reservation_id, previous_status, new_status, changed_by, note)
  VALUES (v_res.id, v_prev, p_new_status, v_actor_id, p_note);

  INSERT INTO public.notifications (user_id, title, message, category, action_url)
  VALUES (
    v_res.customer_id,
    'Reservation ' || replace(initcap(p_new_status::text), '_', ' ') || ' (' || v_res.reservation_code || ')',
    COALESCE(NULLIF(TRIM(p_note), ''), 'Your reservation status was updated to ' || p_new_status::text || '.'),
    'reservation',
    '/customer/reservations'
  );

  INSERT INTO public.activity_logs (actor_id, actor_role, action, entity_type, entity_id, details)
  VALUES (v_actor_id, v_actor_role::text, 'reservation_status_' || p_new_status::text, 'reservations', v_res.id::text,
          jsonb_build_object('previous', v_prev, 'next', p_new_status, 'note', p_note));

  RETURN v_res;
END;
$$;
-- ============================================================================
-- Azure Cove Resort & Sanctuary - Phase 2: Storage Buckets & Realtime
-- ============================================================================

-- 1. STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'resort-media',
    'resort-media',
    TRUE,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'payment-receipts',
    'payment-receipts',
    FALSE,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
ON CONFLICT (id) DO NOTHING;

-- Storage RLS for resort-media (public read, owner manage)
DROP POLICY IF EXISTS "Public read resort-media" ON storage.objects;
CREATE POLICY "Public read resort-media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'resort-media');

DROP POLICY IF EXISTS "Owner upload resort-media" ON storage.objects;
CREATE POLICY "Owner upload resort-media"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'resort-media' AND public.is_owner());

DROP POLICY IF EXISTS "Owner update/delete resort-media" ON storage.objects;
CREATE POLICY "Owner update/delete resort-media"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'resort-media' AND public.is_owner());

DROP POLICY IF EXISTS "Owner delete resort-media" ON storage.objects;
CREATE POLICY "Owner delete resort-media"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'resort-media' AND public.is_owner());

-- Storage RLS for payment-receipts (private: owner/staff read all, customer read/upload own folder)
DROP POLICY IF EXISTS "Users upload own payment receipts" ON storage.objects;
CREATE POLICY "Users upload own payment receipts"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'payment-receipts'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users read own receipts; staff/owner read all" ON storage.objects;
CREATE POLICY "Users read own receipts; staff/owner read all"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'payment-receipts'
    AND (
      public.is_staff_or_owner()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- 2. REALTIME PUBLICATIONS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reservations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
  END IF;
END $$;
-- ============================================================================
-- Azure Cove Resort & Sanctuary - Initial Seed Catalog & Settings
-- Safe to run repeatedly (idempotent via ON CONFLICT / WHERE NOT EXISTS)
-- ============================================================================

INSERT INTO public.resort_settings (
  resort_name, tagline, contact_email, contact_phone, address,
  check_in_time, check_out_time, down_payment_percentage, tax_percentage,
  cancellation_hours_notice, currency
)
SELECT
  'Azure Cove Resort & Sanctuary',
  'Coastal Serenity & Bespoke Hospitality',
  'concierge@azurecove.resort',
  '+63 917 555 0198',
  'Azure Cove Peninsula, El Nido, Palawan',
  '14:00',
  '12:00',
  30.00,
  12.00,
  24,
  'PHP'
WHERE NOT EXISTS (SELECT 1 FROM public.resort_settings);

-- Room Categories
INSERT INTO public.room_categories (name, slug, description, base_rate) VALUES
  ('Standard Room', 'standard-room', 'Cozy coastal-inspired sanctuary with garden views.', 4500.00),
  ('Deluxe Room', 'deluxe-room', 'Elevated balcony views with artisan furnishings.', 6800.00),
  ('Family Room', 'family-room', 'Spacious dual-bed layout designed for families.', 9500.00),
  ('Executive Suite', 'executive-suite', 'Expansive living lounge and panoramic ocean deck.', 13500.00),
  ('VIP Room', 'vip-room', 'Bespoke concierge service and private plunge terrace.', 17500.00),
  ('Private Villa', 'private-villa', 'Standalone beachfront villa with private infinity pool.', 24000.00),
  ('Cottages', 'cottages', 'Thatched coastal cottages steps away from the cove.', 5800.00)
ON CONFLICT (slug) DO NOTHING;

-- Rooms
INSERT INTO public.rooms (category_id, name, room_number, description, capacity, rate_per_night, amenities, images, status)
SELECT c.id, v.name, v.room_number, v.description, v.capacity, v.rate_per_night, v.amenities, v.images, 'available'::public.availability_status
FROM (VALUES
  ('standard-room', 'Coral Garden Standard 101', '101', 'Serene garden-facing retreat with rain shower, smart climate control, and organic linen bedding.', 2, 4500.00, ARRAY['King Bed', 'High-Speed Wi-Fi', 'Rain Shower', 'Smart TV', 'Coffee Bar'], ARRAY['https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=80']),
  ('deluxe-room', 'Ocean Breeze Deluxe 201', '201', 'Private sunset balcony overlooking the turquoise lagoon with bespoke teak accents.', 3, 6800.00, ARRAY['Ocean Balcony', 'King Bed', 'Mini Bar', 'Soaking Tub', 'Wi-Fi 6'], ARRAY['https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80']),
  ('family-room', 'Lagoon Family Suite 205', '205', 'Two plush queen beds, separate lounge area, and direct pool-deck access for families.', 5, 9500.00, ARRAY['2 Queen Beds', 'Pool Access', 'Dining Nook', 'Smart TV', 'Bathtub'], ARRAY['https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80']),
  ('executive-suite', 'Horizon Executive Suite 301', '301', 'Corner panoramic suite with wrap-around glass terrace, espresso station, and lounge bar.', 4, 13500.00, ARRAY['Panoramic Terrace', 'Living Lounge', 'Espresso Machine', 'Butler Call', 'Deep Tub'], ARRAY['https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80']),
  ('private-villa', 'Azure Sanctuary Private Villa V1', 'V1', 'Secluded beachfront residence with private heated infinity plunge pool and dining pavilion.', 6, 24000.00, ARRAY['Private Plunge Pool', 'Beachfront Deck', 'Outdoor Shower', 'Dedicated Host', 'Kitchenette'], ARRAY['https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1200&q=80']),
  ('cottages', 'Palm Cove Cottage C3', 'C3', 'Artisan bamboo-and-stone cottage nestled beneath coconut palms with hammock porch.', 3, 5800.00, ARRAY['Hammock Porch', 'Queen Bed', 'Garden Shower', 'Wi-Fi', 'Breakfast Included'], ARRAY['https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80'])
) AS v(slug, name, room_number, description, capacity, rate_per_night, amenities, images)
JOIN public.room_categories c ON c.slug = v.slug
ON CONFLICT (room_number) DO NOTHING;

-- Swimming Pools
INSERT INTO public.swimming_pools (name, pool_type, description, capacity, operating_hours, hourly_rate, day_pass_rate, images, status)
SELECT v.name, v.pool_type, v.description, v.capacity, v.operating_hours, v.hourly_rate, v.day_pass_rate, v.images, 'available'::public.availability_status
FROM (VALUES
  ('Horizon Edge Infinity Pool', 'infinity', 'Heated oceanfront infinity pool with submerged sun loungers and poolside cabanas.', 45, '06:00 AM - 10:00 PM', 450.00, 1200.00, ARRAY['https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1200&q=80']),
  ('Emerald Sanctuary Private Pool', 'private', 'Bookable private tropical plunge sanctuary surrounded by limestone palms.', 12, '07:00 AM - 09:00 PM', 1800.00, 5500.00, ARRAY['https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=80']),
  ('Lagoon Splash & Kiddie Pool', 'kiddie', 'Shallow zero-entry lagoon pool with shaded cabanas for young guests and families.', 30, '07:00 AM - 07:00 PM', 300.00, 800.00, ARRAY['https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, pool_type, description, capacity, operating_hours, hourly_rate, day_pass_rate, images)
WHERE NOT EXISTS (SELECT 1 FROM public.swimming_pools p WHERE p.name = v.name);

-- Resort Facilities
INSERT INTO public.facilities (name, category, description, capacity, operating_hours, rate, rate_unit, images, status)
SELECT v.name, v.category, v.description, v.capacity, v.operating_hours, v.rate, v.rate_unit, v.images, 'available'::public.availability_status
FROM (VALUES
  ('Tides Wellness Spa Pavilion', 'Wellness', 'Overwater treatment suites offering Filipino hilot massage, aromatherapy, and steam.', 8, '09:00 AM - 09:00 PM', 2800.00, 'per_session', ARRAY['https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=1200&q=80']),
  ('Azure Kayak & Paddleboard Cove', 'Water Sports', 'Guided lagoon kayaking, crystal paddleboards, and reef snorkeling gear rental.', 16, '06:30 AM - 05:30 PM', 950.00, 'per_hour', ARRAY['https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80']),
  ('Coastal Tennis & Padel Court', 'Sports', 'Floodlit seaside padel and tennis courts with complimentary rackets and chilled towels.', 8, '06:00 AM - 10:00 PM', 1200.00, 'per_hour', ARRAY['https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, category, description, capacity, operating_hours, rate, rate_unit, images)
WHERE NOT EXISTS (SELECT 1 FROM public.facilities f WHERE f.name = v.name);

-- Event Venues
INSERT INTO public.event_venues (name, description, max_capacity, base_rate, amenities, available_event_types, images, status)
SELECT v.name, v.description, v.max_capacity, v.base_rate, v.amenities, v.available_event_types, v.images, 'available'::public.availability_status
FROM (VALUES
  ('Grand Oceanfront Glass Pavilion', 'Floor-to-ceiling glass banquet hall opening directly onto the sunset shoreline.', 220, 48000.00, ARRAY['4K LED Wall', 'Concert Audio', 'Bridal Suite', 'Ocean Terrace', 'Banquet Kitchen'], ARRAY['Weddings', 'Debut Celebrations', 'Corporate Events', 'Anniversaries'], ARRAY['https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1200&q=80']),
  ('Coral Reef Executive Boardroom', 'Acoustic-treated executive conference venue with dual displays and coffee terrace.', 45, 16500.00, ARRAY['Dual 85" Displays', 'Fiber Wi-Fi', 'Video Conferencing', 'Podium & Mics'], ARRAY['Corporate Events', 'Seminars'], ARRAY['https://images.unsplash.com/photo-1431540015161-0bf868a2d407?auto=format&fit=crop&w=1200&q=80']),
  ('Starlight Palm Garden Lawn', 'Open-air beachfront lawn illuminated by festoon lanterns for intimate gatherings.', 140, 28000.00, ARRAY['Festoon Lighting', 'Acoustic Stage', 'Gazebo Altar', 'Bar Counter'], ARRAY['Weddings', 'Birthdays', 'Family Gatherings', 'Anniversaries'], ARRAY['https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, description, max_capacity, base_rate, amenities, available_event_types, images)
WHERE NOT EXISTS (SELECT 1 FROM public.event_venues e WHERE e.name = v.name);

-- Resort Services
INSERT INTO public.resort_services (name, category, description, price, unit_label, is_active)
SELECT v.name, v.category, v.description, v.price, v.unit_label, TRUE
FROM (VALUES
  ('Gourmet Coastal Buffet Catering', 'Catering', 'Three-course tropical seafood and artisan grill spread per event or group.', 18500.00, 'per group'),
  ('Sunset Romantic Floral Styling', 'Decorations', 'Bespoke tropical floral arches, candles, and beachfront table scaping.', 8500.00, 'per setup'),
  ('Drone & Cinema Videography', 'Videography', 'Full-day 4K aerial and highlight film capture by resident media team.', 15000.00, 'per day'),
  ('Editorial Event Photography', 'Photography', 'Dedicated photographer delivering 200+ color-graded high-res frames.', 11000.00, 'per day'),
  ('Island Hopping Private Speedboat', 'Outdoor Activities', 'Half-day guided lagoon tour with snorkeling gear and picnic hamper.', 9500.00, 'per trip'),
  ('Airport Private SUV Transfer', 'Hospitality', 'Chauffeured round-trip transfer with cold towels and refreshments.', 2500.00, 'round trip')
) AS v(name, category, description, price, unit_label)
WHERE NOT EXISTS (SELECT 1 FROM public.resort_services s WHERE s.name = v.name);

-- Resort Packages
INSERT INTO public.resort_packages (name, package_type, description, price, guest_capacity, duration_label, included_services, included_facilities, images, is_available)
SELECT v.name, v.package_type, v.description, v.price, v.guest_capacity, v.duration_label, v.included_services, v.included_facilities, v.images, TRUE
FROM (VALUES
  ('Azure Cove Day Tour Escape', 'Day Tour Package', 'Full-day infinity pool pass, welcome tropical mocktail, and coastal lunch platter.', 2400.00, 2, '8 Hours', ARRAY['Welcome Drink', 'Coastal Lunch'], ARRAY['Horizon Edge Infinity Pool', 'Beachfront Loungers'], ARRAY['https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80']),
  ('Romantic Sunset Couple Retreat', 'Couple Package', 'Overnight ocean balcony stay, couples hilot spa ritual, and candlelit beach dinner.', 16500.00, 2, '2 Days / 1 Night', ARRAY['Couples Spa', 'Candlelit Dinner', 'Breakfast'], ARRAY['Horizon Edge Infinity Pool', 'Tides Wellness Spa Pavilion'], ARRAY['https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=1200&q=80']),
  ('Barkada & Family Lagoon Getaway', 'Barkada Package', 'Group cabana pass, kayak adventure, island barbecue feast, and private plunge access.', 14900.00, 8, '1 Full Day', ARRAY['Group BBQ Feast', 'Kayak Rental'], ARRAY['Emerald Sanctuary Private Pool', 'Azure Kayak & Paddleboard Cove'], ARRAY['https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80']),
  ('Signature Peninsula Wedding Package', 'Wedding Package', 'Full-day Glass Pavilion exclusivity, floral styling, 100-guest banquet, and honeymoon villa.', 145000.00, 100, 'Full Event Day', ARRAY['Gourmet Coastal Buffet Catering', 'Sunset Romantic Floral Styling', 'Editorial Event Photography'], ARRAY['Grand Oceanfront Glass Pavilion', 'Starlight Palm Garden Lawn'], ARRAY['https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=80'])
) AS v(name, package_type, description, price, guest_capacity, duration_label, included_services, included_facilities, images)
WHERE NOT EXISTS (SELECT 1 FROM public.resort_packages p WHERE p.name = v.name);

-- Payment Methods
INSERT INTO public.payment_methods (name, code, account_name, account_number, instructions, is_active) VALUES
  ('GCash', 'gcash', 'Azure Cove Resort Inc.', '0917-555-0198', 'Send via GCash Express Send, enter your Reservation Code in the message field, and upload your receipt screenshot.', TRUE),
  ('BDO Bank Transfer', 'bank_bdo', 'Azure Cove Resort & Sanctuary Corp.', '0042-8190-4412', 'Transfer via InstaPay/PESONet to BDO Unibank and upload your validated transfer slip.', TRUE),
  ('Cash at Front Desk', 'cash', 'Resort Cashier', 'Front Desk', 'Pay at the Resort Front Desk within 24 hours of booking. Upload your temporary slip or enter CASH-DESK as reference.', TRUE)
ON CONFLICT (code) DO NOTHING;
