/*
 * Carries the license notice into the build and the app.
 *
 * The first line of LICENSE.md is the only source. It appears at the top of
 * every built script that contains Karthago code, in the built style sheets
 * and index.html, and on the settings page (__LICENSE_NOTICE__). LICENSE.md
 * itself is copied into dist/.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const URL_OF_TERMS = "https://polyformproject.org/licenses/noncommercial/1.0.0";

export function licenseNotice(): Plugin {
  const text = readFileSync(fileURLToPath(new URL("./LICENSE.md", import.meta.url)), "utf8");
  const notice = text.split("\n", 1)[0].trim();
  if (!notice.startsWith("Required Notice:")) throw new Error("LICENSE.md must start with the line 'Required Notice: …'");
  const lines = `Karthago. Noncommercial use only: ${URL_OF_TERMS}\n${notice}\nBundled third-party packages keep their own licenses.`;
  const banner = `/*!\n${lines}\n*/\n`;
  return {
    name: "karthago-license",
    enforce: "post",
    config: () => ({ define: { __LICENSE_NOTICE__: JSON.stringify(notice.replace(/^Required Notice:\s*/, "")) } }),
    transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <!--\n${lines}\n    -->`),
    // Runs after minification, which would strip comments
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === "chunk") {
          if (file.moduleIds.some((id) => !id.includes("node_modules") && id.includes("/src/"))) file.code = banner + file.code;
        } else if (file.fileName.endsWith(".css")) file.source = banner + file.source;
      }
      this.emitFile({ type: "asset", fileName: "LICENSE.md", source: text });
    },
  };
}
