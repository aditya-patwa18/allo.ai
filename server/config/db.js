const mongoose = require('mongoose');
const config = require('./env');

let connectionPromise;

function getConnectionOptions(uri) {
  if (/^mongodb\+srv:\/\//i.test(uri) && !/[?&]authSource=/i.test(uri)) {
    return { authSource: 'admin' };
  }
  return {};
}

async function connectDB(uri = config.mongoUri) {
  mongoose.set('strictQuery', true);
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (mongoose.connection.readyState !== 2) connectionPromise = null;

  if (!connectionPromise) {
    connectionPromise = mongoose.connect(uri, getConnectionOptions(uri)).then(
      () => mongoose.connection,
      (error) => {
        connectionPromise = null;
        throw error;
      }
    );
  }

  return connectionPromise;
}

async function disconnectDB() {
  connectionPromise = null;
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB, getConnectionOptions };
