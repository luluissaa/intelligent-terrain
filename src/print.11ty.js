import { buildChapter } from "../lib/chapter.js";
import { renderToLiveFreely } from "../lib/to-live-freely.js";

// The whole reader on one page, for printing or saving as a PDF.
// Running heads and page numbers use the browser's own @page support (Chrome and Edge).

export const data = {
  layout: "layouts/base.njk",
  title: "Printable PDF",
  permalink: "/print/",
  noindex: true,
  eleventyImport: { collections: ["sections"] },
};

const cssString = (text) => `"${text.replace(/["\\]/g, "\\$&")}"`;

// Chapters share one page here, so ids must be unique and headings go one level down.
const nest = (html, slug) =>
  html
    .replace(/<(\/?)h3\b/g, "<$1h4")
    .replace(/<(\/?)h2\b/g, "<$1h3")
    .replace(/\bid="([^"]+)"/g, `id="${slug}--$1"`)
    .replace(/\bhref="#([^"]+)"/g, `href="#${slug}--$1"`);

export async function render({ collections, site, contributors, contributions, figures, funders }) {
  const image = (file, alt) => this.picture(file, alt, "800px", true);
  const images = async (files) => (await Promise.all(files.map((file) => image(file, "")))).join("\n");
  const sections = collections.sections;

  const heading = (d) => `${d.module_number ? `${d.module_number}. ` : ""}${d.title}`;

  const renderSection = async (item) => {
    const d = item.data;
    const setup = contributions[d.slug] ?? {};
    const isContribution = d.kind === "contribution";
    const parts = [];

    if (setup.hero) {
      parts.push(`<figure class="book-hero">${await image(setup.hero.file, setup.hero.alt)}<figcaption>${setup.hero.caption}</figcaption></figure>`);
    }
    if (d.summary) parts.push(`<div class="lead">${this.markdown(d.summary)}</div>`);
    if (d.learning_outcome) {
      parts.push(`<div class="learning-outcome"><h2>Learning Outcome:</h2>${this.markdown(d.learning_outcome)}</div>`);
    }
    if (d.summary || d.learning_outcome) parts.push('<p class="asterism" aria-hidden="true">*</p>');

    if (setup.layout === "to-live-freely") {
      parts.push(`<div class="freely">${await renderToLiveFreely(item.content, setup, images)}</div>`);
    } else if (setup.layout === "visual") {
      const stills = await Promise.all(setup.stills.map(({ file, alt }) => image(file, alt)));
      parts.push(`<div class="stills">${stills.join("")}</div>`);
      parts.push(`<div class="stills-caption">${item.content}</div>`);
    } else {
      const chapter = await buildChapter(item.content, figures[d.slug], image);
      parts.push(`<div class="body">${this.withFunderLogos(chapter.body, funders)}</div>`);
      if (chapter.notes) parts.push(`<div class="notes"><h2>${chapter.notesHeading}</h2>${chapter.notes}</div>`);
      if (chapter.bibliography) parts.push(`<div class="bibliography"><h2>Bibliography</h2>${chapter.bibliography}</div>`);
    }

    if (isContribution) {
      const person = this.named(contributors, d.author);
      const label = setup.layout === "visual" ? "artist" : "author";
      parts.push(`<div class="bio"><h2 class="label">About the ${label}</h2><p>${person.bio.replace(/&/g, "&amp;")}</p>${person.website ? `<p>${person.website.replace("https://", "")}</p>` : ""}</div>`);
    }

    const byline = [
      d.subtitle && `<p class="contribution-subtitle">${d.subtitle}</p>`,
      d.author && `<p class="${isContribution ? "contribution-author" : "book-author"}">${d.author}</p>`,
    ];
    return `
<section class="book-section book-${d.kind} ${d.slug}" id="${d.slug}" style="page: ${d.slug}">
  <header class="book-head"><h2>${heading(d)}</h2>${byline.filter(Boolean).join("")}</header>
  ${nest(parts.join("\n"), d.slug)}
</section>`;
  };

  const chapters = await Promise.all(sections.map(renderSection));
  const runningHeads = sections
    .map(({ data: d }) => `@page ${d.slug} { @top-center { content: ${cssString(contributions[d.slug]?.runningHead && d.slug !== "rhiza" ? contributions[d.slug].runningHead : d.title)}; } }`)
    .join("\n");

  return `
<link rel="stylesheet" href="${this.url("/assets/book.css")}">
<style>
${runningHeads}
</style>
<div class="book-bar">
  <p>The whole reader, set as an A5 booklet. In the print window, choose “Save as PDF” to download it. Page numbers and running heads appear in Chrome and Edge.</p>
  <button class="button button-solid print-button" type="button" hidden>Print or save as PDF</button>
</div>
<div class="book">
  <section class="book-title">
    <h1>${site.title}</h1>
    <p class="subtitle">${site.subtitle}</p>
    <p class="book-editors">Edited by ${site.editors.join(", ")}</p>
    <p class="book-imprint">${site.credit}<br>${site.place}, ${site.year}</p>
  </section>
  <nav class="book-contents" aria-labelledby="book-contents-heading">
    <h2 id="book-contents-heading">Contents</h2>
    <ol>
      ${sections
        .map(({ data: d }) => `<li class="book-${d.kind}"><a href="#${d.slug}">${heading(d)}</a>${d.kind === "contribution" ? ` <span>by ${d.author}</span>` : ""}</li>`)
        .join("\n")}
    </ol>
  </nav>
  ${chapters.join("\n")}
</div>`;
}
