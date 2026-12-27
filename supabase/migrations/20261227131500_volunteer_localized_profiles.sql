-- Additive only; existing display name, author attribution and preferred language are preserved.
alter table public.volunteers
  add column if not exists profile_name_ar text check (char_length(profile_name_ar) <= 100),
  add column if not exists profile_bio_ar text check (char_length(profile_bio_ar) <= 1000),
  add column if not exists profile_name_nl text check (char_length(profile_name_nl) <= 100),
  add column if not exists profile_bio_nl text check (char_length(profile_bio_nl) <= 1000),
  add column if not exists profile_name_en text check (char_length(profile_name_en) <= 100),
  add column if not exists profile_bio_en text check (char_length(profile_bio_en) <= 1000),
  add column if not exists profile_name_tr text check (char_length(profile_name_tr) <= 100),
  add column if not exists profile_bio_tr text check (char_length(profile_bio_tr) <= 1000);
update public.volunteers set profile_name_ar=coalesce(display_name,'') where char_length(coalesce(display_name,''))<=100 and profile_name_ar is null and (display_name ~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' or coalesce(preferred_language,'ar')='ar');
update public.volunteers set profile_name_nl=coalesce(display_name,'') where char_length(coalesce(display_name,''))<=100 and profile_name_nl is null and (display_name !~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' and preferred_language='nl');
update public.volunteers set profile_name_en=coalesce(display_name,'') where char_length(coalesce(display_name,''))<=100 and profile_name_en is null and (display_name !~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' and preferred_language='en');
update public.volunteers set profile_name_tr=coalesce(display_name,'') where char_length(coalesce(display_name,''))<=100 and profile_name_tr is null and (display_name !~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' and preferred_language='tr');
update public.volunteers set profile_bio_ar=coalesce(bio,'') where char_length(coalesce(bio,''))<=1000 and profile_bio_ar is null and (bio ~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' or coalesce(preferred_language,'ar')='ar');
update public.volunteers set profile_bio_nl=coalesce(bio,'') where char_length(coalesce(bio,''))<=1000 and profile_bio_nl is null and (bio !~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' and preferred_language='nl');
update public.volunteers set profile_bio_en=coalesce(bio,'') where char_length(coalesce(bio,''))<=1000 and profile_bio_en is null and (bio !~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' and preferred_language='en');
update public.volunteers set profile_bio_tr=coalesce(bio,'') where char_length(coalesce(bio,''))<=1000 and profile_bio_tr is null and (bio !~ '[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]' and preferred_language='tr');

-- Record absent versions explicitly; changing the preferred language must never move legacy text.
update public.volunteers set profile_name_ar=coalesce(profile_name_ar,''), profile_bio_ar=coalesce(profile_bio_ar,''), profile_name_nl=coalesce(profile_name_nl,''), profile_bio_nl=coalesce(profile_bio_nl,''), profile_name_en=coalesce(profile_name_en,''), profile_bio_en=coalesce(profile_bio_en,''), profile_name_tr=coalesce(profile_name_tr,''), profile_bio_tr=coalesce(profile_bio_tr,'') where char_length(coalesce(display_name,''))<=100 and profile_name_ar is null or profile_bio_ar is null or profile_name_nl is null or profile_bio_nl is null or profile_name_en is null or profile_bio_en is null or profile_name_tr is null or profile_bio_tr is null;
alter table public.volunteers
  alter column profile_name_ar set default '', alter column profile_name_ar set not null,
  alter column profile_bio_ar set default '', alter column profile_bio_ar set not null,
  alter column profile_name_nl set default '', alter column profile_name_nl set not null,
  alter column profile_bio_nl set default '', alter column profile_bio_nl set not null,
  alter column profile_name_en set default '', alter column profile_name_en set not null,
  alter column profile_bio_en set default '', alter column profile_bio_en set not null,
  alter column profile_name_tr set default '', alter column profile_name_tr set not null,
  alter column profile_bio_tr set default '', alter column profile_bio_tr set not null;
