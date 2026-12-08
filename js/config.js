// Pathbound configuration — the only file you should need to edit by hand.
window.PATHBOUND_CONFIG = {
  // Firebase Realtime Database address. Leave "" to save only on this device.
  // Example: "https://pathbound-12345-default-rtdb.firebaseio.com"
  firebaseUrl: "https://pathbound-6e21c-default-rtdb.firebaseio.com",

  // Private folder name inside the database for this family's game.
  realmKey: "d38f2777f6fc6eb0c4e5a80d",

  // GM unlock: open the game once with ?gm=<your phrase> on Dad's computer.
  // Only the hash of the phrase is stored here.
  gmKeyHash: "5ea13743",

  // How often (ms) to check the cloud for approvals, quests, gifts and chat.
  pollMs: 6000
};
