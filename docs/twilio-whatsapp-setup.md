# WhatsApp setup

All stores share one WhatsApp number, run through Twilio. Each store has its own link, which opens a chat with `STORE-<code>` already typed. That first message tells Wappify which store the customer wants, and it's remembered from then on.

## Connect the number

1. In Twilio, set up a WhatsApp sender. While developing, the [WhatsApp sandbox](https://www.twilio.com/docs/whatsapp/sandbox) works too, though everyone who writes to it has to join it first.
2. In the sender's settings, set **When a message comes in** to `https://<backend-domain>/api/webhooks/whatsapp`, method **POST**.
3. On the backend, set:

   ```dotenv
   TWILIO_ACCOUNT_SID=AC...
   TWILIO_AUTH_TOKEN=...
   TWILIO_WHATSAPP_NUMBER=<digits only, with country code>
   TWILIO_WEBHOOK_URL=https://<backend-domain>/api/webhooks/whatsapp
   ```

   `TWILIO_WEBHOOK_URL` must match what you typed into Twilio character for character. Twilio signs each message using that address, and Wappify turns away anything whose signature doesn't match.
4. On the dashboard, set `PLATFORM_WHATSAPP_NUMBER` to the same number. Store links and QR codes are built from it.

Delivery updates need no setup. Wappify asks Twilio to send them to the same address with `/status` on the end.

To test from your own computer, expose port 8080 with an HTTPS tunnel and use the tunnel's address in both places.

## The 24-hour rule

WhatsApp only lets a business write freely for 24 hours after the customer's last message. After that, it has to be a template Meta has approved. Twilio reports a refused message as [error 63016](https://www.twilio.com/docs/api/errors/63016). Wappify follows the rule for you:

| What | Within 24 hours | After 24 hours |
|---|---|---|
| Replies from the inbox | Sent | Not sent, and the inbox explains why |
| Campaigns | Sent | Sent if the campaign has a template, otherwise skipped and reported |
| Alerts to the store's owner | Sent | Sent if `TWILIO_ALERT_TEMPLATE_SID` is set |

## Templates

Create them in Twilio's Content Template Builder and submit them for WhatsApp approval. Copy the ID that starts with `HX`.

**For campaigns**, stores paste the ID into the campaign. Wappify fills in two blanks: `{{1}}` is the customer's first name and `{{2}}` is the store's name.

**For alerts**, set `TWILIO_ALERT_TEMPLATE_SID` on the backend. It fills in three: `{{1}}` is the customer, `{{2}}` is what happened and `{{3}}` is a link to the chat. For example:

```text
{{1}} needs you.
{{2}}

Open the chat: {{3}}
```

## If something doesn't work

| You see | Likely cause |
|---|---|
| `Rejected a WhatsApp webhook with an invalid signature` in the log | `TWILIO_WEBHOOK_URL` differs from the address in Twilio, or the auth token is wrong |
| A customer is told to open the shop's link | They wrote to the number directly, so nothing says which store they want |
| Messages marked as failed in the inbox | The reason, or Twilio's error number, is under the message |
