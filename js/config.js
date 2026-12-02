/* Mitti Run settings. This is the only file you need to edit before the fest. */
window.MR_CONFIG = {
  // Google Apps Script web app URL (see README.md, step 1).
  // Leave empty to run in demo mode: everything is saved only in this browser.
  SHEET_URL: 'https://script.google.com/macros/s/AKfycbzUJkwBFk05iM4PIpJkrSq1kcL3wZdvwze0OhDXTHCESsNCPcGIq62wUfqh5d_U-fc4Gg/exec',

  // Ticket
  PRICE: 20,            // rupees per ticket
  RUNS_PER_TICKET: 3,
  WIN_SCORE: 300,

  // Payment page. Replace assets/pay-qr.svg with your real UPI QR and set your UPI ID here.
  UPI_ID: 'your-upi-id@bank',
  DUMMY_QR: true,       // set to false once the real QR is in place (hides the "sample" label)

  // Instagram page
  INSTAGRAM_URL: 'https://www.instagram.com/akshaykala_/',
  INSTAGRAM_HANDLE: '@akshaykala_'
};
