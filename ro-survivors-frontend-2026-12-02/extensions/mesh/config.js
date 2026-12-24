// Pairing only. Game data never passes through these servers.
export default {
  // Change this in your own fork, so that room codes do not meet other sites.
  appId: "ro-survivors-mesh-prototype",
  // null uses Trystero's public Nostr relays. Or list your own: ["wss://..."].
  relays: null,
  // Optional TURN servers, for networks that block direct connections.
  turn: [],
};
