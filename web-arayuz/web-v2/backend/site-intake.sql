create or replace function public.ototr_site_submit_v1(p_kind text,p_request_id uuid,p_hash text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r web_private.intake_receipts; rid uuid; ref text; b public.website_content; dt date; city text; district text; bid uuid;
begin
 if p_kind not in ('appointment','franchise') or p_request_id is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_REQUEST'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into r from web_private.intake_receipts where request_id=p_request_id;
 if found then
  if r.payload_hash<>p_hash or r.kind<>p_kind then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  return jsonb_build_object('ok',true,'referenceNo',r.reference_no,'duplicate',true);
 end if;
 if length(trim(coalesce(p_payload->>'fullName','')))<3 or coalesce(p_payload->>'phone','') !~ '^05[0-9]{9}$' or (p_payload->>'kvkkConsent')::boolean is distinct from true then raise exception 'INVALID_CONTACT'; end if;
 if p_kind='appointment' then
  select * into b from public.website_content where kind='branch' and status='published' and slug=p_payload->>'branchSlug';
  if found and exists(select 1 from public.branches where id=b.branch_id and is_active and status='ACTIVE') then
   city=b.details->>'city'; district=b.details->>'district'; bid=b.branch_id;
  elsif p_payload->>'branchSlug'='bursa-inegol-oto-ekspertiz' then
   city='Bursa'; district='İnegöl'; bid=null;
  else raise exception 'BRANCH_UNAVAILABLE'; end if;
  dt=(p_payload->>'preferredDate')::date;
  if dt is null or dt<(now() at time zone 'Europe/Istanbul')::date or dt>(now() at time zone 'Europe/Istanbul')::date+90 then raise exception 'INVALID_DATE'; end if;
  insert into public.public_appointment_requests(source,full_name,phone,province,district,plate,brand_model,service,preferred_date,preferred_time,note,kvkk_consent,contact_consent,consent_version,payload,request_meta)
  values('oto-tr.com/web',p_payload->>'fullName',p_payload->>'phone',city,district,nullif(p_payload->>'plate',''),nullif(p_payload->>'brandModel',''),p_payload->>'service',dt,p_payload->>'preferredTime',p_payload->>'note',true,false,'WEB-KVKK-2026-11',p_payload,jsonb_build_object('channel','sites-v2','branch_id',bid,'needs_branch_mapping',bid is null,'external_messages',false)) returning id into rid;
  ref='WEB-CRM-'||upper(left(rid::text,8));
 else
  if (p_payload->>'processingConsent')::boolean is distinct from true then raise exception 'PROCESSING_CONSENT_REQUIRED'; end if;
  insert into public.public_franchise_applications(source,full_name,phone,province,district,application_type,budget,region,has_location,square_meters,note,kvkk_consent,processing_consent,contact_consent,consent_version,payload,request_meta)
  values('oto-tr.com/web/franchise',p_payload->>'fullName',p_payload->>'phone',p_payload->>'province',p_payload->>'district',p_payload->>'applicationType',p_payload->>'budget',concat_ws(' / ',p_payload->>'province',p_payload->>'district'),p_payload->>'hasLocation',nullif(p_payload->>'squareMeters','')::integer,p_payload->>'note',true,true,coalesce((p_payload->>'contactConsent')::boolean,false),'FR-KVKK-2026-11',p_payload,jsonb_build_object('channel','sites-v2','external_messages',false)) returning id into rid;
  ref='WEB-FR-'||upper(left(rid::text,8));
 end if;
 insert into web_private.intake_receipts(request_id,kind,payload_hash,record_id,reference_no) values(p_request_id,p_kind,p_hash,rid,ref);
 return jsonb_build_object('ok',true,'referenceNo',ref,'duplicate',false);
end $$;
revoke all on function public.ototr_site_submit_v1(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.ototr_site_submit_v1(text,uuid,text,jsonb) to service_role;
create or replace function public.ototr_site_report_v1(p_report text,p_plate text)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when count(*)=1 then jsonb_build_object('plate',left(p_plate,2)||' *** '||right(p_plate,2),'date',max(report_date),'branch',max(branch),'service',max(package_name),'status',max(verification_status)) else null end
 from public.public_report_records
 where is_public and upper(regexp_replace(report_no,'[^a-zA-Z0-9]','','g'))=p_report
 and upper(regexp_replace(plate,'[^a-zA-Z0-9]','','g'))=p_plate
 and length(p_report) between 5 and 100 and length(p_plate) between 5 and 10
$$;
revoke all on function public.ototr_site_report_v1(text,text) from public,anon,authenticated;
grant execute on function public.ototr_site_report_v1(text,text) to service_role;
