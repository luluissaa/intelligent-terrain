// Turns one rendered text into the parts a chapter page needs.
// Works on markup only: no words are added, removed or reordered within the text.

const NOTES_HEADING = /<h2>(Notes|References)<\/h2>/;
const BIBLIOGRAPHY_HEADING = "<h2>Bibliography</h2>";
const WORDS_PER_MINUTE = 170; // gives "about 10 minutes" for Ferality, as in the mockup

const textOnly = (html) => html.replace(/<[^>]+>/g, " ");

function splitSections(html) {
  let rest = html;
  let notes = "";
  const footnotes = rest.match(/<ol class="footnotes">[\s\S]*<\/ol>\s*$/);
  if (footnotes) {
    notes = footnotes[0];
    rest = rest.slice(0, footnotes.index);
  }
  const [beforeBibliography, bibliography = ""] = rest.split(BIBLIOGRAPHY_HEADING);
  const [body, notesHeading = "Notes", stray = ""] = beforeBibliography.split(NOTES_HEADING);
  if (textOnly(stray).trim()) throw new Error("Unexpected text between Notes and Bibliography.");
  return { body: body.replace(/<hr>\s*$/, ""), notes, notesHeading, bibliography };
}

// Margin copies leave out web addresses; the full note, with links, is in the notes list.
function marginTexts(notes) {
  const texts = new Map();
  for (const [, number, item] of notes.matchAll(/<li id="fn(\d+)"[^>]*>([\s\S]*?)<\/li>/g)) {
    texts.set(
      number,
      item
        .replace(/\s*<a [^>]*class="footnote-backref"[\s\S]*?<\/a>/g, "")
        .replace(/,?\s*<a href="http[^>]*>[\s\S]*?<\/a>/g, "")
        .replace(/<\/p>\s*<p>/g, " ")
        .replace(/<\/?p>/g, "")
        .trim()
    );
  }
  return texts;
}

const sidenote = (number, texts, extra = "") =>
  `<span class="sidenote${extra}" data-note="${number}" aria-hidden="true"><span class="sidenote-number">${number}</span> ${texts.get(number)}</span>`;

const REF = /<sup class="footnote-ref"><a href="#fn(\d+)"[^>]*>[\s\S]*?<\/a><\/sup>/g;

const addSidenotes = (html, texts, extra) =>
  html.replace(REF, (ref, number) => ref + sidenote(number, texts, extra));

function styleQuotes(html) {
  return html
    // An opening quotation is the chapter's epigraph.
    .replace(/^\s*<blockquote>/, '<blockquote class="epigraph">')
    .replace(/<br>\n(— [\s\S]*?)<\/p>\s*<\/blockquote>/g, '<span class="attribution">$1</span></p>\n</blockquote>')
    .replace(/<hr>/g, '<p class="asterism" aria-hidden="true">*</p>');
}

function paragraphStarting(html, start) {
  const at = html.indexOf(`<p>${start}`);
  if (at === -1) throw new Error(`Figure position not found in text: "${start}"`);
  return at;
}

async function addFigures(html, figures, texts, renderImage) {
  const render = async ({ file, alt, credit }, caption, sizes) =>
    `<figure>${file ? await renderImage(file, alt, sizes) : `<div class="picture-tk"><span class="tk">[Image TK]</span> ${alt}</div>`}` +
    (caption ? `<figcaption>${caption}${credit ? `<span class="credit">${credit}</span>` : ""}</figcaption>` : "") + "</figure>";

  // Captions already in the text: consecutive ones become a grid.
  const fromText = figures.filter((f) => f.captionFrom);
  if (fromText.length) {
    let start, end;
    const items = [];
    let margin = "";
    for (const figure of fromText) {
      const at = paragraphStarting(html, figure.captionFrom);
      if (end !== undefined && html.slice(end, at).trim()) throw new Error("Captioned figures must be consecutive.");
      start ??= at;
      end = html.indexOf("</p>", at) + 4;
      const caption = html.slice(at + 3, end - 4);
      for (const [, number] of caption.matchAll(REF)) margin += sidenote(number, texts, " wide-only");
      items.push(await render(figure, addSidenotes(caption, texts, " narrow-only"), "(min-width: 700px) 330px, 100vw"));
    }
    html = `${html.slice(0, start)}${margin}<div class="figure-grid">${items.join("\n")}</div>${html.slice(end)}`;
  }

  for (const figure of figures.filter((f) => f.before)) {
    const at = paragraphStarting(html, figure.before);
    html = html.slice(0, at) + (await render(figure, figure.caption, "(min-width: 760px) 680px, 100vw")) + "\n" + html.slice(at);
  }
  return html;
}

// Gives headings an id, so a page can list its sections.
function addHeadingIds(html) {
  const sections = [];
  const body = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, title) => {
    const id = textOnly(title).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    sections.push({ id, title });
    return `<h2 id="${id}">${title}</h2>`;
  });
  return { body, sections };
}

export async function buildChapter(html, figures = [], renderImage) {
  const { body, notes, notesHeading, bibliography } = splitSections(html);
  const texts = marginTexts(notes);
  const words = textOnly(body.replace(REF, "")).split(/\s+/).filter(Boolean).length;

  // Figures first: captions taken from the text get their own kind of side note.
  const marked = await addFigures(styleQuotes(body), figures, texts, renderImage);
  const withNotes = marked.replace(REF, (ref, number, offset) =>
    marked.startsWith('<span class="sidenote', offset + ref.length) ? ref : ref + sidenote(number, texts)
  );
  return { ...addHeadingIds(withNotes), notes, notesHeading, bibliography, minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) };
}
