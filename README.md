# StrangerCam (Omegle-style Clone)

A basic random stranger video + text chat app, upgraded with a modern responsive UI and deploy-ready Node.js setup.

## Features

- Random one-to-one matchmaking
- WebRTC video + audio calling
- Real-time text chat
- Next stranger flow
- Mic and camera toggle controls
- Mobile-friendly responsive UI
- Health endpoint for hosting checks: `/health`

## Tech Stack

- Node.js + Express
- Socket.IO (signaling)
- Native WebRTC in browser

## Local Run

```bash
npm install
npm start
```

App runs at `http://localhost:3000` by default.

## Deployment (Render / Railway / similar)

Use these settings:

- Build command: `npm install`
- Start command: `npm start`
- Environment variable: `PORT` is auto-provided by platform

The server already uses `process.env.PORT` and serves static files from `public/`.

## Notes

- This uses public STUN only (`stun:stun.l.google.com:19302`).
- For better reliability on restrictive networks, add a TURN server in `public/app.js` (`rtcConfig.iceServers`).
