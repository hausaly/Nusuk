import { CONTACTS, UMRAH_PACKAGES, RAMADAN_PACKAGES, TEXT } from './config.js';

const waLink = (num, msg) => `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

const mainMenu = () => ({
  type: 'list',
  body: { text: TEXT.welcome },
  action: {
    button: 'Choose option',
    sections: [{
      title: 'Options',
      rows: [
        { id: 'menu_umrah', title: 'Book Umrah Package' },
        // WhatsApp row titles are limited to 24 characters, so the full name goes in the description
        { id: 'menu_ramadan', title: 'Umrah Ramadan Package', description: 'Book Umrah Ramadan Package' },
        { id: 'menu_hajj', title: 'Book Hajj Package' },
        { id: 'menu_special', title: 'Special Requests' },
        { id: 'menu_complain', title: 'Customer Complain' },
        { id: 'menu_support', title: 'Customer Support' },
        { id: 'menu_chairman', title: 'Speak with Chairman' },
      ],
    }],
  },
});

const packageList = (packages, body) => ({
  type: 'list',
  body: { text: body },
  action: {
    button: 'Select package',
    sections: [{
      title: 'Packages',
      rows: packages.map((p) => ({ id: p.id, title: cut(p.title, 24), description: cut(`${p.departure} - ${p.arrival}`, 72) })),
    }],
  },
});

const ctaButton = (body, label, url) => ({
  type: 'cta_url',
  body: { text: body },
  action: { name: 'cta_url', parameters: { display_text: cut(label, 20), url } },
});

// One reply button: tapping it sends the button id back to the bot (the booking stays on this number)
const replyButton = (body, label, id) => ({
  type: 'button',
  body: { text: body },
  action: { buttons: [{ type: 'reply', reply: { id, title: cut(label, 20) } }] },
});

function packageDetails(p) {
  const tiers = Object.entries(p.prices).map(([t, v]) => `▪️ *${t}:* ${v}`).join('\n');
  return (
    `*${p.title}*\n\n` +
    `🛫 *Departure:* ${p.departure}\n` +
    `🛬 *Return:* ${p.arrival}\n\n` +
    `*Package Category:*\n\n` +
    `✈️ ${p.airports.join(', ')}\n` +
    tiers
  );
}

/**
 * Pure function: (incoming message) -> { replies: [interactive|text], handover?: boolean }
 * handover = the bot goes quiet for this client so the team can reply from the phone.
 */
export function handle(msg) {
  const id = msg.id || '';
  const all = [...UMRAH_PACKAGES, ...RAMADAN_PACKAGES];

  if (id === 'menu_umrah') return { replies: [packageList(UMRAH_PACKAGES, TEXT.pickUmrah)] };
  if (id === 'menu_ramadan') return { replies: [packageList(RAMADAN_PACKAGES, TEXT.pickRamadan)] };

  // Hajj deposit is handled on the bot number by the team: show the message, then pause the bot.
  if (id === 'menu_hajj') return { replies: [TEXT.hajj], handover: true };

  const pkg = all.find((p) => p.id === id);
  if (pkg) return { replies: [replyButton(packageDetails(pkg), 'BOOK NOW!', `book_${pkg.id}`)] };

  // BOOK NOW! pressed: the team completes the booking on this number, so confirm and pause the bot
  const booked = all.find((p) => id === `book_${p.id}`);
  if (booked) return { replies: [TEXT.booked(booked.title)], handover: true };

  if (id === 'menu_complain') {
    return { replies: [ctaButton(TEXT.complain, 'Send Complaint', waLink(CONTACTS.complaints, 'Hello, I have a complaint.'))] };
  }
  if (id === 'menu_support') {
    return { replies: [ctaButton(TEXT.support, 'Chat with Support', waLink(CONTACTS.support, 'Hello, I need customer support.'))] };
  }

  // Chairman answers from the bot's own number: confirm, then pause the bot for this client.
  if (id === 'menu_chairman' || id === 'menu_special') {
    return { replies: [id === 'menu_chairman' ? TEXT.chairman : TEXT.special], handover: true };
  }

  // Any other text (hi, hello, menu, ...) shows the main menu
  return { replies: [mainMenu()] };
}
