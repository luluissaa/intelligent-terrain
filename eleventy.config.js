import fs from "node:fs";
import path from "node:path";
import markdownIt from "markdown-it";
import footnote from "markdown-it-footnote";
import Image from "@11ty/eleventy-img";
import { buildChapter } from "./lib/chapter.js";
import { renderToLiveFreely } from "./lib/to-live-freely.js";

// "/" locally; "/<repo-name>/" on GitHub Pages (set in deploy.yml).
const pathPrefix = process.env.PATH_PREFIX || "/";

const FONTS = [
  ["cormorant-garamond", [300, 400, 500, 600], ["latin-ext", "latin"]],
  ["eb-garamond", [400, 500], ["greek", "latin-ext", "latin"]],
  ["ibm-plex-mono", [400], ["latin-ext", "latin"]],
];

export default function (eleventyConfig) {
  // .gitignore keeps unfinished texts out of the public repository; still build
  // them locally so they can be previewed.
  eleventyConfig.setUseGitIgnore(false);

  // --- Text -----------------------------------------------------------------
  // No typographic rewriting: the words stay exactly as supplied.
  const md = markdownIt({ html: true, linkify: true, typographer: false }).use(footnote);
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: false }); // only full https:// addresses

  // [TK] placeholders stay visible, in muted gold.
  const renderText = md.renderer.rules.text;
  md.renderer.rules.text = (...args) =>
    renderText(...args).replace(/\[[^\[\]]*\bTK\b[^\[\]]*\]/g, '<span class="tk">$&</span>');

  // Notes: plain superscript numbers, and one list that chapter.js can place.
  const rules = md.renderer.rules;
  rules.footnote_caption = (tokens, i) => String(tokens[i].meta.id + 1);
  rules.footnote_block_open = () => '<ol class="footnotes">\n';
  rules.footnote_block_close = () => "</ol>\n";
  rules.footnote_anchor = (tokens, i, options, env, slf) => {
    const { id, subId } = tokens[i].meta;
    const ref = subId > 0 ? `${id + 1}:${subId}` : id + 1;
    return ` <a href="#fnref${ref}" class="footnote-backref" aria-label="Back to note ${id + 1} in the text">↩\uFE0E</a>`;
  };
  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addFilter("markdown", (text) => md.render(text ?? ""));

  // --- Images ---------------------------------------------------------------
  // src/images/photos holds web-sized copies (2000 px, no location data) of the originals.
  const picture = async (file, alt, sizes, eager = false) => {
    if (typeof alt !== "string") throw new Error(`Missing alt text for ${file}`);
    const metadata = await Image(path.join("src/images/photos", file), {
      widths: [800, 1600],
      formats: ["webp", "jpeg"],
      outputDir: "_site/img/",
      urlPath: `${pathPrefix}img/`,
    });
    return Image.generateHTML(metadata, {
      alt,
      sizes,
      loading: eager ? "eager" : "lazy",
      decoding: eager ? "sync" : "async",
      ...(eager ? { fetchpriority: "high" } : {}),
    });
  };
  eleventyConfig.addAsyncShortcode("picture", picture);

  // {{image: key}} markers in the texts, looked up in _data/markers.json.
  // Pictures named on one line sit side by side.
  const markerLine = /^(?:\{\{image:[^}]+\}\}[ \t]*)+$/gm;
  eleventyConfig.addPreprocessor("image-markers", "md", async (data, content) => {
    const rows = new Map();
    for (const [line] of content.matchAll(markerLine)) {
      const keys = [...line.matchAll(/\{\{image:\s*([^}]+?)\s*\}\}/g)].map(([, key]) => key);
      const sizes = keys.length > 1 ? "(min-width: 760px) 330px, 50vw" : "(min-width: 760px) 680px, 100vw";
      const figures = [];
      for (const key of keys) {
        const image = data.markers[key];
        if (!image) throw new Error(`No picture in _data/markers.json for {{image: ${key}}}`);
        if (!image.placedByLayout) figures.push(`<figure>${await picture(image.file, image.alt, sizes)}</figure>`);
      }
      rows.set(line, figures.length ? `<div class="image-row">${figures.join("")}</div>` : "");
    }
    return content.replace(markerLine, (line) => rows.get(line));
  });

  // --- Sections, in booklet order -------------------------------------------
  const isPublished = (item) => item.data.published !== false;
  eleventyConfig.addCollection("sections", (api) =>
    api
      .getFilteredByGlob("src/content/*.md")
      .filter(isPublished)
      .sort((a, b) => (a.data.order ?? 999) - (b.data.order ?? 999)) // colophon has no number: last
  );
  eleventyConfig.addFilter("ofKind", (items, kind) => items.filter((i) => i.data.kind === kind));
  eleventyConfig.addFilter("modulesBetween", (items, from, to) =>
    items.filter((i) => i.data.module_number >= from && i.data.module_number <= to)
  );

  // The sections before and after a page, across modules and contributions.
  eleventyConfig.addFilter("neighbours", (items, url) => {
    const at = items.findIndex((i) => i.url === url);
    return { previous: items[at - 1], next: items[at + 1] };
  });
  eleventyConfig.addFilter("named", (people, name) => people.find((p) => p.name === name));

  // Always add the path prefix. Eleventy's own filter skips it for Module 5,
  // because /intelligent-terrain/ looks like the repository's prefix.
  eleventyConfig.addFilter("url", (url) =>
    url.startsWith("/") ? path.posix.join(pathPrefix, url) : url
  );

  // Funder logos: in the footer, and where the Colophon says {{funder-logos}}.
  const logos = (funders) =>
    `<div class="funder-logos">${funders
      .map((f) => `<img src="${path.posix.join(pathPrefix, f.logo)}" alt="${f.alt}" width="${f.width}" height="${f.height}">`)
      .join("")}</div>`;
  eleventyConfig.addFilter("logos", logos);
  eleventyConfig.addFilter("withFunderLogos", (html, funders) =>
    html.replace("<p>{{funder-logos}}</p>", () => logos(funders))
  );

  // Jerrold's page: his text set in parts, with the layered video frames.
  eleventyConfig.addNunjucksAsyncFilter("toLiveFreely", (html, setup, callback) => {
    const frames = async (files) =>
      (await Promise.all(files.map((file) => picture(file, "", "(min-width: 760px) 800px, 100vw")))).join("\n");
    renderToLiveFreely(html, setup, frames).then((result) => callback(null, result), callback);
  });

  // Splits a text into body, notes and bibliography; adds margin notes and figures.
  eleventyConfig.addNunjucksAsyncFilter("chapter", (html, figures, callback) => {
    buildChapter(html, figures, picture).then((parts) => callback(null, parts), callback);
  });

  // --- Self-hosted fonts ----------------------------------------------------
  // Copies only the files we use and writes fonts.css from Fontsource's own
  // stylesheets, so each file keeps its correct unicode-range.
  eleventyConfig.on("eleventy.after", ({ directories }) => {
    const out = path.join(directories.output, "assets/fonts");
    fs.mkdirSync(out, { recursive: true });
    let css = "";
    for (const [slug, weights, subsets] of FONTS) {
      const base = `node_modules/@fontsource/${slug}`;
      for (const weight of weights) {
        for (const suffix of ["", "-italic"]) {
          const source = fs.readFileSync(`${base}/${weight}${suffix}.css`, "utf8");
          for (const [block] of source.matchAll(/@font-face\s*\{[^}]*\}/g)) {
            const file = block.match(/files\/([\w-]+\.woff2)/)?.[1];
            if (!file || !subsets.some((s) => file.startsWith(`${slug}-${s}-${weight}-`))) continue;
            fs.copyFileSync(`${base}/files/${file}`, path.join(out, file));
            css += block.replace(/src:[^;}]*;?/, `src: url("fonts/${file}") format("woff2");`) + "\n";
          }
        }
      }
    }
    if (!css) throw new Error("No font files matched; check the @fontsource packages.");
    fs.writeFileSync(path.join(directories.output, "assets/fonts.css"), css);
  });

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });

  return {
    pathPrefix,
    // The texts contain {braces}; don't treat them as template code.
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
    dir: { input: "src", output: "_site" },
  };
}
