// Bundles plugins/<name>/index.ts into dist/<name>/{index.js,manifest.json}
// @vendetta/* imports become globals (vendetta.*), react becomes window.React.
import { build } from "esbuild";
import { createHash } from "crypto";
import { readFile, readdir, writeFile, mkdir, rm, rename } from "fs/promises";

const externals = {
  filter: /^(@vendetta\/.+|react|react-native)$/,
  expr(id) {
    if (id === "react") return "window.React";
    if (id === "react-native") return "vendetta.metro.common.ReactNative";
    return id.substring(1).replace(/\//g, ".");
  },
};

const globalsPlugin = {
  name: "vendetta-globals",
  setup(b) {
    b.onResolve({ filter: externals.filter }, a => ({ path: a.path, namespace: "vd-global" }));
    b.onLoad({ filter: /.*/, namespace: "vd-global" }, a => ({
      contents: `module.exports = ${externals.expr(a.path)};`,
      loader: "js",
    }));
  },
};

const only = process.argv.slice(2);
const plugins = only.length ? only : await readdir("./plugins");

for (const name of plugins) {
  const manifest = JSON.parse(await readFile(`./plugins/${name}/manifest.json`, "utf8"));
  const outFile = `./dist/${name}/index.js`;
  await rm(`./dist/${name}`, { recursive: true, force: true });
  await mkdir(`./dist/${name}`, { recursive: true });

  await build({
    entryPoints: [`./plugins/${name}/${manifest.main}`],
    outfile: outFile,
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "__plugin",
    target: "es2019",
    jsx: "transform",
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
    plugins: [globalsPlugin],
    logLevel: "warning",
  });

  // Loaders evaluate `return <code>`, so the bundle must be ONE expression
  const raw = (await readFile(outFile, "utf8")).trim();
  await writeFile(outFile, `(function(){${raw}
var __p=__plugin&&__plugin.default?__plugin.default:__plugin;return{default:{onLoad:__p.onLoad,onUnload:__p.onUnload,settings:__p.settings},__esModule:true};})()`);
  const bundle = await readFile(outFile);
  const hash = createHash("sha256").update(bundle).digest("hex");
  // Hash in the filename: iOS caches index.js and keeps running an old
  // version even after the manifest updates. A new name per build avoids it.
  const finalName = `index.${hash.slice(0, 8)}.js`;
  await rename(outFile, `./dist/${name}/${finalName}`);
  manifest.main = finalName;
  manifest.hash = hash;
  await writeFile(`./dist/${name}/manifest.json`, JSON.stringify(manifest));
  console.log(`built ${name} (${bundle.length} bytes)`);
}
