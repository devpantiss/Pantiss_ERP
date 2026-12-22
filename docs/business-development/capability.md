# Business Development workspace

Capability: BD operators monitor funding opportunities, proposal readiness, partner relationships, follow-ups and annual targets across Pantiss thematic programs.

Design contract: quiet editorial workspace, existing Pantiss shell and semantic tokens; teal growth accents, compact readable tables, actionable deadlines. Primary action: create an opportunity. Targets: 1440x900 and 390x844. Local reference: existing Finance/M&E shell.

Implementation: typed opportunities, partners and activities; stage transitions from Identified through Qualified, Proposal, Negotiation to Won/Lost; local browser storage with visible failure feedback; no claimed remote synchronization. All metrics derive from opportunity records. Sample data explicitly labeled. CSV exports current filtered records. Details expose owner, next action, proposal checklist and activity history. Search and thematic filters share scope across views. Awarded records represent signed commitments, not cash receipts.

States: synchronous local initialization (no remote loading); empty search has reset; storage failures preserve current state and explain browser-only limitation; success confirmed inline; sample data marks partial organizational coverage; no new authorization boundary (demo workspace only).

Open production decisions: authenticated BD roles, backend integration, actual funder data, document storage, approval authority, fiscal target and FX policies. No real contracts, submissions or messages are sent.

Handoff: frontend implementation ready; production multi-user operations require backend and authorization contracts.

## Active tenders

The manager view at `/business-development/tenders` reads `public/odisha-tenders.json` separately from the sample pipeline. The scraper checks the public Latest Tenders table at https://tendersodisha.gov.in/ and the tender tables of all 30 district administrations. The state portal shows a rotating selection of ten notices. The full search requires a CAPTCHA. Matches previously seen on the homepage remain until their deadlines and may miss withdrawals or extensions. Supplementary sources include Government of Odisha, SDTE, DSDE, DTET and the NSDC tender feed. The PMKVY filter covers the abbreviation and the full scheme name across listings, including references and issuing offices. NSDC results require a PMKVY match and an explicit Odisha, district or nationwide location in the metadata. World Skill Center postings are excluded, including identified cross-posts. It does not search GeM or the full text of every attachment. For a single PDF or a final corrigendum, it attempts to extract details from the first eight pages. Check the official notice and amendments for definitive terms.

The GitHub Actions workflow schedules a refresh at 10:00 AM IST (04:30 UTC) on the default branch. It needs Actions enabled and permission to push the feed there. The hosting integration must rebuild the static site on those pushes. A failed source retains its previous unexpired records. A total failure stops publication. The UI warns after 36 hours without a successful refresh. Listings without an exact cutoff remain visible through the end of the closing day in India.

For local use, install Python 3.12, Google Chrome and curl. Run `python3 -m venv .venv` and `.venv/bin/python -m pip install -r scripts/requirements.txt`. The loopback Vite development server runs the scraper at 10 AM IST while running and on demand via Refresh. Concurrent requests share one scrape. The page checks for updates every minute. For a standalone refresh run `.venv/bin/python scripts/tenders.py`.

On Vercel, configure only the server-side `TENDER_ACTIONS_TOKEN` with Actions read and write access to this repository. Refresh is public and requires no password. It can only dispatch the tender workflow on main. The endpoint checks GitHub run history, joins active jobs and limits new manual requests to one every ten minutes. Scheduled runs are independent. The page waits for a newer published feed. A static-only server without the function cannot start jobs. Run parser tests with `python -m unittest discover -s tests -p 'test_tenders.py'` and UI data tests with `node --test tests/tenders.test.mjs` on Node 24.
