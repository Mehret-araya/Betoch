import mongoose from 'mongoose';
import { GridFSBucket, ObjectId } from 'mongodb';
import { Readable } from 'node:stream';

export function imageBucket(): GridFSBucket {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB is not connected');
  return new GridFSBucket(database, { bucketName: 'propertyImages' });
}

export async function storePropertyImage(file: Express.Multer.File, ownerId: string): Promise<string> {
  const bucket = imageBucket();
  const id = new ObjectId();
  await new Promise<void>((resolve, reject) => {
    const stream = bucket.openUploadStreamWithId(id, file.originalname.slice(0, 200), {
      contentType: file.mimetype,
      metadata: { ownerId, uploadedAt: new Date() },
    });
    stream.once('error', reject);
    stream.once('finish', resolve);
    Readable.from(file.buffer).pipe(stream);
  });
  return `/api/media/${id.toString()}`;
}

export async function removePropertyImage(url: string): Promise<void> {
  const id = url.split('/').at(-1);
  if (id && ObjectId.isValid(id)) await imageBucket().delete(new ObjectId(id));
}
