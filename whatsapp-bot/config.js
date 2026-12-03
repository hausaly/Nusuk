// ============ EDIT THIS FILE: all your business content lives here ============
// Phone numbers: digits only, with country code, no "+" (e.g. 2348012345678)
// Only complaints and support are sent to a different number.
// Ads number / bot / Chairman / bookings / Hajj deposit: all on +2349129083555 (the bot's own number, set by PHONE_NUMBER_ID).
export const CONTACTS = {
  complaints: process.env.COMPLAINTS_NUMBER || '2348131227047', // Customer Complain
  support: process.env.SUPPORT_NUMBER || '2348131227047',       // Customer Support
};

export const COMPANY = 'Raudah Travels & Tours';

const AIRPORTS = ['Abuja', 'Kano', 'Lagos'];
const REGULAR_PRICES = { Economy: '₦2,700,000', Luxury: '₦3,000,000', Premium: '₦6,000,000' };
const RAMADAN_PRICES = { Economy: '₦4,700,000', Luxury: '₦6,000,000', Premium: '₦11,000,000' };

const pkg = (id, title, departure, arrival, prices) => ({ id, title, departure, arrival, airports: AIRPORTS, prices });

// WhatsApp limits: row title <= 24 chars, description <= 72 chars, max 10 rows per list.
// 08 December is SOLD OUT on the flyer, so it is not listed.
export const UMRAH_PACKAGES = [
  pkg('umrah_dec10', '10 December Package', '10 December, 2026', '2 January, 2027', REGULAR_PRICES),
  pkg('umrah_dec19', '19 December Package', '19 December, 2026', '2 January, 2027', REGULAR_PRICES),
  pkg('umrah_dec20', '20 December Package', '20 December, 2026', '3 January, 2027', REGULAR_PRICES),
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
  hajj: 'Sorry, all 2027 Hajj packages are sold out.\nDeposit for 2028 Hajj packages is open.\n\nPlease send us a message and our team will reply to you here shortly.\n\nType *menu* any time to see the options again.',
  complain: 'We are sorry for any inconvenience. Tap below to send your complaint to our team.',
  support: 'Tap below to chat with our customer support team.',
  booked: (title) => `Thank you. Your booking request for the ${title} has been received.\n\nOur team will reply to you here shortly.\n\nType *menu* any time to see the options again.`,
  chairman: 'Thank you. Your message has been passed to the Chairman, who will reply to you here shortly. 🙏\n\nType *menu* any time to see the options again.',
  special: 'Thank you. Please type your special request now. The Chairman will reply to you here shortly. 🙏\n\nType *menu* any time to see the options again.',
};
