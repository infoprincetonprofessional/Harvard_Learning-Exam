-- ============================================================
-- HARVARD LEARNING COMPLETE ADMISSION, PROFILES & STORAGE SETUP
-- ============================================================
-- Run this script in your Supabase SQL Editor:

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Create admissions table
CREATE TABLE IF NOT EXISTS public.admissions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text DEFAULT 'N/A',
  course_name text NOT NULL,
  pincode text,
  state text,
  city text,
  address text,
  aadhaar_front_url text,
  aadhaar_back_url text,
  pan_url text,
  signature_url text,
  profile_photo_url text,
  video_url text,
  ip_address text,
  status text CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  remarks text
);

-- Safely add missing columns or update constraints if table already exists
ALTER TABLE public.admissions ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE public.admissions ADD COLUMN IF NOT EXISTS video_url text;
ALTER TABLE public.admissions ADD COLUMN IF NOT EXISTS profile_photo_url text;
ALTER TABLE public.admissions ADD COLUMN IF NOT EXISTS remarks text;
ALTER TABLE public.admissions ADD COLUMN IF NOT EXISTS ip_address text;

-- Also add all necessary document/video columns to profiles table if missing
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS video_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_photo_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS aadhaar_front_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS aadhaar_back_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pan_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS signature_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ip_address text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS allotted_exam_ids uuid[] DEFAULT '{}'::uuid[];

-- 2. Enable Row Level Security (RLS)
ALTER TABLE public.admissions ENABLE ROW LEVEL SECURITY;

-- 3. Drop existing policies if any to prevent conflicts
DO $$
BEGIN
  DROP POLICY IF EXISTS "Public insert admissions" ON public.admissions;
  DROP POLICY IF EXISTS "Public select admissions" ON public.admissions;
  DROP POLICY IF EXISTS "Public update admissions" ON public.admissions;
  DROP POLICY IF EXISTS "Public delete admissions" ON public.admissions;
EXCEPTION WHEN others THEN NULL;
END $$;

-- 4. Create Policies for admissions table
CREATE POLICY "Public insert admissions" ON public.admissions FOR INSERT WITH CHECK (true);
CREATE POLICY "Public select admissions" ON public.admissions FOR SELECT USING (true);
CREATE POLICY "Public update admissions" ON public.admissions FOR UPDATE USING (true);
CREATE POLICY "Public delete admissions" ON public.admissions FOR DELETE USING (true);

-- 5. Create storage buckets for admissions, aadhaar_cards, and video files
INSERT INTO storage.buckets (id, name, public)
VALUES ('admissions', 'admissions', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public)
VALUES ('aadhaar_cards', 'aadhaar_cards', true)
ON CONFLICT (id) DO UPDATE SET public = true;

INSERT INTO storage.buckets (id, name, public)
VALUES ('videos', 'videos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 6. Storage Policies for admissions, aadhaar_cards, and videos buckets
DO $$
BEGIN
  DROP POLICY IF EXISTS "Public Storage Select" ON storage.objects;
  DROP POLICY IF EXISTS "Public Storage Upload" ON storage.objects;
  DROP POLICY IF EXISTS "Public Storage Update" ON storage.objects;
  DROP POLICY IF EXISTS "Public Storage Delete" ON storage.objects;
EXCEPTION WHEN others THEN NULL;
END $$;

CREATE POLICY "Public Storage Select" ON storage.objects 
  FOR SELECT USING (bucket_id IN ('admissions', 'aadhaar_cards', 'videos'));

CREATE POLICY "Public Storage Upload" ON storage.objects 
  FOR INSERT WITH CHECK (bucket_id IN ('admissions', 'aadhaar_cards', 'videos'));

CREATE POLICY "Public Storage Update" ON storage.objects 
  FOR UPDATE USING (bucket_id IN ('admissions', 'aadhaar_cards', 'videos'));

CREATE POLICY "Public Storage Delete" ON storage.objects 
  FOR DELETE USING (bucket_id IN ('admissions', 'aadhaar_cards', 'videos'));

-- 7. Ensure admin_create_user RPC exists and functions smoothly
CREATE OR REPLACE FUNCTION public.admin_create_user(
  user_email text,
  user_password text,
  user_name text,
  user_role text,
  allotted_exams uuid[] DEFAULT '{}'::uuid[]
) RETURNS uuid AS $$
DECLARE
  new_user_id uuid;
  encrypted_pw text;
  normalized_email text;
BEGIN
  normalized_email := LOWER(TRIM(user_email));

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = normalized_email) THEN
    RAISE EXCEPTION 'User with this email already exists';
  END IF;

  IF user_role NOT IN ('admin', 'candidate') THEN
    RAISE EXCEPTION 'Invalid role specified. Role must be admin or candidate';
  END IF;

  new_user_id := gen_random_uuid();
  encrypted_pw := crypt(user_password, gen_salt('bf', 10));

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, 
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, 
    is_super_admin, created_at, updated_at
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', 
    new_user_id, 'authenticated', 'authenticated', 
    normalized_email, encrypted_pw, now(), 
    jsonb_build_object('provider', 'email', 'providers', array['email']), 
    jsonb_build_object('role', user_role, 'full_name', user_name),
    false, now(), now()
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, 
    last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), new_user_id, 
    jsonb_build_object('sub', new_user_id, 'email', normalized_email), 
    'email', normalized_email, now(), now(), now()
  );

  INSERT INTO public.profiles (id, email, full_name, role, allotted_exam_ids, profile_completed)
  VALUES (new_user_id, normalized_email, user_name, user_role, allotted_exams, false)
  ON CONFLICT (id) DO UPDATE SET 
    email = EXCLUDED.email, 
    full_name = EXCLUDED.full_name, 
    role = EXCLUDED.role,
    allotted_exam_ids = EXCLUDED.allotted_exam_ids;

  RETURN new_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, extensions;

-- 8. Reload schema cache
NOTIFY pgrst, 'reload schema';
