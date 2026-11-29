import { CONTACTS, UMRAH_PACKAGES, HAJJ_PACKAGES, TEXT } from './config.js';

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
        { id: 'menu_hajj', title: 'Book Hajj Package' },
        { id: 'menu_special', title: 'Special Requests' },
        { id: 'menu_support', title: 'Complaints & Support' },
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

function packageDetails(p) {
  const prices = Object.entries(p.prices)
    .map(([airport, tiers]) => `✈️ *${airport}*\n` + Object.entries(tiers).map(([t, v]) => `   ${t}: ${v}`).join('\n'))
    .join('\n');
  return `*${p.title}*\n${p.airline ? p.airline + '\n' : ''}\n🛫 Departure: ${p.departure}\n🛬 Return: ${p.arrival}\n\n*Price per airport (package category)*\n${prices}`;
}

/**
 * Pure function: (incoming message) -> { replies: [interactive|text], alert?: string, handover?: boolean }
 * `msg` = { type: 'text'|'interactive', text?, id? }, `from` = client number, `name` = profile name
 */
export function handle(msg, { from, name }) {
  const id = msg.id || '';
  const all = [...UMRAH_PACKAGES, ...HAJJ_PACKAGES];

  if (id === 'menu_umrah') return { replies: [packageList(UMRAH_PACKAGES, TEXT.pickUmrah)] };

  if (id === 'menu_hajj') {
    if (!HAJJ_PACKAGES.length) {
      return { replies: [ctaButton(TEXT.hajjNone, 'Chat with Bookings', waLink(CONTACTS.bookings, 'Hello, I want to book a Hajj package.'))] };
    }
    return { replies: [packageList(HAJJ_PACKAGES, TEXT.pickHajj)] };
  }

  const pkg = all.find((p) => p.id === id);
  if (pkg) {
    return {
      replies: [ctaButton(packageDetails(pkg), 'BOOK NOW!', waLink(CONTACTS.bookings, `Hello, I want to book the ${pkg.title}.`))],
    };
  }

  // Chairman answers from the same number (WhatsApp Business app coexistence), so no link: just pause the bot.
  if (id === 'menu_chairman' || id === 'menu_special') {
    return { replies: [id === 'menu_chairman' ? TEXT.chairman : TEXT.special], handover: true };
  }

  if (id === 'menu_support') {
    return {
      replies: [ctaButton(TEXT.support, 'Chat with Support', waLink(CONTACTS.support, 'Hello, I need help / have a complaint.'))],
      alert: `🔔 Complaints & Support\nClient: ${name || 'Unknown'}\nNumber: +${from}`,
    };
  }

  // Any other text (hi, hello, menu, ...) shows the main menu
  return { replies: [mainMenu()] };
}
