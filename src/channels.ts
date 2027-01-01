import { BufferClient } from "./buffer.js";

/** BUFFER_CHANNEL_ID에 넣을 값을 찾습니다. 게시물은 만들지 않습니다. */
const key = process.env.BUFFER_API_KEY;
if (!key) {
  console.error("BUFFER_API_KEY가 없음");
  process.exitCode = 1;
} else {
  for (const channel of await new BufferClient(key).channels()) {
    console.log(`${channel.service}\t${channel.name}\t${channel.id}`);
  }
}
