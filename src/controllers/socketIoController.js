const sendMessageAdmin = (io) => {
    io.on('connection', (socket) => {
        socket.on('notification:subscribe', (payload) => {
            const userKey = String(payload?.userKey || '').trim().slice(0, 64);
            if (userKey && userKey !== 'guest') {
                socket.join(`user:${userKey}`);
            }
        });
        socket.on('data-server_2', (msg) => {
            io.emit('data-server_2', msg);
        });
        socket.on('data-server-5', (msg) => {
            io.emit('data-server-5', msg);
        });
        socket.on('data-server-3', (msg) => {
            io.emit('data-server-3', msg);
        });
    });
};

export default {
    sendMessageAdmin,
};
