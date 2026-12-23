/* Mitti Run settings. This is the only file you need to edit before the fest. */
window.MR_CONFIG = {
  // Google Apps Script web app URL (see README.md, step 1).
  // Leave empty to run in demo mode: everything is saved only in this browser.
  SHEET_URL: 'https://script.google.com/macros/s/AKfycbzUJkwBFk05iM4PIpJkrSq1kcL3wZdvwze0OhDXTHCESsNCPcGIq62wUfqh5d_U-fc4Gg/exec',

  // Ticket
  PRICE: 30,            // rupees per ticket
  RUNS_PER_TICKET: 3,
  WIN_SCORE: 500,

  // Payment page. assets/pay-qr.png is the real UPI QR; keep UPI_ID in step with it.
  UPI_ID: '0513600A0288227.mab@pnb',
  DUMMY_QR: false,      // true shows a "sample" label under the QR (hides the "sample" label)

  // Instagram page
  INSTAGRAM_URL: 'https://www.instagram.com/akshaykala_/',
  INSTAGRAM_HANDLE: '@akshaykala_'
};
