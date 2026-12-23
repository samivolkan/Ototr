import unittest
from audit_local_seo import inspect, Page


class LocalAuditTests(unittest.TestCase):
    def test_invalid_schema_and_noindex_are_flagged(self):
        html = '<title>Test</title><h1>Test</h1><meta name="robots" content="noindex"><script type="application/ld+json">{bad}</script>'
        checks = {c["id"]: c for c in inspect("https://ototr.com/test", (200, "https://ototr.com/test", {}, html), None)}
        self.assertEqual(checks["indexable"]["result"], "review")
        self.assertEqual(checks["jsonld"]["result"], "review")
        self.assertEqual(checks["internal"]["result"], "unknown")

    def test_business_phone_and_directory(self):
        url = "https://ototr.com/test"
        html = '''<title>Test</title><h1>Test</h1><link rel="canonical" href="/test">
        <a href="tel:+905551234567">Ara</a><script type="application/ld+json">
        {"@type":"AutomotiveBusiness","name":"Test","address":{"streetAddress":"Test"},
        "telephone":"+905551234567","openingHoursSpecification":[{}],"geo":{},"hasMap":"map"}
        </script>'''
        checks = {c["id"]: c for c in inspect(url, (200, url, {}, html), {url})}
        for key in ("canonical", "jsonld", "business", "phone", "internal"):
            self.assertEqual(checks[key]["result"], "pass", key)
        self.assertEqual(checks["hours"]["result"], "review")

    def test_directory_relative_links(self):
        page = Page()
        page.feed('<a href="/bursa/inegol/oto-ekspertiz">İnegöl</a>')
        self.assertEqual(page.links, ["/bursa/inegol/oto-ekspertiz"])


if __name__ == "__main__":
    unittest.main()
