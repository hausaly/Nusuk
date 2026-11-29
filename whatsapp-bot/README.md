# Raudah Travels & Tours WhatsApp Bot

Zero dependencies, Node 20+. Business content (packages, prices, phone numbers) is in `config.js`.

## Setup (all free)
1. **Meta app**: developers.facebook.com -> Create App -> Business -> add *WhatsApp*. Create/verify a Meta Business account.
2. **Number**: use the free test number first; then add your real line via the WhatsApp Business *app* coexistence flow (scan the QR from the Business app: it keeps working on the phone; Meta's first 1,000 service conversations per month are free).
3. **Token**: Business Settings -> System Users -> create one, generate a permanent token with `whatsapp_business_messaging` + `whatsapp_business_management`.
4. **Deploy free**: push this folder to GitHub, then create a free Web Service on Render (build: none, start: `npm start`, root dir: `whatsapp-bot`). Add env vars from `.env.example`. (Render free sleeps when idle; ping `/health` every 10 min with UptimeRobot to keep it awake.)
5. **Webhook**: Meta app -> WhatsApp -> Configuration -> Callback URL `https://YOUR-APP.onrender.com/webhook`, Verify token = your `VERIFY_TOKEN`; subscribe to the `messages` field.
6. **Chairman**: the bot line is the Chairman's own number (Business app coexistence). When a client picks Chairman/Special Requests the bot confirms, then stays silent for that client for 12h (or until they type *menu*); the Chairman replies in the app.
7. **Support alerts** go to the support agent's number, delivered only if that agent messaged the bot in the last 24h (WhatsApp rule); use an approved template for guaranteed delivery.

Test: `npm test`.
