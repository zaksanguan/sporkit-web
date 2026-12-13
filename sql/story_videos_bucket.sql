-- Private bucket for the branded videos made for Instagram Story sharing (issue #73).
-- Only the server (service role) reads and writes it; the app gets a short-lived signed link.
-- Safe to re-run.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-videos', 'story-videos', false, 157286400, array['video/mp4'])
on conflict (id) do update set public = false, file_size_limit = 157286400, allowed_mime_types = array['video/mp4'];
