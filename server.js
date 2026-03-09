const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

const DEFAULT_PORT = 3000;
const REQUESTED_PORT = Number(process.env.PORT) || DEFAULT_PORT;
const PORT_RETRY_COUNT = process.env.PORT ? 0 : 10;

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true });
});

const waitingQueue = [];

const removeFromQueue = (socketId) => {
  const index = waitingQueue.findIndex((id) => id === socketId);
  if (index >= 0) {
    waitingQueue.splice(index, 1);
  }
};

const enqueueUser = (socket) => {
  if (!socket.connected) return;
  removeFromQueue(socket.id);
  waitingQueue.push(socket.id);
};

const findWaitingPartner = (selfId) => {
  while (waitingQueue.length > 0) {
    const candidateId = waitingQueue.shift();
    if (!candidateId || candidateId === selfId) continue;

    const candidateSocket = io.sockets.sockets.get(candidateId);
    if (candidateSocket && candidateSocket.connected && !candidateSocket.data.partnerId) {
      return candidateSocket;
    }
  }

  return null;
};

const sendWaitingState = (socket) => {
  socket.emit("waiting");
};

const pairUsers = (caller, callee) => {
  caller.data.partnerId = callee.id;
  callee.data.partnerId = caller.id;

  caller.emit("matched", true);
  callee.emit("matched", false);
};

const disconnectPartner = (socket) => {
  const partnerId = socket.data.partnerId;
  if (!partnerId) return;

  const partnerSocket = io.sockets.sockets.get(partnerId);
  socket.data.partnerId = null;

  if (partnerSocket) {
    partnerSocket.data.partnerId = null;
    partnerSocket.emit("disconnectPeer");
  }
};

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);
  socket.data.partnerId = null;

  socket.on("find-stranger", () => {
    if (socket.data.partnerId) return;

    removeFromQueue(socket.id);
    const partner = findWaitingPartner(socket.id);

    if (!partner) {
      enqueueUser(socket);
      sendWaitingState(socket);
      return;
    }

    pairUsers(socket, partner);
  });

  socket.on("next", () => {
    removeFromQueue(socket.id);
    disconnectPartner(socket);

    const partner = findWaitingPartner(socket.id);

    if (!partner) {
      enqueueUser(socket);
      sendWaitingState(socket);
      return;
    }

    pairUsers(socket, partner);
  });

  socket.on("stop-searching", () => {
    removeFromQueue(socket.id);
    disconnectPartner(socket);
    socket.emit("idle");
  });

  socket.on("signal", (data) => {
    const partnerSocket = io.sockets.sockets.get(socket.data.partnerId);
    if (partnerSocket) {
      partnerSocket.emit("signal", data);
    }
  });

  socket.on("chat-message", (message) => {
    const partnerSocket = io.sockets.sockets.get(socket.data.partnerId);
    if (partnerSocket) {
      partnerSocket.emit("chat-message", message);
    }
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    disconnectPartner(socket);
    console.log("User disconnected:", socket.id);
  });
});

const startServer = (port, retriesLeft) => {
  const onError = (error) => {
    if (error.code === "EADDRINUSE" && retriesLeft > 0) {
      const nextPort = port + 1;
      console.warn(`Port ${port} is busy. Retrying on ${nextPort}...`);
      startServer(nextPort, retriesLeft - 1);
      return;
    }

    if (error.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Set PORT to a free port and retry.`);
      process.exit(1);
    }

    throw error;
  };

  server.once("error", onError);
  server.listen(port, () => {
    server.removeListener("error", onError);
    console.log(`Server running on http://localhost:${port}`);
  });
};

startServer(REQUESTED_PORT, PORT_RETRY_COUNT);
