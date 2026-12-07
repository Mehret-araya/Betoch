import mongoose from 'mongoose';

export async function connectDatabase(uri: string): Promise<void> {
  const connectionUri = uri.trim();
  if (!/^mongodb(?:\+srv)?:\/\//i.test(connectionUri)) {
    throw new Error('MONGODB_URI must use a mongodb:// or mongodb+srv:// connection string.');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(connectionUri, { serverSelectionTimeoutMS: 10_000 });
}
