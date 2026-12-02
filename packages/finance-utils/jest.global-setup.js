// Calendar dates are stored as UTC midnight. Tests run behind UTC so that code
// reading them with the local clock fails here, and not only on such a server.
module.exports = () => {
  process.env.TZ = 'America/Guatemala';
};
