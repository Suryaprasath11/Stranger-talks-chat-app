const socket = io();

let peer = null;
let localStream = null;
let isMicMuted = false;
let isCameraHidden = false;

const localVideo = document.getElementById("localVideo");
const remoteVideo = document.getElementById("remoteVideo");
const localPlaceholder = document.getElementById("localPlaceholder");
const remotePlaceholder = document.getElementById("remotePlaceholder");
const statusBadge = document.getElementById("status");
const chatBox = document.getElementById("chat");
const chatForm = document.getElementById("chatForm");
const msgInput = document.getElementById("msg");
const startBtn = document.getElementById("startBtn");
const nextBtn = document.getElementById("nextBtn");
const stopBtn = document.getElementById("stopBtn");
const muteBtn = document.getElementById("muteBtn");
const cameraBtn = document.getElementById("cameraBtn");
const themeBtn = document.getElementById("themeBtn");

const rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

const applyTheme = (theme) => {
  const isDark = theme === "dark";
  document.body.classList.toggle("dark-theme", isDark);
  themeBtn.textContent = isDark ? "Light Mode" : "Dark Mode";
};

const savedTheme = localStorage.getItem("theme");
applyTheme(savedTheme === "dark" ? "dark" : "light");

const setStatus = (text) => {
  statusBadge.textContent = text;
};

const appendMessage = (sender, text) => {
  const p = document.createElement("p");
  p.className = "chat-msg";

  const label = document.createElement("b");
  label.textContent = `${sender}: `;

  const message = document.createTextNode(text);
  p.append(label, message);

  chatBox.appendChild(p);
  chatBox.scrollTop = chatBox.scrollHeight;
};

const setPlaceholderVisibility = () => {
  localPlaceholder.style.display = localVideo.srcObject ? "none" : "grid";
  remotePlaceholder.style.display = remoteVideo.srcObject ? "none" : "grid";
};

const closePeer = () => {
  if (peer) {
    peer.ontrack = null;
    peer.onicecandidate = null;
    peer.close();
    peer = null;
  }
};

const createPeer = () => {
  closePeer();

  peer = new RTCPeerConnection(rtcConfig);

  localStream?.getTracks().forEach((track) => {
    peer.addTrack(track, localStream);
  });

  peer.ontrack = (event) => {
    remoteVideo.srcObject = event.streams[0];
    setPlaceholderVisibility();
  };

  peer.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit("signal", { candidate: event.candidate });
    }
  };
};

const ensureMedia = async () => {
  if (localStream) return true;

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });

    localVideo.srcObject = localStream;
    setPlaceholderVisibility();
    return true;
  } catch (err) {
    setStatus("Camera or mic permission blocked");
    return false;
  }
};

const startSearch = async () => {
  const hasMedia = await ensureMedia();
  if (!hasMedia) return;

  setStatus("Looking for stranger...");
  socket.emit("find-stranger");
};

const nextPartner = () => {
  closePeer();
  remoteVideo.srcObject = null;
  setPlaceholderVisibility();
  setStatus("Switching...");
  socket.emit("next");
};

const stopSession = () => {
  closePeer();
  remoteVideo.srcObject = null;
  setPlaceholderVisibility();
  socket.emit("stop-searching");
};

startBtn.addEventListener("click", startSearch);
nextBtn.addEventListener("click", nextPartner);
stopBtn.addEventListener("click", stopSession);

muteBtn.addEventListener("click", () => {
  if (!localStream) return;
  isMicMuted = !isMicMuted;

  localStream.getAudioTracks().forEach((track) => {
    track.enabled = !isMicMuted;
  });

  muteBtn.textContent = isMicMuted ? "Unmute" : "Mute";
});

cameraBtn.addEventListener("click", () => {
  if (!localStream) return;
  isCameraHidden = !isCameraHidden;

  localStream.getVideoTracks().forEach((track) => {
    track.enabled = !isCameraHidden;
  });

  cameraBtn.textContent = isCameraHidden ? "Show Cam" : "Hide Cam";
});

themeBtn.addEventListener("click", () => {
  const nextTheme = document.body.classList.contains("dark-theme") ? "light" : "dark";
  applyTheme(nextTheme);
  localStorage.setItem("theme", nextTheme);
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = msgInput.value.trim();
  if (!text) return;

  appendMessage("You", text);
  socket.emit("chat-message", text);
  msgInput.value = "";
});

socket.on("waiting", () => {
  setStatus("Waiting for someone...");
});

socket.on("idle", () => {
  setStatus("Idle");
});

socket.on("matched", async (isCaller) => {
  setStatus("Connected");
  createPeer();

  if (isCaller) {
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    socket.emit("signal", { offer });
  }
});

socket.on("signal", async (data) => {
  if (data.offer) {
    if (!peer) createPeer();
    await peer.setRemoteDescription(new RTCSessionDescription(data.offer));
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    socket.emit("signal", { answer });
  }

  if (data.answer && peer) {
    await peer.setRemoteDescription(new RTCSessionDescription(data.answer));
  }

  if (data.candidate && peer) {
    try {
      await peer.addIceCandidate(new RTCIceCandidate(data.candidate));
    } catch (_error) {
      // Ignore ICE timing races.
    }
  }
});

socket.on("chat-message", (message) => {
  appendMessage("Stranger", message);
});

socket.on("disconnectPeer", () => {
  closePeer();
  remoteVideo.srcObject = null;
  setPlaceholderVisibility();
  setStatus("Stranger disconnected");
});

setPlaceholderVisibility();
