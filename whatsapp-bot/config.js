// ============ EDIT THIS FILE: all your business content lives here ============
// Phone numbers: digits only, with country code, no "+" (e.g. 2348012345678)
// Only complaints and support are sent to a different number.
// Phone numbers are fixed here (digits only, country code, no "+"). The bot itself runs on +2349129083555 (set by PHONE_NUMBER_ID).
export const CONTACTS = {
  chairman: process.env.CHAIRMAN_NUMBER || '2348035378973',     // Speak with Chairman, Special Requests, BOOK NOW!, Hajj deposit
  bookings: process.env.BOOKINGS_NUMBER || '2348035378973',
  complaints: process.env.COMPLAINTS_NUMBER || '2348131227047', // Customer Complain
  support: process.env.SUPPORT_NUMBER || '2348131227047',       // Customer Support
};

export const COMPANY = 'Raudah Travels & Tours';

const AIRPORTS = ['Abuja', 'Kano', 'Lagos'];
const REGULAR_PRICES = { Economy: '₦2,700,000', Luxury: '₦3,000,000', Premium: '₦6,000,000' };
const RAMADAN_PRICES = { Economy: '₦4,700,000', Luxury: '₦6,000,000', Premium: '₦11,000,000' };

const pkg = (id, title, departure, arrival, prices, extra = {}) => ({ id, title, departure, arrival, airports: AIRPORTS, prices, ...extra });
// Egypt Air packages fly from Kano only and have no Premium class
const EGYPT_AIR = { airline: 'Egypt Air', airports: ['Kano'] };
const EGYPT_AIR_PRICES = { Economy: '₦2,700,000', Luxury: '₦3,000,000' };

// WhatsApp limits: row title <= 24 chars, description <= 72 chars, max 10 rows per list.
// 08 December is SOLD OUT on the flyer, so it is not listed.
export const UMRAH_PACKAGES = [
  pkg('umrah_dec10', '10 December Package', '10 December, 2026', '2 January, 2027', REGULAR_PRICES),
  pkg('umrah_dec16', '16 December Package', '16 December, 2026', '30 December, 2026', EGYPT_AIR_PRICES, EGYPT_AIR),
  pkg('umrah_dec17', '17 December Package', '17 December, 2026', '31 December, 2026', EGYPT_AIR_PRICES, EGYPT_AIR),
  pkg('umrah_dec19', '19 December Package', '19 December, 2026', '2 January, 2027', REGULAR_PRICES),
  pkg('umrah_dec20', '20 December Package', '20 December, 2026', '3 January, 2027', REGULAR_PRICES),
  pkg('umrah_dec22', '22 December Package', '22 December, 2026', '5 January, 2027', EGYPT_AIR_PRICES, EGYPT_AIR),
  pkg('umrah_dec24', '24 December Package', '24 December, 2026', '2 January, 2027', REGULAR_PRICES),
  pkg('umrah_jan05', '5 January Package', '5 January, 2027', '19 January, 2027', REGULAR_PRICES),
  pkg('umrah_jan19', '19 January Package', '19 January, 2027', '2 February, 2027', REGULAR_PRICES),
];

export const RAMADAN_PACKAGES = [
  pkg('ramadan_feb7', '7 February Package', '7 February, 2027', '20 March, 2027', RAMADAN_PRICES),
  pkg('ramadan_feb16', '16 February Package', '16 February, 2027', '15 March, 2027', RAMADAN_PRICES),
  pkg('ramadan_feb17', '17 February Package', '17 February, 2027', '13 March, 2027', RAMADAN_PRICES),
  pkg('ramadan_feb18', '18 February Package', '18 February, 2027', '14 March, 2027', RAMADAN_PRICES),
];

export const TEXT = {
  welcome: `Welcome to ${COMPANY} contact line!\n\nHow can I help you today? Please select from the options.`,
  pickUmrah: 'Please select your preferred Umrah package:',
  pickRamadan: 'Please select your preferred Umrah Ramadan package:',
  hajj: 'Sorry, all 2027 Hajj packages are sold out.\nDeposit for 2028 Hajj packages is open.',
  complain: 'We are sorry for any inconvenience. Tap below to send your complaint to our team.',
  support: 'Tap below to chat with our customer support team.',
  chairman: 'Tap below to chat directly with the Chairman. 🙏',
  special: 'Tap below to send your special request to the Chairman. 🙏',
};
