import { CONTACTS, TEXT } from './config.js';
import { getPackages } from './packages.js';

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
        { id: 'menu_ramadan', title: 'Umrah Ramadan Package' },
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
      rows: packages.map((p) => ({ id: p.id, title: cut(p.title, 24), description: cut(`${p.departure} - ${p.arrival}${p.airline ? ` | ${p.airline}` : ''}`, 72) })),
    }],
  },
});

const ctaButton = (body, label, url) => ({
  type: 'cta_url',
  body: { text: body },
  action: { name: 'cta_url', parameters: { display_text: cut(label, 20), url } },
});

function packageDetails(p) {
  const tiers = Object.entries(p.prices).map(([t, v]) => `▪️ *${t}:* ${v}`).join('\n');
  return (
    `*${p.title}*\n\n` +
    `🛫 *Departure:* ${p.departure}\n` +
    `🛬 *Return:* ${p.arrival}\n\n` +
    (p.airline ? `*Airline:* ${p.airline}\n\n` : '') +
    `*Package Category:*\n\n` +
    `✈️ ${p.airports.join(', ')}\n` +
    tiers
  );
}

/**
 * Pure function: (incoming message) -> { replies: [interactive|text] }
 * Every handover is a tap-to-chat button that opens a WhatsApp chat with a person (the bot number is API-only).
 */
export function handle(msg) {
  const id = msg.id || '';
  const { umrah, ramadan } = getPackages();
  const all = [...umrah, ...ramadan];
  const noneOpen = () => ctaButton('No packages are open in this category right now. Tap below to ask our Bookings team.', 'Chat with Bookings', waLink(CONTACTS.bookings, 'Hello, I would like to know about upcoming packages.'));

  if (id === 'menu_umrah') return { replies: [umrah.length ? packageList(umrah, TEXT.pickUmrah) : noneOpen()] };
  if (id === 'menu_ramadan') return { replies: [ramadan.length ? packageList(ramadan, TEXT.pickRamadan) : noneOpen()] };

  if (id === 'menu_hajj') {
    return { replies: [ctaButton(TEXT.hajj, 'Chat with Bookings', waLink(CONTACTS.bookings, 'Hello, I want to make a deposit for the 2028 Hajj package.'))] };
  }

  const pkg = all.find((p) => p.id === id);
  if (pkg) {
    return { replies: [ctaButton(packageDetails(pkg), 'BOOK NOW!', waLink(CONTACTS.bookings, `Hello, I want to book the ${pkg.title}.`))] };
  }

  if (id === 'menu_complain') {
    return { replies: [ctaButton(TEXT.complain, 'Send Complaint', waLink(CONTACTS.complaints, 'Hello, I have a complaint.'))] };
  }
  if (id === 'menu_support') {
    return { replies: [ctaButton(TEXT.support, 'Chat with Support', waLink(CONTACTS.support, 'Hello, I need customer support.'))] };
  }

  if (id === 'menu_chairman') {
    return { replies: [ctaButton(TEXT.chairman, 'Chat with Chairman', waLink(CONTACTS.chairman, 'Hello, I would like to speak with the Chairman.'))] };
  }
  if (id === 'menu_special') {
    return { replies: [ctaButton(TEXT.special, 'Send Request', waLink(CONTACTS.chairman, 'Hello, I have a special request.'))] };
  }

  // Any other text (hi, hello, menu, ...) shows the main menu
  return { replies: [mainMenu()] };
}
