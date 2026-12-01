import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildZip } from "@/lib/zip";
import { originFromHeaders, resolveWidgetAppUrl } from "@/lib/askai/appUrl";

/**
 * The WordPress plugin, built on download with this app's address as its default "Immortel URL", so the owner
 * only has to paste their site key. Public: the plugin contains no secrets.
 */
const DIR = path.join(process.cwd(), "integrations/wordpress/immortel-ask-ai");
const DEFAULT_LINE = /const IMMORTEL_AA_DEFAULT_URL = '[^']*';/;

export async function GET(request: Request) {
  const appUrl = await resolveWidgetAppUrl(originFromHeaders(request.headers) ?? new URL(request.url).origin);
  if (!/^https?:\/\/[^\s'"\\]+$/.test(appUrl)) return new Response("App URL is not configured", { status: 500 });
  const [php, readme] = await Promise.all([readFile(path.join(DIR, "immortel-ask-ai.php"), "utf8"), readFile(path.join(DIR, "readme.txt"), "utf8")]);
  if (!DEFAULT_LINE.test(php)) return new Response("Plugin source is missing its default URL", { status: 500 });
  const zip = buildZip([
    { name: "immortel-ask-ai/immortel-ask-ai.php", data: php.replace(DEFAULT_LINE, `const IMMORTEL_AA_DEFAULT_URL = '${appUrl}';`) },
    { name: "immortel-ask-ai/readme.txt", data: readme },
  ]);
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="immortel-ask-ai.zip"',
      "Cache-Control": "no-store",
    },
  });
}
