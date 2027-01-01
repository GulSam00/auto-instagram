import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { PostRecordSchema, type PostRecord } from "./schema.js";

export async function readPosts(path: string): Promise<PostRecord[]> {
  return z.array(PostRecordSchema).parse(JSON.parse(await readFile(path, "utf8")));
}

export async function writePosts(path: string, posts: PostRecord[]): Promise<void> {
  await writeFile(path, `${JSON.stringify(posts, null, 2)}\n`);
}
