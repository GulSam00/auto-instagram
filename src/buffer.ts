import { z } from "zod";
import { CONFIG } from "./config.js";

const API_URL = "https://api.buffer.com";
const UPLOAD_URL = "https://uploads.buffer.com/uploads";

const EnvelopeSchema = z.object({
  data: z.unknown().optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});
const base64 = (value: string) => Buffer.from(value).toString("base64");
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface Channel {
  id: string;
  name: string;
  service: string;
  organizationId: string;
  isQueuePaused: boolean;
}

export class BufferClient {
  constructor(
    private readonly apiKey: string,
    private readonly retryDelayMs = 2_000,
  ) {}

  /** 조회는 재시도해도 안전하지만, 게시물 생성은 중복될 수 있어 재시도하지 않습니다. */
  private async query<T>(schema: z.ZodType<T>, query: string, variables: Record<string, unknown>, retry = true): Promise<T> {
    const attempts = retry ? 3 : 1;
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30_000),
      });
      if ((response.status === 429 || response.status >= 500) && attempt < attempts) {
        await sleep((Number(response.headers.get("retry-after")) || attempt) * this.retryDelayMs);
        continue;
      }
      if (!response.ok) throw new Error(`Buffer API HTTP ${response.status}`);
      const envelope = EnvelopeSchema.parse(await response.json());
      if (envelope.errors?.length) throw new Error(`Buffer API: ${envelope.errors.map((e) => e.message).join(", ")}`);
      return schema.parse(envelope.data);
    }
  }

  async channels(): Promise<Channel[]> {
    const { account } = await this.query(
      z.object({ account: z.object({ organizations: z.array(z.object({ id: z.string() })) }) }),
      "query { account { organizations { id } } }",
      {},
    );
    const schema = z.object({
      channels: z.array(z.object({ id: z.string(), name: z.string(), service: z.string(), isQueuePaused: z.boolean() })),
    });
    const lists = await Promise.all(
      account.organizations.map(async ({ id: organizationId }) => {
        const { channels } = await this.query(
          schema,
          "query Channels($input: ChannelsInput!) { channels(input: $input) { id name service isQueuePaused } }",
          { input: { organizationId } },
        );
        return channels.map((channel) => ({ ...channel, organizationId }));
      }),
    );
    return lists.flat();
  }

  /** 인스타그램 채널이 하나면 그것을 쓰고, 여러 개일 때만 아이디(@이름)나 채널 ID로 고릅니다. 실행 로그가 공개되므로 오류에 ID나 이름을 넣지 않습니다. */
  async instagramChannel(wanted?: string): Promise<Channel> {
    const channels = await this.channels();
    const instagram = channels.filter((candidate) => candidate.service.toLowerCase() === "instagram");
    const [only] = instagram;
    if (!only) throw new Error(`Buffer에 연결된 인스타그램 채널이 없음 (다른 채널 ${channels.length}개). Buffer에서 먼저 연결하세요.`);
    if (instagram.length === 1) return only;
    const key = wanted?.trim().replace(/^@/, "").toLowerCase();
    const matches = instagram.filter(({ id, name }) => key && [id, name.replace(/^@/, "")].some((value) => value.toLowerCase() === key));
    const [chosen] = matches.length === 1 ? matches : [];
    if (!chosen) throw new Error(`인스타그램 채널이 ${instagram.length}개라 골라야 함. BUFFER_CHANNEL_ID에 게시할 인스타그램 아이디를 넣으세요.`);
    return chosen;
  }

  /** 기록 저장 전에 실행이 끊겼더라도, 같은 시각에 두 번 예약하지 않도록 Buffer에서 직접 확인합니다. */
  async hasPostAt(channel: Channel, dueAt: Date): Promise<boolean> {
    const { posts } = await this.query(
      z.object({ posts: z.object({ edges: z.array(z.object({ node: z.object({ dueAt: z.string().nullable() }) })) }) }),
      `query Posts($organizationId: OrganizationId!, $channelIds: [ChannelId!]) {
        posts(first: 50, input: { organizationId: $organizationId, filter: { status: [scheduled], channelIds: $channelIds } }) {
          edges { node { dueAt } }
        }
      }`,
      { organizationId: channel.organizationId, channelIds: [channel.id] },
    );
    return posts.edges.some(({ node }) => node.dueAt !== null && Date.parse(node.dueAt) === dueAt.getTime());
  }

  async uploadJpeg(channel: Channel, filename: string, image: Buffer): Promise<string> {
    const response = await fetch(UPLOAD_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Tus-Resumable": "1.0.0",
        "Content-Type": "application/offset+octet-stream",
        "Upload-Length": String(image.byteLength),
        "Upload-Metadata": `filename ${base64(filename)},organizationId ${base64(channel.organizationId)}`,
      },
      body: new Uint8Array(image),
      signal: AbortSignal.timeout(60_000),
    });
    if (response.status === 403) throw new Error("Buffer 키에 assets:write 권한이 없음. 키를 새로 만드세요.");
    if (!response.ok) throw new Error(`Buffer 이미지 업로드 HTTP ${response.status}`);
    const asset = z.object({ id: z.string(), status: z.string() }).parse(await response.json());
    if (asset.status !== "ready") throw new Error(`Buffer 이미지가 준비되지 않음: ${asset.status}`);
    return asset.id;
  }

  async createPost(input: {
    channel: Channel;
    text: string;
    assets: Array<{ id: string; altText: string }>;
    dueAt: Date;
    draft: boolean;
  }): Promise<string> {
    const { createPost } = await this.query(
      z.object({ createPost: z.object({ post: z.object({ id: z.string() }).optional(), message: z.string().optional() }) }),
      `mutation CreatePost($input: CreatePostInput!) {
        createPost(input: $input) {
          ... on PostActionSuccess { post { id } }
          ... on MutationError { message }
        }
      }`,
      {
        input: {
          channelId: input.channel.id,
          text: input.text,
          schedulingType: "automatic",
          mode: "customScheduled",
          dueAt: input.dueAt.toISOString(),
          saveToDraft: input.draft,
          assets: input.assets.map(({ id, altText }) => ({ image: { id, metadata: { altText } } })),
          metadata: { instagram: { type: "post", shouldShareToFeed: true, isAiGenerated: CONFIG.discloseAi } },
        },
      },
      false,
    );
    if (!createPost.post) throw new Error(`Buffer 게시물 생성 실패: ${createPost.message ?? "이유 없음"}`);
    return createPost.post.id;
  }

  async metrics(postId: string): Promise<{ values: Record<string, number>; updatedAt: string } | null> {
    const { post } = await this.query(
      z.object({
        post: z.object({
          metrics: z.array(z.object({ type: z.string(), value: z.number() })).nullable(),
          metricsUpdatedAt: z.string().nullable(),
        }),
      }),
      "query Post($input: PostInput!) { post(input: $input) { metrics { type value } metricsUpdatedAt } }",
      { input: { id: postId } },
    );
    if (!post.metrics || !post.metricsUpdatedAt) return null;
    return { values: Object.fromEntries(post.metrics.map((m) => [m.type, m.value])), updatedAt: post.metricsUpdatedAt };
  }
}
