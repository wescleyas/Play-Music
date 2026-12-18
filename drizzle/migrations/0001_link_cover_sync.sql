ALTER TABLE public.tracks ADD COLUMN IF NOT EXISTS cover_path text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='collections') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.collections; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='tracks') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tracks; END IF;
END $$;