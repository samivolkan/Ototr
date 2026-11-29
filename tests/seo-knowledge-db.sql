begin;
do $$
declare actor uuid; saved jsonb; doc uuid; n integer; body jsonb:='{"title":"QA synthetic training","body":"Synthetic fixture, not business policy.","category":"knowledge","branch":"all","agent":"all","source_url":"","valid_until":"","change_note":"Rollback-only QA"}';
begin
 select connected_by into actor from public.google_business_connections where id='ototr-primary';
 if actor is null then raise exception 'TEST_OWNER_MISSING';end if;
 saved:=public.seo_knowledge_write(actor,'save',null,0,body);doc:=(saved->>'id')::uuid;
 if (select approved_revision from public.seo_knowledge_documents where id=doc) is not null then raise exception 'DRAFT_AUTO_APPROVED';end if;
 perform public.seo_knowledge_write(actor,'approve',doc,1);
 perform public.seo_knowledge_write(actor,'save',doc,1,body||'{"body":"Synthetic corrected fixture"}');
 if (select approved_revision from public.seo_knowledge_documents where id=doc)<>1 then raise exception 'OLD_APPROVAL_LOST';end if;
 begin perform public.seo_knowledge_write(actor,'approve',doc,1);raise exception 'STALE_ACCEPTED';exception when others then if sqlerrm<>'REVISION_CONFLICT' then raise;end if;end;
 begin perform public.seo_knowledge_write(gen_random_uuid(),'archive',doc,2);raise exception 'CROSS_OWNER_ACCEPTED';exception when others then if sqlerrm<>'NOT_FOUND' then raise;end if;end;
 perform public.seo_knowledge_write(actor,'approve',doc,2);
 perform public.seo_knowledge_write(actor,'archive',doc,2);
 begin perform public.seo_knowledge_write(actor,'save',doc,2,body);raise exception 'ARCHIVE_EDIT_ACCEPTED';exception when others then if sqlerrm<>'ARCHIVED' then raise;end if;end;
 perform public.seo_knowledge_write(actor,'restore',doc,2);
 perform public.seo_knowledge_write(actor,'save',doc,2,body||'{"valid_until":"2000-01-01"}');
 begin perform public.seo_knowledge_write(actor,'approve',doc,3);raise exception 'EXPIRED_APPROVED';exception when others then if sqlerrm<>'EXPIRED' then raise;end if;end;
 if jsonb_array_length(public.seo_knowledge_list(gen_random_uuid()))<>0 then raise exception 'OWNER_LEAK';end if;
 select count(*) into n from public.seo_knowledge_revisions where document_id=doc;if n<>3 then raise exception 'HISTORY_LOST';end if;
 if has_function_privilege('authenticated','public.seo_knowledge_write(uuid,text,uuid,integer,jsonb)','execute') or has_table_privilege('anon','public.seo_knowledge_documents','select') then raise exception 'PUBLIC_ACCESS';end if;
end $$;
rollback;
select 'PASS: drafts, approval, history, optimistic locking, owner isolation, archive, expiry, grants; all fixture writes rolled back' as result;
