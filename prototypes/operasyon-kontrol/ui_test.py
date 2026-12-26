"""Çevrimdışı HTML üzerinde Chromium etkileşim testleri."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    errors=[]
    network=[]
    for width in (1440,1024,768,390,320):
        page=b.new_page(viewport={"width":width,"height":880})
        page.set_default_timeout(3500)
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("request",lambda r:network.append(r.url) if r.url.startswith("http") else None)
        page.goto(Path(__file__).with_name("OtoTR_Kontrol.html").resolve().as_uri())
        loc=page.locator
        click=page.click
        def fits():
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
            if loc("dialog[open]").count():
                assert loc("dialog").evaluate("d=>d.scrollWidth<=d.clientWidth"),width
        fits()
        assert loc("tbody tr").count()==7
        click('[data-filter="error"]')
        assert loc("tbody tr").count()==2
        page.select_option("#scope","Merkez")
        assert loc("tbody tr").count()==2
        click('[data-open="RAP-01"] .titlebtn')
        fits()
        assert "Rapor eksik" in loc("#detail").inner_text()
        assert loc("#present").count()==0
        click("#close")
        click("#resetFilter")
        click('[data-open="OPS-N"] .titlebtn')
        assert loc("#review").is_disabled()
        click("#assign")
        click("#review")
        click("#present")
        assert "CEO kararı bekliyor" in loc("#detail").inner_text()
        click("#close")
        click('[data-role="ceo"]')
        assert loc("table").count()==0 and loc(".decision").count()==2
        fits()
        click('[data-open="OPS-N"]')
        fits()
        page.fill("#decision","  x  ")
        click("#decide")
        assert loc("dialog[open]").count()==1
        page.fill("#decision","<i>Ek vardiya açılsın.</i>")
        click("#decide")
        assert loc(".decision").count()==1
        assert "<i>Ek vardiya" in loc("#view").inner_text()
        page.select_option("#mode","offline")
        assert loc('[role=alert]').count()==1 and "Ek vardiya" in loc("#view").inner_text()
        click('[data-open="SEO-GBP"]')
        assert loc("#decide").is_disabled()
        click("#close")
        click('[data-role="coo"]')
        click('[data-open="RAP-01"] .titlebtn')
        assert loc("#assign").is_disabled()
        click("#close")
        page.select_option("#mode","paused")
        assert "Duraklatıldı" in loc("table").inner_text()
        page.select_option("#mode","fixed")
        assert loc('[data-filter="clear"] .num').inner_text().startswith("7")
        click('[data-filter="late"]')
        assert loc(".empty").count()==1
        click("#reset")
        assert loc("tbody tr").count()==7
        page.close()
        print("OK", width, "px")
    b.close()
    assert not errors,errors
    assert not network,network
    print("OK · JavaScript hatası yok · HTTP isteği yok")
