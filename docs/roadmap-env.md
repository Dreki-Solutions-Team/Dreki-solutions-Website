# Roadmap quiz: environment and setup

The 90-day ad roadmap quiz lives at `/roadmap` (landing) and `/roadmap/start` (quiz). A submission creates a ClickUp task, Claude Sonnet drafts the roadmap into a task comment, Brett edits it and moves the task to **Approved**, and the site emails it from Gmail. Nothing is emailed without that approval.

All values below are server-only and go in Vercel (Project > Settings > Environment Variables, Production). Never commit them. A missing value fails closed: the quiz returns "delivery unavailable" and the logs name the variable.

## Variables to add

| Variable | Required | Where to get it |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Yes | Claude Console, API keys. Use a key in an organization on Anthropic's commercial terms (the Privacy Policy says so). |
| `ROADMAP_CLICKUP_TOKEN` | Yes | ClickUp > avatar > Settings > Apps > API Token (`pk_...`). The same value as `VOICE_CLICKUP_TOKEN` works. |
| `ROADMAP_CLICKUP_LIST_ID` | Yes | The Roadmap Requests list id (digits only). See the PR description for the id. |
| `ROADMAP_CLICKUP_WEBHOOK_SECRET` | Yes, for sending | Printed once by `scripts/setup-roadmap-clickup.ts webhook` after deploy. |
| `ROADMAP_GMAIL_CREDENTIALS` | Yes | JSON with `client_id`, `client_secret`, `refresh_token`, `scope`, `sender`. See "Gmail" below. |
| `ROADMAP_FROM_EMAIL` | Yes | `brett@dreki-solutions.ai`. Must equal `sender` in the credentials JSON. |
| `ROADMAP_ALERT_EMAIL` | Yes | Where errors and 12-hour review reminders go, for example `brett@dreki-solutions.ai`. |
| `ROADMAP_POSTAL_ADDRESS` | Yes, before the first send | Your PO box or business mailing address. Use `\n` for line breaks. Maker emails refuse to send without it (CAN-SPAM). |
| `ROADMAP_SIGNING_SECRET` | Yes | Any random string of 32+ characters. Signs unsubscribe links. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |

### Turnstile (not set in Vercel as of 2026-12-09, so add these too)

The quiz and the server check share these with the site's other forms. With any of them missing, every quiz submission fails closed with "delivery unavailable".

| Variable | Where to get it |
| --- | --- |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare dashboard > Turnstile > Add widget. Hostnames `dreki-solutions.ai` and `www.dreki-solutions.ai`, mode Managed. Copy the site key. It is read at build time, so redeploy after adding it. |
| `TURNSTILE_SECRET_KEY` | The secret key from the same Turnstile widget. |
| `TURNSTILE_EXPECTED_HOSTNAME` | `www.dreki-solutions.ai` (the host the quiz page is served from). |
| `TURNSTILE_EXPECTED_ACTION` | `lead_form` |

Already set and reused: `CRON_SECRET` (Production).

## Gmail

The site sends with the Gmail API (`users/me/messages/send`) using a stored OAuth refresh token. The token is exchanged at `oauth2.googleapis.com/token` on each send. The credential must have exactly the `https://www.googleapis.com/auth/gmail.send` scope.

**Option A (recommended, no new consent):** copy the existing `VOICE_GMAIL_CREDENTIALS` JSON into `ROADMAP_GMAIL_CREDENTIALS` and change only `"sender"` to `"brett@dreki-solutions.ai"`. This works if both are true:

1. The voice refresh token belongs to the Gmail account that receives your aliases (`dreki.solutions@gmail.com`).
2. `brett@dreki-solutions.ai` is a verified address in that account under Gmail > Settings > See all settings > Accounts and Import > **Send mail as**. If it is not there, Gmail replaces the From address with the account's main address. Add it there first.

**Option B (new credential):** in Google Cloud Console, enable the Gmail API, configure the OAuth consent screen (External) with only the `gmail.send` scope, create an OAuth client, then authorize as `dreki.solutions@gmail.com` and copy the refresh token into the JSON above.

Important: if the consent screen's publishing status is **Testing**, Google issues refresh tokens that expire in **7 days** (checked 2026-12-09 against developers.google.com/identity/protocols/oauth2). Set the app to **In production** before minting the token. Signing in to your own unverified app shows a warning screen you can click past.

## ClickUp

1. List: **Roadmap Requests** in Team Space > Food Maker Funnel. The PR description has its id.
2. Statuses, in this order: `New`, `Needs review`, `Approved`, `Sent`, plus `Unqualified` and `Error`. The code matches them case-insensitively. Check with:
   `node --env-file-if-exists=.env.local scripts/setup-roadmap-clickup.ts check`
3. Custom fields, created on the list 2026-12-09 (matched by name; a missing field is skipped and never blocks a submission): Product type, Revenue band, Ad budget band (dropdowns whose options match the quiz exactly), AOV (money), Margin % (number), Email, Website, First name, Business name, Submission ID, One Leak (text), Sent at (date). If you rename a quiz option in `lib/roadmap/questions.ts`, rename the matching dropdown option in ClickUp too, or that field stays blank.
4. After the site is deployed, create the webhook and paste its secret into Vercel:
   `node --env-file-if-exists=.env.local scripts/setup-roadmap-clickup.ts webhook`

## How the pipeline runs

- **Submit** (`POST /api/roadmap/submit`): validates, checks Turnstile, creates the task in `New` with every answer and the consent record in the description. Under $10K a month gets the `unqualified` tag and the newsletter call to action instead of pricing. If ClickUp is down, the full answers are emailed to `ROADMAP_ALERT_EMAIL`.
- **Draft**: runs right after the response (Next `after()`). Sonnet returns JSON; the code checks it, retries once on a bad response, writes the draft as a comment starting `ROADMAP DRAFT`, and moves the task to `Needs review`. Two failures move it to `Error` and email an alert.
- **Review**: edit the comment below `=== EMAIL STARTS BELOW THIS LINE ===`, including the `Subject:` line. What you leave there is what gets emailed. The unsubscribe link, postal address and disclaimer are added at send time.
- **Send**: moving the task to `Approved` fires the webhook. The site re-reads the task, sends one email from `ROADMAP_FROM_EMAIL`, comments the Gmail message id, tags `roadmap-sent`, and moves it to `Sent`. If Gmail did not confirm, the task goes to `Error` with the `roadmap-sending` tag kept so nothing resends by itself. Check the Sent folder, then remove the tag and re-approve to retry.
- **Cron** (`/api/roadmap/worker`, every 5 minutes): drafts tasks still in `New` after 6 minutes, sends approvals the webhook missed after 10 minutes, and emails one reminder for each task that has sat in `Needs review` for 12 hours (tag `review-reminded`).
- **Retry an Error**: fix the cause, then move the task to `New` (redraft) or `Approved` (send).
- **Unsubscribe**: the email link and the one-click header both tag the task `unsubscribed`. A reply saying "unsubscribe" needs the tag added by hand within 10 business days.
- **Marketing tips are opt-in.** On the last quiz screen only the first box (18 or older, makes marketing decisions) is required. The marketing-tips box is optional, and a maker who leaves it unchecked still gets their roadmap. Checking it adds the `tips-opt-in` tag; the consent record in the description shows either way. Send future marketing only to tasks tagged `tips-opt-in` and not tagged `unsubscribed`. The roadmap email itself still carries the unsubscribe link and postal address, because it ends with a call to book.

## Tuning

- The prompt is `lib/roadmap/prompt.ts`. The quiz wording is `lib/roadmap/questions.ts`.
- Ad Math and the One Leak are computed in code (`lib/roadmap/facts.ts`) so the arithmetic and leak order never drift. "Under $500" plans at $300 a month; change `BUDGET_PLANNING` to adjust.
- `node --env-file-if-exists=.env.local scripts/roadmap-samples.ts` runs the generator on 5 invented makers and writes `docs/roadmap-samples/`.
