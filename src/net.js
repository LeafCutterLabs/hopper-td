// Zero-backend 2-Player WebRTC room manager powered by PeerJS

const PEER_PREFIX = 'hopper-td-v1-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

let peerJsPromise = null;
let qrLibPromise = null;

function loadQrLib() {
  if (typeof window !== 'undefined' && typeof window.qrcode === 'function') {
    return Promise.resolve(window.qrcode);
  }
  if (qrLibPromise) return qrLibPromise;

  const urls = [
    'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
    'https://unpkg.com/qrcode-generator@1.4.4/qrcode.min.js',
  ];

  qrLibPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        qrLibPromise = null;
        reject(new Error('Could not load QR generator'));
        return;
      }
      const script = document.createElement('script');
      script.src = urls[idx++];
      script.async = true;
      script.onload = () => {
        if (typeof window.qrcode === 'function') resolve(window.qrcode);
        else tryNext();
      };
      script.onerror = () => tryNext();
      document.head.appendChild(script);
    };
    tryNext();
  });

  return qrLibPromise;
}

export async function renderQrToCanvas(canvas, text) {
  if (!canvas || !text) return false;
  try {
    const qrcode = await loadQrLib();
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();

    const count = qr.getModuleCount();
    const quiet = 3; // crisp white quiet zone for instant phone camera scanning
    const total = count + quiet * 2;
    const scale = Math.max(4, Math.floor(240 / total));
    const size = total * scale;

    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#090e1a';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

function loadPeerJS() {
  if (typeof window !== 'undefined' && window.Peer) {
    return Promise.resolve(window.Peer);
  }
  if (peerJsPromise) return peerJsPromise;

  const urls = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  ];

  peerJsPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        peerJsPromise = null;
        reject(new Error('Could not load PeerJS library. Check internet connection.'));
        return;
      }
      const script = document.createElement('script');
      script.src = urls[idx++];
      script.async = true;
      script.onload = () => {
        if (window.Peer) resolve(window.Peer);
        else tryNext();
      };
      script.onerror = () => tryNext();
      document.head.appendChild(script);
    };
    tryNext();
  });

  return peerJsPromise;
}

export function generateRoomCode(length = 4) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function sanitizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function buildRoomUrl(code) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.toString();
}

export function readRoomFromUrl() {
  const url = new URL(window.location.href);
  const fromQuery = url.searchParams.get('room');
  if (fromQuery) return sanitizeRoomCode(fromQuery);
  if (url.hash && url.hash.length > 1) {
    const clean = url.hash.replace(/^#\/?/, '').replace(/^room=/i, '');
    return sanitizeRoomCode(clean);
  }
  return '';
}

export function setUrlRoomParam(code) {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set('room', code);
  } else {
    url.searchParams.delete('room');
  }
  try {
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore if restricted
  }
}

export class RoomConnection {
  constructor({ onStatus, onConnected, onMessage, onDisconnect, onError }) {
    this.onStatus = onStatus || (() => {});
    this.onConnected = onConnected || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onDisconnect = onDisconnect || (() => {});
    this.onError = onError || (() => {});

    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest'
    this.roomCode = '';
    this.connected = false;
  }

  disconnect(silent = false) {
    const wasConnected = this.connected;
    this.connected = false;
    this.role = null;
    this.roomCode = '';

    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    if (!silent && wasConnected) {
      this.onDisconnect('Disconnected');
    }
  }

  async hostRoom(code) {
    this.disconnect(true);
    const clean = sanitizeRoomCode(code) || generateRoomCode();
    this.role = 'host';
    this.roomCode = clean;
    this.onStatus(`Opening room ${clean}...`);

    try {
      const PeerCtor = await loadPeerJS();
      if (this.role !== 'host') return;

      const peer = new PeerCtor(PEER_PREFIX + clean, PEER_CONFIG);
      this.peer = peer;

      peer.on('open', () => {
        this.onStatus(`Waiting for opponent (${clean})...`);
      });

      peer.on('connection', (conn) => {
        // Accept first guest; reject extra connections cleanly
        if (this.conn && this.connected) {
          conn.on('open', () => {
            try { conn.send({ type: 'roomFull' }); } catch {}
            setTimeout(() => { try { conn.close(); } catch {} }, 100);
          });
          return;
        }
        this.attachDataConn(conn, 'host');
      });

      peer.on('error', (err) => {
        if (err && err.type === 'unavailable-id') {
          this.onError(`Room ${clean} is already hosted. Join it instead or create a new code.`);
        } else {
          this.onError(`Connection error: ${err?.message || err?.type || 'unknown'}`);
        }
      });
    } catch (err) {
      this.onError(err.message || 'Failed to start host room');
    }
  }

  async joinRoom(code) {
    this.disconnect(true);
    const clean = sanitizeRoomCode(code);
    if (!clean) {
      this.onError('Enter a room code to join.');
      return;
    }
    this.role = 'guest';
    this.roomCode = clean;
    this.onStatus(`Joining room ${clean}...`);

    try {
      const PeerCtor = await loadPeerJS();
      if (this.role !== 'guest') return;

      const peer = new PeerCtor(PEER_CONFIG);
      this.peer = peer;

      peer.on('open', () => {
        this.onStatus(`Connecting to host ${clean}...`);
        const conn = peer.connect(PEER_PREFIX + clean, { reliable: true });
        this.attachDataConn(conn, 'guest');
      });

      peer.on('error', (err) => {
        if (err && err.type === 'peer-unavailable') {
          this.onError(`Room ${clean} not found. Ask host to open it, or host it yourself.`);
        } else {
          this.onError(`Connection error: ${err?.message || err?.type || 'unknown'}`);
        }
      });
    } catch (err) {
      this.onError(err.message || 'Failed to join room');
    }
  }

  attachDataConn(conn, role) {
    this.conn = conn;

    conn.on('open', () => {
      this.connected = true;
      this.onStatus(`Connected (${this.roomCode})`);
      this.onConnected(role, this.roomCode);
    });

    conn.on('data', (msg) => {
      if (msg && msg.type === 'roomFull') {
        this.onError('That room already has 2 players.');
        this.disconnect(true);
        return;
      }
      this.onMessage(msg);
    });

    conn.on('close', () => {
      if (this.conn === conn) {
        this.connected = false;
        this.conn = null;
        this.onDisconnect('Opponent left the match.');
      }
    });

    conn.on('error', (err) => {
      this.onError(`Link error: ${err?.message || 'connection lost'}`);
    });
  }

  send(msg) {
    if (this.conn && this.connected) {
      try {
        this.conn.send(msg);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
