import json
import unittest
from datetime import datetime
from unittest.mock import patch
from scripts.tenders import collect, details, refresh, IST, PORTAL, DISTRICTS, SOURCES, NSDC, eligible


class Tenders(unittest.TestCase):
    def test_district_coverage_and_description_fallback(self):
        self.assertEqual(len({SOURCES[name] for name in DISTRICTS}), 30)
        page = """<table><th class="views-field-field-d-office-name">Office Name</th><tbody>
        <tr><td>1</td><td></td><td>Skill development</td><td>DMF</td>
        <td>10-12-2026</td><td>01-01-2027</td><td><a href="/a.pdf">RFP</a><a href="/b.pdf">Update</a></td></tr>
        <tr><td>2</td><td>ITI hostel mess</td><td></td><td></td><td>10-12-2026</td><td>01-01-2027</td><td></td></tr>
        </tbody></table><table><tr><td>Advertisement</td></tr></table>"""
        items = collect("Cuttack", "2026-12-22", lambda _: page)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["office"], "DMF")
        self.assertEqual(items[0]["title"], "Skill development")
        self.assertEqual(len(items[0]["documents"]), 2)

    @patch.dict("scripts.tenders.SOURCES", {PORTAL: SOURCES[PORTAL]}, clear=True)
    def test_rotating_homepage(self):
        page = """<table><th>Tender Title</th><th>Closing Date</th></table>
        <table><tbody><tr><th>Vocational training</th><td>ABC</td>
        <td>30-Dec-2026 05:30 PM</td><td>31-Dec-2026 11:00 AM</td></tr></tbody></table>"""
        now = datetime(2026, 12, 22, tzinfo=IST)
        result = refresh({}, now, lambda _: page)
        self.assertEqual(result[PORTAL]["items"][0]["time"], "17:30")
        rotated = refresh(result, now, lambda _: page.replace("Vocational training", "Road work"))
        self.assertEqual(rotated[PORTAL]["items"], result[PORTAL]["items"])

    def test_paginated_state_listing(self):
        def load(url):
            title = "Skill development" if "?page=1" in url else "Road works"
            next_page = '' if "?page=1" in url else '<a rel="next"></a>'
            return f"""<table><tr><td>1</td><td>{title}</td><td>01-02-2027</td>
            <td>05-02-2027<br>End Time: 05:00 P.M.</td><td>RFP-1</td>
            <td><a href="/files/a b.pdf">Notice</a><a href="https://example.org">Bad</a></td>
            </tr></table>{next_page}"""
        rows = collect("Government of Odisha", "2027-02-01", load, lambda *_: {})
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["time"], "17:00")
        self.assertEqual(rows[0]["documents"], ["https://odisha.gov.in/files/a%20b.pdf"])
        self.assertEqual(collect("Government of Odisha", "2027-02-06", load), [])

    def test_pmkvy_keywords_and_exclusions(self):
        self.assertNotIn("World Skill Center", SOURCES)
        self.assertTrue(eligible(dict(title="Empanelment", reference="PM-KVY/2026/01")))
        self.assertTrue(eligible(dict(title="Empanelment", office="Pradhan Mantri Kaushal Vikas Yojna")))
        self.assertFalse(eligible(dict(title="World Skill Centre PMKVY training")))
        self.assertFalse(eligible(dict(title="Skill training", reference="WSC/12")))
        self.assertFalse(eligible(dict(title="Cancellation of PMKVY training")))

    @patch.dict("scripts.tenders.SOURCES", {NSDC: SOURCES[NSDC]}, clear=True)
    def test_nsdc_scope_pagination_and_scheme_tag(self):
        def load(url):
            index = int(url.split("=")[-1])
            def row(title, end="2027-01-10"):
                return dict(title=title, field_tender_no="RFP-5", field_tenders_department="Training",
                            field_bid_start_date="2026-12-01", field_bid_submission_date=end,
                            field_tender_document="https://example.com/untrusted.pdf")
            rows = [row("PMKVY in Kerala"), row("PMKVY Odisha", "2026-12-10"), row("Odisha skill training")]
            if index:
                rows = [row("Pradhan Mantri Kaushal Vikas Yojana in Odisha"), row("PMKVY 4.0 pan-India")]
            return json.dumps(dict(rows=rows, pager=dict(current_page=index, total_pages=2)))
        result = refresh({}, datetime(2026, 12, 22, tzinfo=IST), load)
        self.assertEqual([item["scheme"] for item in result[NSDC]["items"]], ["PMKVY", "PMKVY"])
        self.assertFalse(result[NSDC]["items"][0]["documents"])

    def test_changed_closing_date_ignores_original_time(self):
        text = "RFP No: R/1 Last date & Time for Submission of bids 11.01.2027 at 02:00 PM IST"
        self.assertEqual(details(text, "2027-01-11")["time"], "14:00")
        self.assertFalse(details(text, "2027-01-12")["time"])

    @patch.dict("scripts.tenders.SOURCES", {key: SOURCES[key] for key in ("DSDE", "DTET")}, clear=True)
    def test_failure_preserves_only_unexpired_notices(self):
        previous = {"DSDE": {"checked": "2027-01-01", "items": [{"title": "Skill training", "end": "2027-01-05"}, {"end": "2027-01-01"}]}}
        result = refresh(previous, datetime(2027, 1, 2, tzinfo=IST), lambda url: "unrecognised" if "dsde" in url else "Content Not Available")
        self.assertTrue(result["DSDE"]["failed"])
        self.assertEqual(result["DSDE"]["items"], [{"title": "Skill training", "end": "2027-01-05"}])
        self.assertFalse(result["DTET"]["failed"])
