import { NextResponse } from "next/server";
import {
  buildPrompt,
  parseAnswer,
  SYSTEM,
  type Mode,
} from "@/lib/adobe-metadata";
import {
  AiError,
  askVision,
  ensureAiTables,
  getAiSettings,
  PROVIDERS,
  targets,
} from "@/lib/ai";
import { sql } from "@/lib/db";
import { currentUser, isAdmin } from "@/lib/session";
import { getTools } from "@/lib/tool-store";

const TOOL = "adobe-stock-metadata-generator";
const MIMES = ["image/jpeg", "image/png", "image/webp"];

// Tool settings the page needs (never the API key).
export async function GET() {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const s = await getAiSettings();
  return NextResponse.json({
    configured: targets(s).length > 0,
    maxUploadMb: s.maxUploadMb,
    maxBatch: s.maxBatch,
    concurrency: s.concurrency,
    isAdmin: isAdmin(me.role),
  });
}

// Generates (or regenerates part of) the metadata for one image. The image is not stored.
export async function POST(request: Request) {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const tool = (await getTools()).find((t) => t.id === TOOL);
  if (tool && tool.status !== "active")
    return NextResponse.json(
      { error: "This tool is turned off right now." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => ({}))) as {
    filename?: string;
    image?: string;
    mime?: string;
    mode?: Mode;
    hint?: string;
    aiMade?: boolean;
    currentTitle?: string;
    currentKeywords?: string[];
  };
  const filename = String(body.filename ?? "image").slice(0, 200);
  const mode: Mode =
    body.mode === "title" || body.mode === "keywords" ? body.mode : "all";
  const mime = MIMES.includes(body.mime ?? "") ? body.mime! : "";
  if (
    !mime ||
    typeof body.image !== "string" ||
    !/^[A-Za-z0-9+/=]+$/.test(body.image.slice(0, 200))
  )
    return NextResponse.json(
      { error: "Send a JPG, PNG or WebP image." },
      { status: 400 },
    );
  if (body.image.length > 6_000_000)
    return NextResponse.json(
      { error: "The image is too large. Try a smaller preview." },
      { status: 413 },
    );

  const s = await getAiSettings();
  const order = targets(s);
  if (!order.length)
    return NextResponse.json(
      {
        error:
          "The AI provider is not set up yet. An admin needs to add an API key.",
        code: "not_configured",
      },
      { status: 503 },
    );
  await ensureAiTables();
  const recent =
    await sql()`SELECT count(*)::int AS n FROM metadata_generations WHERE user_id = ${me.id} AND created_at > now() - interval '1 minute'`;
  if ((recent[0]?.n as number) >= s.perMinute)
    return NextResponse.json(
      {
        error:
          "Too many requests in a minute. Wait a moment and it will continue.",
        code: "rate_limited",
      },
      { status: 429 },
    );

  const aiMade = Boolean(body.aiMade);
  const prompt = buildPrompt(mode, {
    hint: body.hint,
    aiMade,
    currentTitle: body.currentTitle,
    currentKeywords: Array.isArray(body.currentKeywords)
      ? body.currentKeywords.slice(0, 49).map(String)
      : [],
  });
  // Try the main provider, then the backup. Without a backup the main provider gets one retry.
  // Everything stays inside the 60 second function limit.
  const plan = order.length > 1 ? order : [order[0], order[0]];
  const errors: string[] = [];
  const started = Date.now();
  let last = plan[0];
  for (let i = 0; i < plan.length; i++) {
    const target = plan[i];
    const left = 55_000 - (Date.now() - started);
    if (left < 12_000) break;
    // With a backup ready, don't let the main provider use up all the time.
    const budget =
      order.length > 1 && i === 0
        ? Math.min(28_000, left - 15_000)
        : Math.min(40_000, left);
    last = target;
    try {
      const answer = await askVision(
        s,
        target,
        SYSTEM,
        prompt,
        body.image,
        mime,
        budget,
      );
      const meta = parseAnswer(answer.text, aiMade);
      if (
        (mode !== "keywords" && !meta.title) ||
        (mode !== "title" && !meta.keywords?.length)
      )
        throw new Error("The AI answer was incomplete.");
      const rows =
        await sql()`INSERT INTO metadata_generations (user_id, filename, title, keywords, template_type, status, provider, model, mode, input_tokens, output_tokens)
VALUES (${me.id}, ${filename}, ${meta.title ?? body.currentTitle ?? null}, ${JSON.stringify(meta.keywords ?? body.currentKeywords ?? [])}, ${meta.templateType ?? null}, 'done', ${target.provider}, ${target.model}, ${mode}, ${answer.inputTokens}, ${answer.outputTokens}) RETURNING id`;
      return NextResponse.json({
        id: rows[0].id,
        ...meta,
        provider: PROVIDERS[target.provider].label,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The AI request failed.";
      errors.push(`${PROVIDERS[target.provider].label}:${message}`);
      // Retrying the same provider makes no sense for a wrong key/model or a timeout; a backup is still tried.
      if (
        order.length === 1 &&
        error instanceof AiError &&
        [400, 401, 403, 404, 413, 504].includes(error.status)
      )
        break;
    }
  }
  const lastError = errors.join(" · ") || "The AI request failed.";
  await sql()`INSERT INTO metadata_generations (user_id, filename, status, error, provider, model, mode) VALUES (${me.id}, ${filename}, 'failed', ${lastError.slice(0, 300)}, ${last.provider}, ${last.model}, ${mode})`;
  return NextResponse.json({ error: lastError }, { status: 502 });
}
export const dynamic = "force-dynamic";
export const maxDuration = 60;
