import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Readable } from "node:stream";

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function getS3Config() {
  return {
    region: requiredEnv("AWS_REGION"),
    bucket: requiredEnv("S3_BUCKET"),
    accessKeyId: requiredEnv("AWS_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnv("AWS_SECRET_ACCESS_KEY"),
  };
}

export function getS3Client() {
  const { region, accessKeyId, secretAccessKey } = getS3Config();
  return new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
  });
}

export function getPublicS3Url(key: string) {
  const { region, bucket } = getS3Config();
  return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
}

export async function uploadToS3(input: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  const { bucket } = getS3Config();
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
    }),
  );
  return getPublicS3Url(input.key);
}

export async function getS3ObjectStream(key: string) {
  const { bucket } = getS3Config();
  const client = getS3Client();
  const result = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
  return result.Body as Readable | undefined;
}

export async function createPresignedPutUrl(input: {
  key: string;
  contentType: string;
  expiresIn?: number;
}) {
  const { bucket } = getS3Config();
  const client = getS3Client();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: input.key,
    ContentType: input.contentType,
  });
  return getSignedUrl(client, command, {
    expiresIn: input.expiresIn ?? 60 * 15,
  });
}

export async function deleteS3Object(key: string) {
  const { bucket } = getS3Config();
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
}

export async function deleteS3Objects(keys: string[]) {
  if (keys.length === 0) return;
  const { bucket } = getS3Config();
  const client = getS3Client();

  for (let i = 0; i < keys.length; i += 1000) {
    const chunk = keys.slice(i, i + 1000).map((Key) => ({ Key }));
    await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: chunk },
      }),
    );
  }
}

export async function deleteS3Prefix(prefix: string) {
  const { bucket } = getS3Config();
  const client = getS3Client();
  let continuationToken: string | undefined;

  do {
    const listed = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );

    const objects = (listed.Contents ?? [])
      .map((item) => item.Key)
      .filter((key): key is string => Boolean(key))
      .map((Key) => ({ Key }));

    if (objects.length > 0) {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: objects },
        }),
      );
    }

    continuationToken = listed.IsTruncated
      ? listed.NextContinuationToken
      : undefined;
  } while (continuationToken);
}
