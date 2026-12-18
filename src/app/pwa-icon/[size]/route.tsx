import { appIcon } from "../../icon-image";

const SIZES = new Set(["192", "512", "maskable-512"]);

export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size } = await ctx.params;
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  const res = size === "maskable-512" ? appIcon(512, true) : appIcon(Number(size));
  res.headers.set("Cache-Control", "public, max-age=604800, immutable");
  return res;
}
