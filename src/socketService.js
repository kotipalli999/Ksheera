let io;

function setIo(socketIo) {
  io = socketIo;
}

// Send milk reading only to one tenant
function sendReading(tenantDb, data) {
  if (!io) return;

  io.to(tenantDb).emit("milk-reading", data);
}

module.exports = {
  setIo,
  sendReading
};