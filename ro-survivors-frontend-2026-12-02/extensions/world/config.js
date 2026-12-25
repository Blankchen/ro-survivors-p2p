// The world channel: public chat and the list of public rooms, over public Nostr relays.
export default {
  // Change this in your own fork, so that two sites do not share one channel.
  topic: "ro-survivors-p2p/world/1",
  // Relays that carried both the live and the stored messages when they were tested (2026-12-24).
  relays: [
    "wss://relay.primal.net", "wss://relay.snort.social", "wss://nostr.overmind.lol",
    "wss://bucket.coracle.social", "wss://nostr-01.yakihonne.com",
  ],
};
