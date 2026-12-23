"""Read-only public OTOTR branch audit. No credentials or external writes."""
import argparse
import json
import re
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

BASE = "https://ototr.com"
BRANCHES = {
    "nilufer": ("Nilüfer", BASE + "/bursa/nilufer/oto-ekspertiz"),
    "inegol": ("İnegöl", BASE + "/bursa/inegol/oto-ekspertiz"),
    "gebze": ("Gebze", BASE + "/kocaeli/gebze/oto-ekspertiz"),
}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.canonical = []
        self.links = []
        self.h1 = 0
        self.title = []
        self.robots = []
        self.scripts = []
        self.mode = None
        self.buffer = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "link" and "canonical" in (a.get("rel") or "").lower().split():
            self.canonical.append(a.get("href", ""))
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        if tag == "h1":
            self.h1 += 1
        if tag == "meta" and (a.get("name") or "").lower() in ("robots", "googlebot"):
            self.robots.append(a.get("content", ""))
        if tag == "title" or tag == "script" and (a.get("type") or "").lower() == "application/ld+json":
            self.mode = tag
            self.buffer = []

    def handle_data(self, data):
        if self.mode:
            self.buffer.append(data)

    def handle_endtag(self, tag):
        if tag == self.mode:
            if tag == "title":
                self.title.append("".join(self.buffer))
            else:
                self.scripts.append("".join(self.buffer))
            self.mode = None


def fetch(url):
    if urlparse(url).hostname != "ototr.com":
        raise ValueError("Only ototr.com is allowed")
    with urlopen(Request(url, headers={"User-Agent": "OTOTR-Local-Audit/1.0"}), timeout=20) as response:
        if urlparse(response.url).hostname != "ototr.com":
            raise ValueError("Unexpected redirect")
        return response.status, response.url, response.headers, response.read(2_000_000).decode("utf-8", "replace")


def inspect(url, fetched, directory_links):
    status, final, headers, html = fetched
    page = Page()
    page.feed(html)
    objects = []
    invalid = 0
    for script in page.scripts:
        try:
            obj = json.loads(script)
            objects.extend(obj if isinstance(obj, list) else [obj])
        except (ValueError, TypeError):
            invalid += 1
    nodes = []
    for obj in objects:
        if isinstance(obj, dict):
            nodes.append(obj)
            if isinstance(obj.get("@graph"), list):
                nodes.extend(x for x in obj["@graph"] if isinstance(x, dict))
    types = {"AutomotiveBusiness", "AutoRepair", "LocalBusiness", "Automotive", "ProfessionalService"}
    business = next((n for n in nodes if types.intersection(
        n.get("@type") if isinstance(n.get("@type"), list) else [n.get("@type")])), {})
    phones = {re.sub(r"\D", "", x[4:])[-10:] for x in page.links if x.lower().startswith("tel:")}
    schema_phone = re.sub(r"\D", "", str(business.get("telephone", "")))[-10:]
    canonical = [urljoin(final, x) for x in page.canonical]
    noindex = bool(re.search(r"\b(noindex|none)\b", ",".join(page.robots) + "," + headers.get("X-Robots-Tag", ""), re.I))
    checks = [
        ("http", "HTTP erişimi", status == 200, str(status), "Sunucu yanıtını kontrol edin."),
        ("canonical", "Canonical adresi", canonical == [url], ", ".join(canonical) or "Yok", "Tek canonical adresi şubenin kalıcı URL'sine eşitleyin."),
        ("heading", "Başlık ve H1", bool(page.title and page.title[0].strip() and page.h1 == 1), f"{page.h1} H1", "Şubeye özgü başlık ve tek H1 kullanın."),
        ("indexable", "Dizinleme talimatı", not noindex, "noindex var" if noindex else "noindex görülmedi", "Meta ve HTTP başlıklarını inceleyin; Google dizinini GSC'den doğrulayın."),
        ("jsonld", "JSON-LD", bool(page.scripts and not invalid), f"{len(page.scripts)} blok, {invalid} hatalı", "Yapılandırılmış veriyi doğrulayın."),
        ("business", "Yerel işletme verisi", bool(business.get("name") and business.get("address")), str(business.get("@type", "Bulunamadı")), "Şube adı ve adresini gerçek GBP kaydıyla karşılaştırın."),
        ("phone", "Telefon tutarlılığı", bool(schema_phone and schema_phone in phones), "Schema ile tel bağlantısı karşılaştırıldı", "Şube telefonunu GBP ve web sayfasıyla doğrulayın."),
        ("hours", "Saat, konum ve harita", bool(business.get("openingHoursSpecification") and business.get("geo") and business.get("hasMap")), "JSON-LD alanları kontrol edildi", "Saat, koordinat ve harita adresini GBP ile doğrulayın."),
        ("internal", "Şube dizininden bağlantı", url in directory_links if directory_links is not None else None, "Şubeler sayfası bağlantıları", "Şube dizininde taranabilir bağlantıyı doğrulayın."),
    ]
    return [{"id": key, "label": label, "result": "unknown" if ok is None else "pass" if ok else "review",
             "evidence": evidence, "action": action} for key, label, ok, evidence, action in checks]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default=str(Path(__file__).with_name("local-seo-audit.json")))
    args = parser.parse_args()
    try:
        _, final, _, html = fetch(BASE + "/subeler")
        directory = Page()
        directory.feed(html)
        links = {urljoin(final, x).rstrip("/") for x in directory.links}
    except Exception:
        links = None
    branches = []
    for key, (name, url) in BRANCHES.items():
        try:
            checks = inspect(url, fetch(url), links)
        except Exception as error:
            checks = [{"id": "fetch", "label": "Sayfa erişimi", "result": "unknown",
                       "evidence": type(error).__name__, "action": "Bağlantıyı yeniden kontrol edin."}]
        branches.append({"id": key, "name": name, "url": url, "checks": checks})
    report = {"version": 1, "checkedAt": datetime.now(timezone.utc).isoformat(),
              "scope": "public-html", "branches": branches}
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Branches:", len(branches), "Checks:", sum(len(b["checks"]) for b in branches))


if __name__ == "__main__":
    main()
