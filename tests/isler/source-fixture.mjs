import { readFile } from 'node:fs/promises';

export async function installSourceFixtures(db) {
  await db.exec(`
      create table public.google_review_work_items(id uuid primary key,branch_id text,status text);
      create table app_private.review_ops_cases(work_item_id uuid,state text,opened_at timestamptz);
      create table public.saha_visit_tasks(id uuid primary key,branch text,state text,due_on date,created_at timestamptz);
      create table public.public_complaints(id uuid primary key,source text,status text,created_at timestamptz,payload jsonb);
      create table public.support_tickets(id uuid primary key,category text,severity text,status text,sla_due_at timestamptz,created_at timestamptz);
      create table public.finance_transactions(id uuid primary key,status text,due_date date,created_at timestamptz);
      create schema finance;
      create table finance.dispute_work_items(id uuid primary key,legal_entity_id uuid,status text,created_at_utc timestamptz,response_due_at_utc timestamptz,resolution_due_at_utc timestamptz);
      create table public.public_franchise_applications(id uuid primary key,source text,status text,created_at timestamptz,payload jsonb);
      create table app_private.franchise_web_demo_tasks(application_id uuid);
      create table public.franchise_cases(id uuid primary key,created_at timestamptz);
      create table public.franchise_followup_tasks(id uuid primary key,franchise_case_id uuid,status text,due_at timestamptz);
    `);
  for (const name of ['20261211182737_task2_live_source_bridge.sql','20261211184927_task2_extended_sources.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
  }
}
