-- Additive only. Existing public terms remain published, not legally verified.
create table public.legal_glossary (
  id uuid primary key default gen_random_uuid(),
  term_ar text not null default '' check (char_length(term_ar) <= 200),
  definition_ar text not null default '' check (char_length(definition_ar) <= 12000),
  term_nl text not null default '' check (char_length(term_nl) <= 200),
  definition_nl text not null default '' check (char_length(definition_nl) <= 12000),
  term_en text not null default '' check (char_length(term_en) <= 200),
  definition_en text not null default '' check (char_length(definition_en) <= 12000),
  term_tr text not null default '' check (char_length(term_tr) <= 200),
  definition_tr text not null default '' check (char_length(definition_tr) <= 12000),
  source_url text check (source_url is null or (char_length(source_url) <= 2000 and source_url ~ '^https://[^[:space:]]+$')),
  status text not null default 'draft' check (status in ('draft','pending_review','published','unpublished')),
  legacy_seed boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint glossary_published_complete check (status <> 'published' or (btrim(term_ar) <> '' and btrim(definition_ar) <> '' and btrim(term_nl) <> '' and btrim(definition_nl) <> '' and btrim(term_en) <> '' and btrim(definition_en) <> '' and btrim(term_tr) <> '' and btrim(definition_tr) <> '' and (source_url is not null or legacy_seed)))
);
alter table public.legal_glossary enable row level security;
revoke all on public.legal_glossary from public, anon, authenticated;
grant select on public.legal_glossary to anon, authenticated;
grant insert (term_ar, definition_ar, term_nl, definition_nl, term_en, definition_en, term_tr, definition_tr, source_url, status) on public.legal_glossary to authenticated;
grant update (term_ar, definition_ar, term_nl, definition_nl, term_en, definition_en, term_tr, definition_tr, source_url, status, updated_at) on public.legal_glossary to authenticated;
create policy glossary_public_read on public.legal_glossary for select to anon, authenticated using (status = 'published');
create policy glossary_admin_read on public.legal_glossary for select to authenticated using ((select auth.uid()) = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
create policy glossary_admin_insert on public.legal_glossary for insert to authenticated with check ((select auth.uid()) = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
create policy glossary_admin_update on public.legal_glossary for update to authenticated using ((select auth.uid()) = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid) with check ((select auth.uid()) = '04a0788a-6043-4383-875e-8edd68c9adf3'::uuid);
insert into public.legal_glossary (term_ar, definition_ar, term_nl, definition_nl, term_en, definition_en, term_tr, definition_tr, status, legacy_seed) values
('استئناف', 'طلب مراجعة قرار أمام جهة قضائية أعلى.', 'Hoger beroep', 'Een verzoek aan een hogere rechter om een uitspraak opnieuw te beoordelen.', 'Appeal', 'A request for a higher court to review a decision.', 'İstinaf', 'Bir mahkeme kararının üst mahkeme tarafından yeniden incelenmesini isteme.', 'published', true),
('اعتراض', 'اعتراض رسمي على قرار أو مطالبة، وفق الإجراء والمهلة المحددين.', 'Bezwaar', 'Een formele reactie op een besluit of claim, binnen de toepasselijke termijn.', 'Objection', 'A formal challenge to a decision or claim, within the applicable process and time limit.', 'İtiraz', 'Bir karara veya talebe, belirlenen usul ve süre içinde resmî karşı çıkma.', 'published', true),
('تصريح الإقامة', 'وثيقة تسمح لشخص بالإقامة في بلد وفق شروط محددة.', 'Verblijfsvergunning', 'Een document waarmee iemand onder bepaalde voorwaarden in een land mag verblijven.', 'Residence permit', 'A document allowing someone to live in a country under specific conditions.', 'Oturma izni', 'Bir kişinin belirli şartlarla ülkede kalmasına izin veren belge.', 'published', true),
('المساعدة القانونية', 'دعم قانوني، وقد يشمل محامياً، وفق الشروط المعمول بها.', 'Rechtsbijstand', 'Juridische hulp, soms van een advocaat, volgens de geldende voorwaarden.', 'Legal aid', 'Legal support, sometimes including a lawyer, subject to applicable conditions.', 'Hukuki yardım', 'Geçerli şartlara göre avukat desteğini de içerebilen hukuki destek.', 'published', true),
('المحكمة', 'جهة مستقلة تنظر في النزاعات وتصدر قرارات قضائية.', 'Rechtbank', 'Een onafhankelijke instantie die geschillen behandelt en rechterlijke uitspraken doet.', 'Court', 'An independent body that hears disputes and issues judicial decisions.', 'Mahkeme', 'Uyuşmazlıkları inceleyen ve yargı kararı veren bağımsız kurum.', 'published', true),
('العقد', 'اتفاق ينشئ حقوقاً والتزامات بين طرفين أو أكثر.', 'Overeenkomst', 'Een afspraak die rechten en verplichtingen tussen partijen vastlegt.', 'Contract', 'An agreement that creates rights and duties between parties.', 'Sözleşme', 'Taraflar arasında hak ve yükümlülükler oluşturan anlaşma.', 'published', true),
('المسؤولية القانونية', 'واجب تحمّل آثار فعل أو امتناع وفق القانون.', 'Aansprakelijkheid', 'De juridische verplichting om gevolgen van handelen of nalaten te dragen.', 'Liability', 'The legal duty to bear the consequences of an act or omission.', 'Hukuki sorumluluk', 'Bir eylem veya ihmalin sonuçlarını hukuka göre üstlenme yükümlülüğü.', 'published', true),
('المهلة القانونية', 'الفترة المحددة قانوناً لاتخاذ إجراء أو تقديم طلب.', 'Wettelijke termijn', 'De wettelijk bepaalde periode om een stap te zetten of aanvraag in te dienen.', 'Legal time limit', 'The period set by law to take a step or submit an application.', 'Yasal süre', 'Bir işlem yapmak veya başvuru sunmak için kanunda belirlenen süre.', 'published', true),
('البيانات الشخصية', 'معلومات تتعلق بشخص معروف أو يمكن التعرف عليه.', 'Persoonsgegevens', 'Informatie over een geïdentificeerde of identificeerbare persoon.', 'Personal data', 'Information relating to an identified or identifiable person.', 'Kişisel veriler', 'Kimliği belirli veya belirlenebilir bir kişi hakkındaki bilgiler.', 'published', true);
