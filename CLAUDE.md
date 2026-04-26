# Meta Dashboard — Project Context

## What this project is
A personal social media analytics dashboard focused on Meta platforms (Instagram, Facebook).
Built as a web app that opens in the browser.

## Owner
Non-developer user. Explain things in plain English. Avoid jargon.

## Tech Stack
- React + Vite (already set up)
- Recharts (for charts)
- Plain CSS (no Tailwind for now, keep it simple)

## Ad Accounts (Paid Ads)
- **Marble - Family**: act_623619515036088 (USD)
- **Marble - Immigration**: act_420091307501538 (USD)
- Token stored in `.env` as VITE_META_TOKEN — expires ~1hr from Graph API Explorer
- To renew token: developers.facebook.com/tools/explorer → generate → paste into .env

## Phases
- **Phase 1:** ✅ Dashboard UI built
- **Phase 2:** ✅ Connected to real Meta Marketing API (paid ads - Family + Immigration)
- **Phase 3:** Add organic Instagram data (followers, post engagement)
- **Phase 4:** Connect to Tableau / Snowflake for business results

## Key Metrics (Paid Ads)
- Spend, Purchases, Leads, Impressions (combined + per account)
- Daily spend chart (Family vs Immigration)
- Account comparison chart
- Top campaigns per account (spend, CTR, CPC, purchases, leads)

## Platforms
- Meta Ads (Family + Immigration accounts) — live
- Instagram organic — future
- Tableau / Snowflake — future

## Project Location
/Users/talmakai/meta-dashboard

## How to run locally
```
npm run dev
```
Then open http://localhost:5173 in the browser.
