import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { attachQuotes } from "./quotes.js";
import { PostRecordSchema, QuoteSchema, StoredEntrySchema, type PostRecord, type QueueEntry, type Quote } from "./schema.js";

export const POSTS = "data/posts.json";
export const QUEUE = "data/queue.json";
export const QUOTES = "data/quotes.json";

export async function readQuotes(path: string): Promise<Quote[]> {
  return z.array(QuoteSchema).parse(JSON.parse(await readFile(path, "utf8")));
}

export async function readQueue(path: string, quotesPath: string = QUOTES): Promise<QueueEntry[]> {
  const entries = z.array(StoredEntrySchema).parse(JSON.parse(await readFile(path, "utf8")));
  return attachQuotes(entries, await readQuotes(quotesPath));
}

export async function readPosts(path: string): Promise<PostRecord[]> {
  return z.array(PostRecordSchema).parse(JSON.parse(await readFile(path, "utf8")));
}

export async function writePosts(path: string, posts: PostRecord[]): Promise<void> {
  await writeFile(path, `${JSON.stringify(posts, null, 2)}\n`);
}
