import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { PostRecordSchema, QueueEntrySchema, type PostRecord, type QueueEntry } from "./schema.js";

export const POSTS = "data/posts.json";
export const QUEUE = "data/queue.json";

export async function readQueue(path: string): Promise<QueueEntry[]> {
  return z.array(QueueEntrySchema).parse(JSON.parse(await readFile(path, "utf8")));
}

export async function readPosts(path: string): Promise<PostRecord[]> {
  return z.array(PostRecordSchema).parse(JSON.parse(await readFile(path, "utf8")));
}

export async function writePosts(path: string, posts: PostRecord[]): Promise<void> {
  await writeFile(path, `${JSON.stringify(posts, null, 2)}\n`);
}
