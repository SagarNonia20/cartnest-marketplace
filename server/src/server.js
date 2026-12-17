import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import connectDB from './config/db.js';

const PORT = process.env.PORT || 5000;

// Connect to MongoDB Atlas
if (process.env.MONGODB_URI) {
  connectDB();
}

app.listen(PORT, () => {
  console.log(`🚀 ShopSphere Server running at http://localhost:${PORT}`);
  console.log(`🌐 Allowed Client Origin: ${process.env.CLIENT_URL || 'http://localhost:5173'}`);
});

