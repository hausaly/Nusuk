// ============ EDIT THIS FILE: all your business content lives here ============
// Phone numbers: digits only, with country code, no "+" (e.g. 2348012345678)
export const CONTACTS = {
  // Chairman uses the bot number itself (Business app coexistence), so no separate number is needed.
  bookings: process.env.BOOKINGS_NUMBER || '2348131227047', // customer service 1
  support: process.env.SUPPORT_NUMBER || '2348034803504',   // customer service 2
};

export const COMPANY = 'Raudah Travels & Tours';

// Source: Umrah flyer (Saudi Airlines). All departures are Kano (KAN) -> Jeddah (JED).
// Prices per airport and class. Only Kano prices are known so far: add Abuja / Lagos here when you have them.
const KANO_PRICES = { Economy: '₦2,700,000', Luxury: '₦3,000,000', Premium: '₦6,000,000' };
const mk = (id, dep, ret, depYear = 2026) => ({
  id: `umrah_${id}`,
  title: `${dep} Package`,
  airline: 'Saudi Airlines',
  departure: `${dep}, ${depYear}`,
  arrival: ret, // return flight JED -> KAN
  prices: { 'Kano (KAN)': KANO_PRICES },
});

// WhatsApp limits: row title <= 24 chars, description <= 72 chars, max 10 rows per list.
// 08 December is SOLD OUT on the flyer, so it is not listed.
export const UMRAH_PACKAGES = [
  mk('dec10', '10 December', 'TBA'), // return date hidden on flyer: confirm
  mk('dec19', '19 December', '2 January, 2027'),
  mk('dec20', '20 December', '3 January, 2027'),
  mk('dec24', '24 December', '2 January, 2027'),
  mk('jan05', '5 January', '19 January, 2027', 2027),
  mk('jan19', '19 January', '2 February, 2027', 2027),
];

// Hajj packages: same shape. Leave empty until you have them; the bot then sends the client to booking agent.
export const HAJJ_PACKAGES = [];

export const TEXT = {
  welcome: `Welcome to ${COMPANY} contact line! 🕋\n\nHow can I help you today? Please select from the options.`,
  pickUmrah: 'Please select your preferred Umrah package:',
  pickHajj: 'Please select your preferred Hajj package:',
  hajjNone: 'Alhamdulillah, all our Hajj packages are fully booked (sold out). Please type *menu* to see other options, or tap below to speak with our booking team about future Hajj.',
  // Chairman uses the bot number itself (Business app coexistence), so no separate number is needed.
  chairman: 'Thank you. Your message has been passed to the Chairman, who will reply to you here shortly. 🙏\n\nType *menu* any time to see the options again.',
  special: 'Thank you. Please type your special request now. The Chairman will reply to you here shortly. 🙏\n\nType *menu* any time to see the options again.',
  support: 'We are sorry for any inconvenience. Tap below to chat with our support team.',
  fallback: "Sorry, I didn't understand that. Please choose an option from the menu.",
};
