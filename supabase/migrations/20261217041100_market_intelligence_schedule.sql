-- Monthly public source refresh only: no Google Places scheduling.
select cron.schedule('ototr_market_monthly_dispatch','0 3 18 * *','select public.market_monthly_dispatch()');
select cron.schedule('ototr_market_monthly_collect','10 3 18 * *','select public.market_monthly_collect()');
