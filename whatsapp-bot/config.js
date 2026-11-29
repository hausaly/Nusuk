// ============ EDIT THIS FILE: all your business content lives here ============
// Phone numbers: digits only, with country code, no "+" (e.g. 2348012345678)
export const CONTACTS = {
  // Chairman uses the bot number itself (Business app coexistence), so no separate number is needed.
  bookings: process.env.BOOKINGS_NUMBER || '2348131227047', // customer service 1
  support: process.env.SUPPORT_NUMBER || '2340000000003',   // customer service 2
};

export const COMPANY = 'Raudah Travels & Tours';

// WhatsApp limits: row title <= 24 chars, description <= 72 chars, max 10 rows per list.
export const UMRAH_PACKAGES = [
  {
    id: 'umrah_dec10',
    title: 'December 10 Package',
    departure: '10 Dec 2026',
    arrival: '20 Dec 2026',
    prices: { Abuja: '₦0,000,000', Kano: '₦0,000,000', Lagos: '₦0,000,000' },
  },
  {
    id: 'umrah_dec20',
    title: 'December 20 Package',
    departure: '20 Dec 2026',
    arrival: '30 Dec 2026',
    prices: { Abuja: '₦0,000,000', Kano: '₦0,000,000', Lagos: '₦0,000,000' },
  },
  {
    id: 'umrah_ramadan27',
    title: 'Ramadan 2027 Package',
    departure: 'TBA Feb 2027',
    arrival: 'TBA Mar 2027',
    prices: { Abuja: '₦0,000,000', Kano: '₦0,000,000', Lagos: '₦0,000,000' },
  },
];

// Hajj packages: same shape. Leave empty until you have them; the bot then sends the client to booking agent.
export const HAJJ_PACKAGES = [];

export const TEXT = {
  welcome: `Welcome to ${COMPANY} contact line! 🕋\n\nHow can I help you today? Please select from the options.`,
  pickUmrah: 'Please select your preferred Umrah package:',
  pickHajj: 'Please select your preferred Hajj package:',
  hajjNone: 'Hajj package details are coming soon. Tap below to speak with our booking team.',
  // Chairman uses the bot number itself (Business app coexistence), so no separate number is needed.
  chairman: 'Thank you. Your message has been passed to the Chairman, who will reply to you here shortly. 🙏\n\nType *menu* any time to see the options again.',
  special: 'Thank you. Please type your special request now. The Chairman will reply to you here shortly. 🙏\n\nType *menu* any time to see the options again.',
  support: 'We are sorry for any inconvenience. Tap below to chat with our support team.',
  fallback: "Sorry, I didn't understand that. Please choose an option from the menu.",
};
