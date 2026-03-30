// In-memory storage for public keys and encrypted commands
module.exports = {
  // users: { [userId]: publicKeyObject }
  users: {},

  // commands: { [userId]: [ encryptedCommandObject, ... ] }
  commands: {}
};
