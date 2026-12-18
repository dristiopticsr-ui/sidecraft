-- SIDECRAFT Flow Studio workflows
-- Applied to project vwjykcjzfnbpksgcvojr on 2026-12-18.
create table if not exists public.workflows (
 id uuid primary key default gen_random_uuid(),
 slug text unique not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
 title text not null check (char_length(title) between 1 and 120),
 description text,
 category text not null check (category in ('Creator','Student','Business','Developer','Productivity')),
 input_label text not null default 'Paste your topic or rough notes',
 input_placeholder text,
 steps jsonb not null check (jsonb_typeof(steps)='array' and jsonb_array_length(steps) between 2 and 5),
 language_support boolean not null default true,
 is_public boolean not null default true,
 runs_count integer not null default 0 check (runs_count >= 0),
 created_by uuid references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.workflows enable row level security;
revoke all on public.workflows from anon, authenticated;
grant select,insert,update,delete on public.workflows to authenticated;
grant select on public.workflows to anon;
drop policy if exists "Public and owners can read workflows" on public.workflows;
create policy "Public and owners can read workflows" on public.workflows for select to anon,authenticated
using (is_public=true or (select auth.uid())=created_by);
drop policy if exists "Authenticated users create own workflows" on public.workflows;
create policy "Authenticated users create own workflows" on public.workflows for insert to authenticated
with check ((select auth.uid())=created_by);
drop policy if exists "Owners update own workflows" on public.workflows;
create policy "Owners update own workflows" on public.workflows for update to authenticated
using ((select auth.uid())=created_by) with check ((select auth.uid())=created_by);
drop policy if exists "Owners delete own workflows" on public.workflows;
create policy "Owners delete own workflows" on public.workflows for delete to authenticated
using ((select auth.uid())=created_by);

create or replace function public.increment_workflow_runs(workflow_slug text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if workflow_slug is null or workflow_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then raise exception 'Invalid workflow slug'; end if;
 update public.workflows set runs_count=least(runs_count::bigint+1,2147483647)::integer
 where slug=workflow_slug and is_public=true;
end;
$$;
revoke all on function public.increment_workflow_runs(text) from public;
grant execute on function public.increment_workflow_runs(text) to anon,authenticated;

insert into public.workflows(slug,title,description,category,input_label,input_placeholder,steps,is_public) values
('youtube-reel-launch-kit','YouTube & Reel Launch Kit','Turn a topic into a ready-to-publish short-form video package.','Creator','What is your video about?','Describe the topic, audience and key message…','[{"id":"hook","title":"Viral Hook","instruction":"Write 3 distinct attention-grabbing opening hooks and choose the strongest."},{"id":"script","title":"Full Script","instruction":"Write an engaging video script with scene cues and a clear CTA."},{"id":"seo","title":"SEO Title & Description","instruction":"Create an accurate searchable title and concise description."},{"id":"hashtags","title":"Hashtags","instruction":"Suggest relevant, non-spammy hashtags."},{"id":"thumbnail","title":"Thumbnail Prompt","instruction":"Write a detailed thumbnail image-generation prompt."}]',true),
('student-exam-cram-kit','Student Exam Cram Kit','Convert a chapter or topic into focused revision material.','Student','Paste your chapter or topic','Add notes, chapter text or a syllabus topic…','[{"id":"summary","title":"Simple Summary","instruction":"Explain the material in simple language, preserving key facts."},{"id":"mcq","title":"10 MCQs with Answers","instruction":"Create 10 useful multiple-choice questions and mark the correct answers."},{"id":"definitions","title":"Key Definitions","instruction":"List important terms with concise, accurate definitions."},{"id":"revision","title":"5-Minute Revision Sheet","instruction":"Create a compact last-minute revision sheet."}]',true),
('small-business-promo-pack','Small Business Promo Pack','Create consistent, customer-friendly promotional copy.','Business','Describe your business and offer','Include product, price, audience, offer and contact details…','[{"id":"whatsapp","title":"WhatsApp Broadcast","instruction":"Write a concise, friendly WhatsApp broadcast."},{"id":"instagram","title":"Instagram Caption","instruction":"Write a strong caption with a hook and relevant hashtags."},{"id":"banner","title":"Offer Banner Copy","instruction":"Create clear banner headline, supporting line and CTA."},{"id":"reply","title":"Polite Customer Reply","instruction":"Draft a warm professional reply to a likely customer question."}]',true),
('job-resume-booster','Job & Resume Booster','Improve job-search materials while keeping claims truthful.','Productivity','Paste your resume and target role','Add resume text and the role or job description…','[{"id":"keywords","title":"ATS Keyword Check","instruction":"Identify relevant keywords present and missing; do not invent experience."},{"id":"summary","title":"Improved Summary","instruction":"Rewrite the professional summary using only supplied facts."},{"id":"cover","title":"Cover Letter","instruction":"Draft a tailored cover letter with placeholders for missing facts."},{"id":"interview","title":"5 Interview Q&As","instruction":"Create five role-relevant interview questions and truthful answer frameworks."}]',true),
('idea-to-startup-blueprint','Idea to Startup Blueprint','Shape an early idea into a practical, low-cost launch plan.','Business','Describe your idea','Explain the problem, proposed solution and intended audience…','[{"id":"audience","title":"Target Audience","instruction":"Define likely early users and their problems."},{"id":"value","title":"Value Proposition","instruction":"Write a specific value proposition and differentiation."},{"id":"launch","title":"Free Launch Plan","instruction":"Build a realistic, low-cost first launch plan."},{"id":"landing","title":"Landing Page Copy","instruction":"Draft a concise landing page structure and copy."}]',true),
('messy-notes-action-kit','Messy Notes to Action Kit','Turn unstructured notes into clear next steps and replies.','Productivity','Paste your messy notes','Paste messages, meeting notes, tasks or rough ideas…','[{"id":"summary","title":"Clean Summary","instruction":"Summarize the key information clearly."},{"id":"checklist","title":"Priority Checklist","instruction":"Extract actionable tasks and prioritize them as Do Now, Next or Later."},{"id":"dates","title":"Dates & Tasks","instruction":"Extract dates, deadlines, people and task owners; do not guess."},{"id":"reply","title":"Ready Reply","instruction":"Draft a short, context-appropriate reply."}]',true)
on conflict(slug) do update set title=excluded.title,description=excluded.description,category=excluded.category,input_label=excluded.input_label,input_placeholder=excluded.input_placeholder,steps=excluded.steps,is_public=true;
