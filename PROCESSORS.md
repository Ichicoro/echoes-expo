# Record of Processing Activities — Echoes

Internal document. Not published, not linked from the app. Kept to answer GDPR
Art. 30 questions from a supervisory authority, a user, or an app store reviewer
without having to reconstruct any of it from memory.

**Controller:** Zelda, Italy — echoes@zelda.sh
**Last reviewed:** August 9, 2026

## Processors

| Processor | What they process | Purpose | Location | Transfer mechanism | DPA |
|---|---|---|---|---|---|
| **Resend** (Resend, Inc.) | Recipient email address, account display name, email body | Delivery of email verification and password reset messages | USA | EU/UK/Swiss SCCs, auto-incorporated | [resend.com/legal/dpa](https://resend.com/legal/dpa) — binding on ToS acceptance, no signature required |
| **Sentry** (Functional Software, Inc.) | Stack traces, app/OS version, device type. `send_default_pii=False` on the backend | Crash and error monitoring, app and backend | USA (verify your org's data region) | SCCs per Sentry DPA | [sentry.io/legal/dpa](https://sentry.io/legal/dpa/) |
| **Expo** (650 Industries, Inc.) | Device push token, notification payload (board name, expense description) | Relaying push notifications to APNs/FCM | USA | SCCs per Expo DPA | [expo.dev/terms](https://expo.dev/terms) |
| **Apple / Google** | Device push token, notification payload | Final delivery of push notifications to the device | USA / global | SCCs | Platform agreements |
| **_Hosting provider_** | Everything: Postgres database, uploaded profile pictures | Running the backend and storing all application data | **FILL IN** | **FILL IN** | **FILL IN** |

The hosting row is the one gap. The app is a self-managed Docker stack
([compose.yml](../habits-backend/compose.yml): Postgres 17 + gunicorn), so
whoever provides the machine holds every category of personal data Echoes
collects — this is the most significant processor on the list and the only one
without a documented agreement. If it's a provider like Hetzner or Scaleway,
their DPA is usually a checkbox in the account settings. If the box is in the
EU, there's no transfer mechanism needed, which is worth writing down.

## Processing activities

| Activity | Data categories | Legal basis | Retention |
|---|---|---|---|
| Account creation and authentication | Username, email, hashed password, optional name and profile picture | Contractual necessity, Art. 6(1)(b) | Life of the account; deleted immediately on account deletion |
| Email verification | Email address, verification token | Contractual necessity | Token expires after 24h; cascade-deleted with the account |
| Password reset | Email address, reset token | Contractual necessity | Token expires after 1h, single-use; cascade-deleted with the account |
| Habit and board tracking | Habit names, descriptions, completion history, board membership, invite codes | Contractual necessity | Life of the account; board contributions persist as shared history |
| Shared expense tracking | Amounts, descriptions, dates, categories, splits, payer, creator | Contractual necessity | Life of the account; board contributions persist as shared history |
| Crash and error monitoring | Stack traces, app/OS version, device type | Legitimate interest, Art. 6(1)(f) | 90 days (Sentry retention setting) |
| Push notifications | Device push token | Legitimate interest | Until notifications disabled or account deleted |
| Rate limiting and abuse prevention | IP address, request counts against login, registration, join, resend-verification endpoints | Legitimate interest | Throttle window only, in-memory |

## Data subject rights

Access, rectification, erasure, and objection are mostly self-service in the
app: profile editing, notification toggles, leave board, delete account.
Anything else — export, restriction, an objection to legitimate-interest
processing — arrives at echoes@zelda.sh and is handled manually. One-month
response deadline under Art. 12(3).

Erasure has a documented limit, stated in the privacy policy: contributions to
shared boards (habit entries, expenses) remain visible to other board members
after account deletion, as they're other people's records too.

## Recurring obligations

- **Resend sub-processor notices.** 14 days' written notice before Resend adds a
  sub-processor, and silence past 14 days counts as acceptance. Those notices
  need to reach an address that gets read.
- **Annual review of this document**, or sooner when a new processor is added or
  a new data category is collected.
- **Breach notification**: 72 hours to the Garante (Italy's DPA) if a breach is
  likely to risk users' rights, per Art. 33.

## Notes

Resend's own sub-processor list ([resend.com/legal/subprocessors](https://resend.com/legal/subprocessors))
includes Anthropic and RunPod for AI features, alongside the expected AWS,
Cloudflare, and Vercel. Everything Echoes sends them is a verification or reset
email containing a username and an address, so the exposure is small — but it's
on the record, and it's the kind of thing a careful user might ask about.

The `is_email_verified` property in
[habits/models.py](../habits-backend/habits/models.py) returns `True` for every
user when `RESEND_API_KEY` is unset. The privacy policy describes email
verification as something that happens; that description only holds in a
deployment where the key is actually configured.
