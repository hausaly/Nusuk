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
  const prices = Object.entries(p.prices).map(([a, v]) => `✈️ ${a}: ${v}`).join('\n');
  return `*${p.title}*\n\n🛫 Departure: ${p.departure}\n🛬 Arrival: ${p.arrival}\n\n*Price per airport*\n${prices}`;
}

/**
 * Pure function: (incoming message) -> { replies: [interactive|text], alert?: string }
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

  if (id === 'menu_chairman' || id === 'menu_special') {
    const topic = id === 'menu_chairman' ? 'Speak with Chairman' : 'Special Request';
    return {
      replies: [ctaButton(id === 'menu_chairman' ? TEXT.chairman : TEXT.special, 'Chat with Chairman', waLink(CONTACTS.chairman, `Hello, I would like to: ${topic}.`))],
      alert: `🔔 ${topic}\nClient: ${name || 'Unknown'}\nNumber: +${from}`,
    };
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
