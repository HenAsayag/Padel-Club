# Phone rackets (TV motion mode)

## Play

1. Open the published Padel Club game on the TV (a modern WebGL-capable browser). Select **PLAY WITH PHONES · TV** and **Create room**. Select singles (one phone vs AI or two opposing phones) or doubles (up to four phones) before creating the room.
2. Scan the QR on each phone, or open `controller.html` on the same HTTPS deployment and enter the eight-character code. Each phone has its own colored slot: P1/P3 versus P2/P4. Unoccupied slots use AI.
3. Tap **Enable motion controls**. Accept the browser sensor permission when asked. The page confirms live readings, not merely permission approval. Select your hand, tap **Calibrate**, hold the phone upright and still for three seconds, then make three comfortable practice swings.
4. Tap **Ready** on every connected phone, then **Start on TV** on any phone. Players run automatically. Swing near the ball to attempt a stroke; a swing cannot guarantee contact. An upward swing with upward relative racket tilt requests a lob. The normal drive is the fallback classification.
5. Use **Pause**, **Ready**, **Resume on TV**, and **Recalibrate** on the phone. Returning from the background, a lost connection, or stopped sensor readings pauses play. Rejoining the same tab preserves its slot; reloading requires calibration again. A room expires after two hours. If the TV reloads, create a new room.

Use small, controlled swings and hold the phone securely. Watch the TV, not the phone. Handedness, sensitivity and recovery time are adjustable. `Touch fallback · no motion sensors` is explicitly optional. Existing keyboard/touch modes remain available outside the phone room; standard gamepad left stick and A/B add drive/lob inputs. Idle gamepads do not override keyboard movement.

## Hosting and secure fallback

**GitHub Pages can host the game and controller, but cannot run a WebSocket server.** The default configuration uses existing PeerJS public HTTPS signalling and direct WebRTC channels. It requires internet for signalling; being on the same Wi-Fi alone does not guarantee connectivity. Direct WebRTC was verified between browser clients, not physical phones/TVs.

A compatible Node backend is included, not deployed to an external hosting account by this update:

```sh
npm ci
npm run build
npm run motion:server
```

This serves the game and `/motion` relay on port 4180 (`PORT` overrides it), with `/health` for monitoring. Localhost is useful for desktop development. **An HTTP LAN address is not sufficient for phone motion permissions.** Deploy behind a reverse proxy with a valid trusted TLS certificate and WebSocket upgrades, or set `TLS_CERT` and `TLS_KEY` to trusted certificate/key files. Do not commit certificates or credentials. Open the HTTPS backend URL on both TV and phones; its generated configuration automatically uses the same origin's WSS relay.

`render.yaml` provides a Node web-service blueprint: import this repository into Render, deploy the blueprint, and use its assigned HTTPS URL. A free service can sleep; open the TV first and wait for it to wake. The application itself has no Render dependency. An equivalent single-instance Node host works too; rooms are in memory, so use one instance or add sticky routing/shared room storage before scaling.

To retain GitHub Pages for the frontend with a separate backend, edit **motion/motion-config.js**, build and push:

```js
window.PADEL_MOTION = {
  relayURL: 'wss://YOUR-HOST.example/motion',
  controllerURL: 'https://henasayag.github.io/Padel-Club/public/controller.html',
  iceServers: [
    { urls: 'stun:YOUR-STUN.example:3478' },
    { urls: 'turns:YOUR-TURN.example:5349', username: 'SHORT-LIVED-USER', credential: 'SHORT-LIVED-CREDENTIAL' }
  ]
};
```

Omit optional TURN entries when unnecessary. Browser ICE credentials are visible to clients: use constrained, short-lived credentials, not administrative secrets. Self-hosted server equivalents are `MOTION_RELAY_URL`, `MOTION_CONTROLLER_URL`, and JSON `MOTION_ICE_SERVERS`. A custom secure PeerJS signalling server can be set through `PADEL_MOTION.peer = {host, port:443, path:'/peerjs'}`. For mixed origins, both TV and controller need the same signalling/ICE configuration. The static default needs no account configuration for public PeerJS direct connections. `relayURL: 'auto'` is reserved for the self-hosted same-origin backend.

A local TV page generates a controller QR pointing to the published HTTPS controller. This works through public signalling when the current code is published. For LAN-only motion play, host a trusted HTTPS origin reachable by both devices and configure secure signalling locally. The old `npm start` / port 4179 two-phone game server is a separate mode and does not implement this motion relay.

## Implementation map

| Source | Responsibility |
| --- | --- |
| `motion/detector.mjs` | Gravity separation, interval-aware filtering, relative orientation, screen-axis and hand normalization, preparation/swing/strike event/recovery; packet validation and clock estimates |
| `motion/controller.html`, `.css`, `.mjs` | Lightweight phone page, real sensor checks, calibration, haptics, wake lock, recovery and explicit touch fallback |
| `motion/transport.mjs` | PeerJS/WebRTC reliable swings, disposable orientation channel, automatic relay fallback and reconnect |
| `motion/host.mjs` | Independent slots/epochs, ready state, room expiry and adapter to existing `commitGesture` |
| `motion/relay.cjs`, `motion-server.cjs` | Bounded room relay and compatible static/HTTPS server |
| `padel-android/src/motion-tv.js` | TV room/QR UI, authoritative game integration, automatic movement and TV camera |
| `motion/motion-config.js` | Public deployment configuration; copied by build |

The TV remains the sole physics/scoring authority. Swing packets contain session epoch, sequence, unique ID and synchronized timestamp; malformed, duplicate, out-of-order, over-250ms-old and over-80ms-future inputs are rejected. Accepted age compensation is capped at 100ms and shortens the existing shot buffer (50–160ms); it does not rewind the ball or teleport a player. Phones never integrate acceleration into absolute position. Pose updates are disposable and currently diagnostic, not a second physics path.

Clock synchronization uses four timestamps. UI latency is **round-trip time (RTT)**, not one-way latency. Detector delay is separately measured from threshold crossing to strike recognition. Synthetic 60Hz pulses stayed at or below 80ms added detection delay. Hardware sampling, network jitter and display latency add to that number.

Relay input is bounded to 4KB packets, 65 packets/second per connection, 200 rooms, four phones per room and a two-hour lifetime. Room IDs are random; reconnect rotates input epochs. This is private room play, not authenticated competitive matchmaking. The server forwards input only and does not persist sensor data.

## Validation and physical-device checklist

Automated tests cover synthetic weak/strong/left/right/lob/noise traces, null and prototype-backed sensor fields, calibration and mode changes, clock/gate rejection, four independent slots, reconnect, authoritative misses and far-side aim, plus actual WebSocket clients. Browser checks covered direct WebRTC, two independent controller tabs, remote start, separate drive/lob attempts, pause and slot-preserving reload. These are software tests on one computer, **not physical-device certification**.

Before relying on this on a particular TV/phone combination:

- iPhone Safari + Android Chrome: scan on two real phones, grant motion permissions, verify live readings, hold neutral and complete three practice swings on each hand.
- Soft, medium and firm strokes should differ; rest and return-to-neutral should not trigger extra strokes. Test upward lobs and landscape/portrait controller axes. Tune sensitivity with comfortable movement.
- Check two real players' independent shots against existing net/wall/reach rules. Test four controllers in doubles. Confirm each human must swing and AI fills only unoccupied slots.
- Lock/background a phone, revoke permission, interrupt Wi-Fi and restore it: match pauses, stale swings never fire, correct slot returns and Ready/Resume is required.
- Test direct WebRTC and a deliberately unavailable direct path with the configured WSS relay; compare displayed RTT. Test TV WebGL support/frame rate. If its browser is unsupported, run the TV view on a connected computer.
- Check a 20-minute physical session for detection feel, drift, heat, battery, wake-lock behavior and display latency. Neither real sensor accuracy nor physical TV/phone performance has been verified here.

Browser fullscreen/orientation and wake lock remain platform-dependent. The controller itself works upright and does not require forced landscape; the full 3D game stays on the TV.
