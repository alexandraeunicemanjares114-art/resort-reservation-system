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
