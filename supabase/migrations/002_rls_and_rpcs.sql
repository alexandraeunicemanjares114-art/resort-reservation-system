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
