"""Package the current TASK2 build for local Windows use; never deploy it."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
import zipfile

SOURCE = Path(__file__).resolve().parent
REPO = SOURCE.parents[1]


def build(output, screenshots=None):
    output = Path(output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="ototr-local-", dir=output.parent) as staging:
        package = Path(staging) / "OTOTR-Yerel-Demo"
        package.mkdir()
        for name in ("Baslat.ps1", "Baslat.cmd", "README.md"):
            encoding = "utf-8-sig" if name.endswith(".ps1") else "utf-8"
            text = (SOURCE / name).read_text(encoding="utf-8-sig")
            (package / name).write_text(text, encoding=encoding, newline="\r\n")
        shutil.copyfile(REPO / "docs/task2-g01-g19-status.md", package / "G01-G19-Durum.md")
        shutil.copyfile(REPO / "docs/task2-acceptance-results.md", package / "Kontrol-Sonuclari.md")
        shutil.copyfile(REPO / "docs/task2-mobile-status.md", package / "Mobil-Durum.md")
        shutil.copyfile(REPO / "isler/gr8r/design-qa.md", package / "Mobil-Tasarim-Kontrolu.md")
        if screenshots:
            (package / "Ekranlar").mkdir()
            for picture in sorted(Path(screenshots).glob("[0-9][0-9]-*.png")):
                shutil.copyfile(picture, package / "Ekranlar" / picture.name)
        app = package / "site/Ototr/isler/app"
        shutil.copytree(REPO / "isler/app", app)
        html = (app / "index.html").read_text(encoding="utf-8")
        html = re.sub(r'\s*<link\b[^>]*href="https://fonts\.(?:googleapis|gstatic)\.com[^>]*>', '', html, flags=re.I)
        html = re.sub(r'\s*<script\s+src="../../task-merkezi-v2/js/runtime-config\.js"\s*></script>', '', html)
        if "runtime-config.js" in html or "fonts.googleapis.com" in html:
            raise ValueError("Offline HTML still refers to external runtime assets")
        html = html.replace("<head>", '<head>\n    <script src="./demo-local.js"></script>', 1)
        (app / "index.html").write_text(html, encoding="utf-8")
        (app / "demo-local.js").write_text("""// Force the sample workspace before the application module starts.
const localDemoUrl = new URL(location.href);
localDemoUrl.searchParams.set('demo', 'task');
history.replaceState(null, '', localDemoUrl.href);
window.OTOTR_SUPABASE_CONFIG = {
  url: location.origin + '/demo-offline', publishableKey: 'local-demo-only',
  islerApi: location.origin + '/demo-offline/api'
};
""", encoding="utf-8")
        site = package / "site"
        (site / "index.html").write_text('<!doctype html><html lang="tr"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/Ototr/isler/app/?demo=task#home"><title>OTOTR yerel demo</title><a href="/Ototr/isler/app/?demo=task#home">Görev Takip demosunu aç</a></html>', encoding="utf-8")
        info = '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>OTOTR yerel demo</title><h1>OTOTR Görev Takip demosu</h1><p>Bu paket TASK2 örnek çalışma alanını içerir. Canlı ERP modülleri ve gerçek ajan hizmetleri bu pakette bulunmaz.</p><a href="/Ototr/isler/app/?demo=task#home">Görev Takip’e dön</a></html>'
        (site / "Ototr/index.html").write_text(info, encoding="utf-8")
        office = site / "Ototr/ajan-ofisi"
        office.mkdir()
        (office / "index.html").write_text(info, encoding="utf-8")
        shutil.copyfile(REPO / "ajan-ofisi/office-data.json", office / "office-data.json")
        hashes = {p.relative_to(package).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                  for p in sorted(package.rglob("*")) if p.is_file()}
        (package / "package-manifest.json").write_text(json.dumps({
            "built_at": datetime.now(timezone.utc).isoformat(),
            "source": "current local working tree", "demo_only": True,
            "requires_chatgpt": False, "includes_live_credentials": False,
            "files_sha256": hashes,
        }, ensure_ascii=False, indent=2), encoding="utf-8")
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for path in sorted(package.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(package.parent).as_posix())
    print(json.dumps({"archive": str(output), "bytes": output.stat().st_size,
                      "sha256": hashlib.sha256(output.read_bytes()).hexdigest()}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    parser.add_argument("--screenshots")
    args = parser.parse_args()
    build(args.output, args.screenshots)
