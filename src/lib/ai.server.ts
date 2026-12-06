import { env } from "cloudflare:workers";

/**
 * Server-only. Easy-Peasy.AI's API with this app's own key
 * (EASY_PEASY_API_KEY in .env). Every call spends the app owner's credits:
 * when visitors can trigger one, check who is asking first (`requireUser()`)
 * and limit how often.
 *
 * More endpoints: /home/user/.skills/easy-peasy-api.md, called with
 * `easyPeasyApi("/path", body)`.
 */

const API_URL = "https://easy-peasy.ai/api";

/** Calls an Easy-Peasy.AI endpoint with the app's key and returns the parsed JSON. */
export async function easyPeasyApi<T>(
  path: string,
  body?: unknown
): Promise<T> {
  const res = await send(path, body);
  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// Chat (OpenAI-compatible; GLM 5.3 Flash by default, reads images too)
// ---------------------------------------------------------------------------

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
};

export type ChatOptions = {
  messages: ChatMessage[];
  /** Leave unset for the default model. */
  model?: string;
  temperature?: number;
  /** Leave unset: the default model reasons first, and a small cap returns an empty reply. */
  max_tokens?: number;
};

/** The assistant's reply as text. */
export async function chat(options: ChatOptions): Promise<string> {
  const data = await easyPeasyApi<{
    choices: { message?: { content?: string | null } }[];
  }>("/chat/completions", { ...options, stream: false });
  return data.choices[0]?.message?.content ?? "";
}

/**
 * The reply as a stream of text, for a server route to return as is:
 * `return new Response(await chatStream({ messages }), { headers: { "Content-Type": "text/plain; charset=utf-8" } })`.
 */
export async function chatStream(
  options: ChatOptions
): Promise<ReadableStream<Uint8Array>> {
  const res = await send("/chat/completions", { ...options, stream: true });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  const encoder = new TextEncoder();
  let buffer = "";
  return new ReadableStream({
    async pull(controller) {
      // Read server-sent events until one carries text (or the reply ends).
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return controller.close();
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        let text = "";
        for (const line of lines) {
          const data = line.startsWith("data:") ? line.slice(5).trim() : "";
          if (!data || data === "[DONE]") continue;
          try {
            text += JSON.parse(data).choices?.[0]?.delta?.content ?? "";
          } catch {
            // a keep-alive or a partial line: skip it
          }
        }
        if (text) return controller.enqueue(encoder.encode(text));
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

// ---------------------------------------------------------------------------
// Text from templates (50+ presets: blog posts, product descriptions, ...)
// ---------------------------------------------------------------------------

export type GenerateTextOptions = {
  /** Template slug, such as "custom-generator"; list them with easyPeasyApi("/presets"). */
  preset: string;
  /** The main input or topic (up to 5,000 characters). */
  keywords: string;
  tone?: string;
  length?: "Short" | "Medium" | "Long";
  outputs?: number;
  language?: string;
  extra1?: string;
  extra2?: string;
  extra3?: string;
};

/** One generated text per output. */
export async function generateText(
  options: GenerateTextOptions
): Promise<string[]> {
  const results = await easyPeasyApi<{ id: number; name: string }[]>(
    "/generate",
    options
  );
  return results.map(result => result.name);
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

export type GenerateImageOptions = {
  prompt: string;
  /** Such as "Nano Banana 2", "OpenAI GPT Image 2 Medium", "FLUX.2"; unset uses the default. */
  model?: string;
  /** An aspect ratio such as "1:1" or "16:9" (which ones depends on the model). */
  dimensions?: string;
  outputs?: number;
  /** A source image URL, to edit or restyle it. */
  image?: string;
};

/** Public URLs of the generated images (it waits until they're ready). */
export async function generateImage(
  options: GenerateImageOptions
): Promise<string[]> {
  const results = await easyPeasyApi<{ image_url: string }[]>(
    "/generate-image",
    { outputs: 1, ...options, waitForResult: true }
  );
  return results.map(result => result.image_url);
}

// ---------------------------------------------------------------------------
// Speech
// ---------------------------------------------------------------------------

/** An MP3 URL of `text` read aloud. Voice ids: easyPeasyApi("/get-text-to-speech-voices"). */
export async function textToSpeech(options: {
  text: string;
  voiceID: string;
}): Promise<string> {
  const result = await easyPeasyApi<{ url: string }>(
    "/generate-text-to-speech",
    options
  );
  return result.url;
}

/**
 * Starts transcribing a public audio or video link (a file, YouTube, ...).
 * Needs a paid plan. Poll `getTranscription(uuid)` every 10 s or so.
 */
export async function startTranscription(options: {
  url: string;
  /** The spoken language in English, such as "Spanish". */
  language?: string;
  detect_speakers?: boolean;
}): Promise<string> {
  const result = await easyPeasyApi<{ uuid: string }>(
    "/transcriptions",
    options
  );
  return result.uuid;
}

/** `text` stays empty until `status` is "done". */
export async function getTranscription(
  uuid: string
): Promise<{ status: string; text: string }> {
  const audio = await easyPeasyApi<{
    content?: string | null;
    transcription_status?: string | null;
  }>("/audios", { audio_id: uuid });
  return {
    status: audio.transcription_status ?? "processing",
    text: audio.content ?? "",
  };
}

async function send(path: string, body?: unknown): Promise<Response> {
  if (!env.EASY_PEASY_API_KEY) {
    throw new Error("EASY_PEASY_API_KEY is not set in .env.");
  }
  const res = await fetch(`${API_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": env.EASY_PEASY_API_KEY,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(
      `Easy-Peasy.AI ${path} answered ${res.status}${detail ? `: ${detail}` : ""}`
    );
  }
  return res;
}
