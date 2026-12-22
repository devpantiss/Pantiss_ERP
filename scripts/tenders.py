"""Refresh the public Odisha skill development tender feed."""
import json
from html import unescape
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from functools import lru_cache
from io import BytesIO
from pypdf import PdfReader
import re
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote, urljoin, urlsplit

from bs4 import BeautifulSoup
from playwright.sync_api import Error as BrowserError, sync_playwright

IST = timezone(timedelta(hours=5, minutes=30))
FEED = Path(__file__).resolve().parents[1] / "public/odisha-tenders.json"
PORTAL = "Odisha eProcurement"
NSDC = "NSDC"
NSDC_API = "https://api1.nsdcindia.org/api/tenders-list"
DISTRICTS = """Angul Balasore Balangir Bargarh Bhadrak Boudh Cuttack Deogarh Dhenkanal
Gajapati Ganjam Jagatsinghpur Jajpur Jharsuguda Kalahandi Kandhamal Kendrapara Kendujhar
Khordha Koraput Malkangiri Mayurbhanj Nabarangpur Nayagarh Nuapada Puri Rayagada Sambalpur
Subarnapur Sundargarh""".split()
DISTRICT_HOSTS = {
    "Angul": "anugola", "Balasore": "baleshwar", "Bargarh": "baragada", "Cuttack": "kataka",
    "Deogarh": "debagada", "Kendrapara": "kendrapada", "Nayagarh": "nayagada", "Sundargarh": "sundaragada",
}
SOURCES = {
    PORTAL: "https://tendersodisha.gov.in/",
    **{name: f"https://{DISTRICT_HOSTS.get(name, name.lower())}.odisha.gov.in/en/tenders-advertisements"
       for name in DISTRICTS},
    "DSDE": "https://dsde.odisha.gov.in/en/tenders",
    "DTET": "https://dtet.odisha.gov.in/en/tenders",
    NSDC: "https://www.nsdcindia.org/active-tender",
    "Government of Odisha": "https://odisha.gov.in/en/tenders",
    "SDTE": "https://sdte.odisha.gov.in/en/tenders",
}
SKILLS = re.compile(
    r"\b(skills?[- ]+(development|training|enhancement|upgradation|education|building|programme)"
    r"|(?:up|re)?skilling|(?:up|re)[- ]skill(?:ing)?|vocational|apprenticeships?"
    r"|training (providers?|partners?|agenc(?:y|ies)|institutes?)|industrial training"
    r"|employability|livelihood training|capacity building|DDU[- ]?GKY|PM[- ]?SETU"
    r"|NSQF|training and placement|skill[- ]based training|OSDA|DSDE|Dakshyata Vikas|SANKALP)\b", re.I)
PMKVY = re.compile(
    r"\b(?:PM[ ._-]*K[ ._-]*V[ ._-]*Y|Pradhan\s*Mantri\s+Kaushal\s+Vikas\s+Yoj(?:a)?na)(?![a-z])", re.I)
EXCLUDED = re.compile(r"\bworld[ -]*skill[ -]*cent(?:er|re)\b|worldskillcenter\.org|\bWSC/", re.I)
ODISHA_SCOPE = re.compile(
    r"\b(?:Odisha|Orissa|Bhubaneswar|pan[- ]India|all[- ]India|nationwide|across India|all states|"
    + "|".join(DISTRICTS + list(DISTRICT_HOSTS.values())) + r")\b", re.I)
NON_BID = re.compile(r"^(?:pre[- ]?bid meeting|cancellation|results? of|award of|list of shortlisted)", re.I)


def download(url):
    return subprocess.check_output([
        "curl", "--fail", "--silent", "--show-error", "--max-time", "35",
        "--max-filesize", "16000000", "--retry", "2", "--proto", "=https", url
    ], timeout=120)


def fetch(url):
    if url == SOURCES[PORTAL]:
        # Only the public latest notices are visible without a CAPTCHA.
        with sync_playwright() as browser_api:
            browser = browser_api.chromium.launch(channel="chrome")
            page = browser.new_page()
            page.goto(url, wait_until="domcontentloaded", timeout=60000)
            page.locator("table").filter(has_text="Tender Title").first.wait_for()
            page.locator("table tbody tr td:nth-child(4)").first.wait_for()
            return page.content()
    return download(url).decode("utf-8")


def clean(element):
    return " ".join(element.get_text(" ", strip=True).split()) if element else ""


def date(value, fmt="%d-%m-%Y"):
    return datetime.strptime(value.strip(), fmt).date().isoformat()


def documents(row, base):
    links = []
    for anchor in row.select("a[href]"):
        url = urljoin(base, anchor["href"].strip())
        parts = urlsplit(url)
        if parts.scheme == "https" and (parts.hostname in {"odisha.gov.in", "www.nsdcindia.org", "api1.nsdcindia.org"}
                                        or (parts.hostname or "").endswith(".odisha.gov.in")):
            links.append(quote(url, safe=":/%?=&()+,.-_"))
    return list(dict.fromkeys(links))


def parse(page, source):
    if source in DISTRICTS:
        table = page.select_one("table:has(th.views-field-field-d-office-name)")
        if not table:
            raise ValueError("Missing district tender table")
        if table.select_one("td.views-empty"):
            return
        rows = table.select("tbody tr")
        for row in rows:
            cells = [clean(cell) for cell in row.select("td")]
            yield row, cells[1] or cells[2], cells[2], "", date(cells[4][:10]), date(cells[5][:10])
    else:
        directorate = source in ("DSDE", "DTET")
        rows = [row for row in page.select("tr") if row.find("td")]
        for row in rows:
            cells = [clean(cell) for cell in row.select("td")]
            if directorate:
                yield row, cells[1], cells[2], "", "", date(cells[4])
            else:
                yield row, cells[1], "", cells[4], date(cells[2][:10]), date(cells[3][:10])
    if not rows and not re.search("content not available|no tenders? (available|found)", clean(page), re.I):
        raise ValueError("Unrecognised listing format")



def cutoff(text):
    match = re.search(r"(\d{1,2}:\d{2})\s*([AP])\.?M", text, re.I)
    if match:
        return datetime.strptime("".join(match.groups()) + "M", "%I:%M%p").strftime("%H:%M")
    return ""


def details(text, end):
    def field(pattern):
        match = re.search(pattern, text, re.I)
        return match[1] if match else ""

    stamp = datetime.fromisoformat(end).strftime("%d-%m-%Y").replace("-", "[-./]")
    deadline = field(r"last date.{0,45}?submission of (?:bids?|proposals?) " + stamp + r" ((?:at |by )?\d{1,2}:\d{2} [ap]m)")
    issued = field(r"RFP NO:.{1,60}DATE: (\d{2}/\d{2}/\d{4})")
    return {
        "time": cutoff(deadline),
        "reference": field(r"(?:RFP|EOI|Tender) No\.?\s*:\s*([\w/-]+)"),
        "start": date(issued, "%d/%m/%Y") if issued else "",
        "contact": field(r"([\w.+-]+@[\w.-]+\.(?:in|org))\b"),
        "mode": field(r"Mode of Submission:? (Online \(e-tender\)|Speed Post / Registered Post/ Courier)"),
        "fee": field(r"Processing Fee (?:\(Non-refundable\) )?(?:INR|Rs\.?) ([\d,]+)"),
        "emd": field(r"Earnest Money Deposit \(EMD\).{0,80}?(?:INR|Rs\.?) ([\d,]+)"),
    }


@lru_cache(maxsize=100)
def pdf_details(link, end):
    parts = urlsplit(link)
    if parts.netloc not in {urlsplit(base).netloc for base in [*SOURCES.values(), NSDC_API]} or not parts.path.lower().endswith(".pdf"):
        return {}
    try:
        data = download(link)
        # Transcribed from pages 1–2 of the scanned EOI. Only valid for this exact document.
        if sha256(data).hexdigest() == "2cb16a81f88aa8dc40470602687190cef765dd11edf63855e7451326e412a0d9":
            return dict(reference="DSDE/EOI/11/2026-27", start="2026-12-14",
                        mode="Speed Post or courier", contact="rfp@dsde.odisha.gov.in")
        # Scanned Kendujhar corrigendum dated 16 December. Ignore if the closing date changes.
        if end == "2027-01-01" and sha256(data).hexdigest() == "ba8dbd1a678bbe8d49126d61699ca55f668eac986517adc19ea8b11033a7b991":
            return dict(reference="RFP 1187", time="17:00")
        reader = PdfReader(BytesIO(data))
        text = " ".join(" ".join(page.extract_text() for page in reader.pages[:8]).split())
        return details(text, end)
    except Exception as error:
        # A damaged or scanned attachment must not hide the listing.
        print(f"::warning::Could not extract PDF details ({type(error).__name__})")
        return {}


def listing_text(item):
    return " ".join(item.get(key, "") for key in ("title", "description", "reference", "office"))


def eligible(item):
    text = listing_text(item)
    if NON_BID.search(item["title"]) or EXCLUDED.search(text + " " + " ".join(item.get("documents", []))):
        return False
    return bool(PMKVY.search(text) or SKILLS.search(text))


def nsdc_notices(today, load, enrich):
    items = []
    for index in range(100):
        page = json.loads(load(f"{NSDC_API}?page={index}"))
        pager = page["pager"]
        if int(pager["current_page"]) != index:
            raise ValueError("Unexpected NSDC page")
        for row in page["rows"]:
            # Historical records can lack dates. Never infer an open deadline.
            end = row["field_bid_submission_date"]
            if not end or date(end, "%Y-%m-%d") < today:
                continue
            start = row["field_bid_start_date"]
            item = dict(title=unescape(row["title"]), reference=unescape(row["field_tender_no"]),
                        office=unescape(row["field_tenders_department"]), description="",
                        start=date(start, "%Y-%m-%d") if start else "", end=end, documents=[])
            text = listing_text(item)
            if not PMKVY.search(text) or not ODISHA_SCOPE.search(text) or not eligible(item):
                continue
            url = row["field_tender_document"]
            if url and urlsplit(url).netloc in ("api1.nsdcindia.org", "www.nsdcindia.org") and urlsplit(url).scheme == "https":
                item["documents"] = [url]
                item = {**enrich(url, end), **item}
            items.append(item)
        if index + 1 >= int(pager["total_pages"]):
            return items
    raise ValueError("Unexpected NSDC pagination")


def latest_notices(page, today):
    tables = page.select("table")
    header = next(i for i, table in enumerate(tables) if "Tender Title" in clean(table) and "Closing Date" in clean(table))
    rows = tables[header + 1].select("tbody tr")
    if not rows:
        raise ValueError("Empty latest tenders list")
    items = []
    for row in rows:
        title, ref, closing, opening = [clean(cell) for cell in row.select("th, td")]
        deadline = datetime.strptime(closing, "%d-%b-%Y %I:%M %p")
        end = deadline.date().isoformat()
        if end >= today and eligible(dict(title=title, reference=ref)):
            items.append(dict(title=title, reference=ref, start="", end=end, time=deadline.strftime("%H:%M"),
                              description=f"Bid opening {opening} IST", documents=[]))
    return items


def collect(source, today, load=fetch, enrich=pdf_details):
    if source == NSDC:
        return nsdc_notices(today, load, enrich)
    base = SOURCES[source]
    items = []
    for index in range(100):
        page = BeautifulSoup(load(base + (f"?page={index}" if index else "")), "html.parser")
        if source == PORTAL:
            return latest_notices(page, today)
        for row, title, description, ref, start, end in parse(page, source):
            if not title:
                raise ValueError("Missing title")
            links = documents(row, base)
            office = clean(row.select("td")[3]) if source in DISTRICTS else ""
            if end < today or not eligible(dict(title=title, description=description, reference=ref,
                                                office=office, documents=links)):
                continue
            info = enrich(links[-1], end) if links and (len(links) == 1 or "corrigendum" in links[-1].lower()) else {}
            if source in DISTRICTS:
                info = {**info, "office": office}
            if source in ("Government of Odisha", "SDTE"):
                info = {**info, "time": cutoff(clean(row.select("td")[3])) or info.get("time", "")}
            items.append({**info, "title": title, "description": description if description != title else "",
                          "reference": ref or info.get("reference", ""), "start": start or info.get("start", ""), "end": end,
                          "documents": links})
        area = page
        if source in DISTRICTS:
            # The unrelated advertisements table has its own pager.
            table = page.select_one("table:has(th.views-field-field-d-office-name)")
            area = table.find_parent(class_=re.compile("^js-view-dom-id-")) or page
        if not area.select_one('.pager__item--next a, a[rel="next"]'):
            return items
    raise ValueError("Unexpected pagination")


def refresh(previous, now, load=fetch):
    today = now.date().isoformat()

    def check(name):
        url = SOURCES[name]
        old = previous.get(name, {})
        retained = [item for item in old.get("items", []) if item["end"] >= today and eligible(item)]
        try:
            items = collect(name, today, load)
            if name == PORTAL:
                # The front page rotates. Keep previously observed bids through their cutoff.
                seen = {(item["reference"], item["title"]) for item in items}
                items.extend(item for item in retained if (item["reference"], item["title"]) not in seen)
            for item in items:
                if PMKVY.search(listing_text(item)):
                    item["scheme"] = "PMKVY"
            return dict(url=url, checked=now.isoformat(), failed=False, items=items)
        except (KeyError, TypeError, ValueError, StopIteration, BrowserError, IndexError, subprocess.SubprocessError, OSError) as error:
            print(f"::warning::{name} refresh failed ({type(error).__name__})")
            return dict(url=url, checked=old.get("checked"), failed=True, items=retained)
    with ThreadPoolExecutor(max_workers=4) as workers:
        return dict(zip(SOURCES, workers.map(check, SOURCES)))


if __name__ == "__main__":
    result = refresh(json.loads(FEED.read_text()) if FEED.exists() else {}, datetime.now(IST))
    if all(source["failed"] for source in result.values()):
        raise SystemExit("All tender sources failed")
    temporary = FEED.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    temporary.replace(FEED)
