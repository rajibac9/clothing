/**
 * The way to a place in Google Maps: its app on a phone, else a tab. This link is
 * free and needs no key.
 * @param {string} to "27.6789,85.3123", or an address
 * @returns {string}
 */
export const googleDirections = (to) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}`;
