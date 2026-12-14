# Going live

Wappify runs as two apps and one Postgres database. The backend must run all the time, because it works through a queue. The dashboard can run anywhere Next.js does.

These steps use Render for the backend, Vercel for the dashboard and Supabase for the database.

## 1. Accounts

| Service | Used for | Needed |
|---|---|---|
| Postgres (Supabase or any other) | Everything, including the message queue and photos | Yes |
| Twilio | WhatsApp. See [WhatsApp setup](docs/twilio-whatsapp-setup.md) | Yes |
| OpenRouter | The assistant. See the limits below | Yes |
| Clerk | Signing in. Use a production instance, not a development one | Yes |
| Razorpay | Charging stores for their plan by card. Without it, they pay by UPI | No |

Redis is no longer used. You can shut it down.

**OpenRouter's free models** are the default, and have limits worth knowing before real customers arrive:

- The whole platform shares one daily allowance, currently 50 requests, or 1,000 once the account has bought $10 of credits. One customer message usually takes two or three requests. When the allowance runs out, the assistant hands chats to a person until the next day.
- Free models may keep and train on what they're sent, which includes customers' messages. If your OpenRouter privacy settings don't allow that, free models may refuse to answer.

To avoid both, add credits and set `OPENROUTER_MODELS` to a paid model that supports tools.

## 2. Secrets you create

Make each of these with `openssl rand -hex 32`, and use the same value in both apps:

- `BACKEND_INTERNAL_API_TOKEN` lets the dashboard talk to the backend.
- `CREDENTIALS_ENCRYPTION_KEY` encrypts stores' Razorpay secrets. **Keep a copy somewhere safe.** If it's lost or changed, every store has to enter its Razorpay keys again. If you already had one set, keep using it.

## 3. Database

A new, empty database needs nothing from you: the backend creates the tables when it deploys.

### Upgrading an existing database

Earlier versions never recorded how the tables were first made, so that has to be noted once. Take a backup first, then run this with `DATABASE_URL` and `DIRECT_URL` set (or filled in `wappify-backend/.env`):

```bash
npm run db:baseline
npm run db:deploy
```

`db:baseline` only writes a note in the migrations table. `db:deploy` then adds the new tables and columns and fills them in from your existing chats and orders. Do this in a quiet hour, and deploy both apps straight after: the old version doesn't know the new tables.

## 4. Backend on Render

Create a Blueprint from this repository; `render.yaml` has the commands. With Supabase, copy both addresses from its **Connect** button: **Transaction pooler** for `DATABASE_URL`, with `?pgbouncer=true` on the end, and **Session pooler** for `DIRECT_URL`. Supabase's "Direct connection" needs IPv6 on its free plan, so it can fail on hosts that only have IPv4. Fill in the variables it asks for, which [`.env.example`](wappify-backend/.env.example) explains. The backend won't start if one it needs is missing, and the log says which.

Check it before sending it any traffic:

```bash
curl https://<backend-domain>/health/ready
# {"status":"ready"}
```

`/health` should report `"whatsapp":"twilio"`.

## 5. Dashboard on Vercel

Import the repository and set **Root Directory** to `wappify-dashboard`. Leave **Include files outside the root directory** on, because the dashboard uses `packages/`. Add the variables from [`.env.example`](wappify-dashboard/.env.example).

`NEXT_PUBLIC_APP_URL` is read while building. If your domain changes, redeploy.

## 6. Make yourself the platform admin

Sign up on your own dashboard, then run this once on the database:

```sql
UPDATE "User" SET "role" = 'ADMIN' WHERE "email" = 'you@example.com';
```

Open `/admin`, and set the UPI ID that stores pay their plan to. Payments wait there until you find each one in your bank statement and approve it.

## 7. Razorpay

**Each store** connects its own account in Settings → Payments. The page shows the store's own webhook address, which looks like `https://<backend-domain>/api/webhooks/razorpay/<store-id>`, and the events to tick: `payment_link.paid`, `payment_link.cancelled` and `payment_link.expired`. Without a webhook secret, payments don't confirm themselves.

> Stores that relied on the old shared address, `/api/webhooks/razorpay`, keep working while `RAZORPAY_WEBHOOK_SECRET` is set on the backend. Ask them to move to their own address, then remove it.

**To charge stores by card**, create two monthly plans in your own Razorpay account and set `RAZORPAY_PLATFORM_KEY_ID`, `RAZORPAY_PLATFORM_KEY_SECRET`, `RAZORPAY_PLAN_STARTER` and `RAZORPAY_PLAN_PRO` on the dashboard. Then add a webhook to `https://<dashboard-domain>/api/webhooks/razorpay-billing` with all the `subscription.*` events, and put its secret in `RAZORPAY_BILLING_WEBHOOK_SECRET`.

## 8. Before you invite anyone

Do one real order from start to finish with a real phone:

1. Open a store's WhatsApp link, ask for something and buy it.
2. Pay by UPI, send the UTR, and confirm it under Orders.
3. Do it again with Razorpay in live mode, for a small amount.
4. Ask for a person, and check the alert arrives on the owner's phone.
5. Reply STOP, then send a campaign and check that number was left out.

## Keeping it healthy

- Watch `/health/ready` with an uptime monitor.
- Turn on database backups, and try restoring one.
- A message that fails five times gets the status `FAILED` in `WebhookEvent`. Alert on those: each one is a customer who wasn't answered.

  ```sql
  SELECT "id", "attempts", "updatedAt" FROM "WebhookEvent" WHERE "status" = 'FAILED' ORDER BY "updatedAt" DESC;
  ```

- Photos are kept in the database. That's fine for thousands of products; move them to file storage if the `Image` table starts to dominate your backups.
- You can run more than one backend. They share the queue safely, and each customer's messages stay in order. The campaign speed limit is per backend, so lower `CAMPAIGN_MESSAGES_PER_SECOND` to match.
