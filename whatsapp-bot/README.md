# Raudah Travels & Tours WhatsApp Bot

Zero dependencies, Node 20+. Business content (packages, prices, phone numbers) is in `config.js`.

## Setup (all free)
1. **Meta app**: developers.facebook.com -> Create App -> Business -> add *WhatsApp*. Create/verify a Meta Business account.
2. **Number**: use the free test number first; then add your real line (it must NOT be active in the normal WhatsApp app; Meta's first 1,000 service conversations per month are free).
3. **Token**: Business Settings -> System Users -> create one, generate a permanent token with `whatsapp_business_messaging` + `whatsapp_business_management`.
4. **Deploy free**: push this folder to GitHub, then create a free Web Service on Render (build: none, start: `npm start`, root dir: `whatsapp-bot`). Add env vars from `.env.example`. (Render free sleeps when idle; ping `/health` every 10 min with UptimeRobot to keep it awake.)
5. **Webhook**: Meta app -> WhatsApp -> Configuration -> Callback URL `https://YOUR-APP.onrender.com/webhook`, Verify token = your `VERIFY_TOKEN`; subscribe to the `messages` field.
6. **Chairman alerts**: the chairman must send any message to the bot number once every 24h for alerts to be delivered (WhatsApp rule). For guaranteed delivery, create an approved message template later.

Test: `npm test`.
