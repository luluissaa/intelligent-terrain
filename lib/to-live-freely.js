// Sets Jerrold McGrath's text in the parts drawn in the mockup.
// Every paragraph is moved whole and in order; if the text stops matching
// this outline, the build fails instead of dropping or misplacing a line.

const plain = (block) => block.replace(/<[^>]+>/g, "").replace(/&gt;/g, ">").trim();
const inner = (block) => block.replace(/^<p>|<\/p>$/g, "");

function splitText(html) {
  const pattern = /<ul>[\s\S]*?<\/ul>|<p>[\s\S]*?<\/p>/g;
  if (html.replace(pattern, "").trim()) throw new Error("To Live Freely: unexpected markup in the text.");
  const blocks = html.match(pattern);
  let position = 0;

  const until = (start) => {
    const from = position;
    while (position < blocks.length && !plain(blocks[position]).startsWith(start)) position++;
    if (position === blocks.length) throw new Error(`To Live Freely: could not find "${start}".`);
    if (position === from) throw new Error(`To Live Freely: nothing before "${start}".`);
    return blocks.slice(from, position);
  };
  const one = (test, name) => {
    const block = blocks[position++];
    if (!block || !test(plain(block))) throw new Error(`To Live Freely: expected ${name}.`);
    return inner(block);
  };
  const asides = (list) =>
    list.map((b) => (/^\{.*\}$/.test(plain(b)) ? b.replace("<p>", '<p class="aside">') : b)).join("\n");

  const opening = asides(until("I am the kind of guy"));
  const interlude = until("00:").join("\n");

  const subtitles = [];
  while (/^\d\d:\d\d:\d\d,\d+ --> /.test(plain(blocks[position]))) {
    const time = inner(blocks[position++]);
    subtitles.push({ time, line: inner(blocks[position++]) });
  }

  const beforeHiss = until("tchtch").join("\n");
  const hiss = one((t) => /^(tch)+$/.test(t), "the hiss");
  const afterHiss = one((t) => t.startsWith("But louder"), '"But louder and angrier."');
  const voice = asides(until("Today is the day"));
  const today = until("Literary and Cultural Studies").join("\n");
  const research = until("Note:").join("\n");
  const note = until("I left an ocean").join("\n");
  const poem = until("Summary").join("\n");
  const summary = until("To live freely").join("\n");
  const closing = [1, 2].map(() => one((t) => t.startsWith("To live freely"), "the closing line"));
  if (position !== blocks.length) throw new Error("To Live Freely: text continues after the closing lines.");

  return { opening, interlude, subtitles, beforeHiss, hiss, afterHiss, voice, today, research, note, poem, summary, closing };
}

export async function renderToLiveFreely(html, setup, renderPictures) {
  const t = splitText(html);
  const rows = t.subtitles.map((s) => `<p><span class="time">${s.time}</span> <span class="line">${s.line}</span></p>`);
  return `
<div class="lines">${t.opening}</div>
<div class="lines interlude">${t.interlude}</div>

<figure class="film" aria-label="Subtitles from the video">
  <div class="ghost" role="img" aria-label="${setup.framesAlt}">
    ${await renderPictures(setup.frames)}
    <div class="lenticular">${await renderPictures([setup.lenticular])}</div>
  </div>
  <div class="subtitles">${rows.join("\n")}</div>
  <figcaption>${setup.framesCaption}</figcaption>
</figure>

<div class="lines">${t.beforeHiss}</div>

<section class="hiss" aria-label="tch, repeated">
  <p class="hiss-sound"><mark>${t.hiss}</mark></p>
  <p class="hiss-after">${t.afterHiss}</p>
</section>

<div class="lines voice">${t.voice}</div>
<div class="lines verse today">${t.today}</div>
<section class="research" aria-label="Research notes">${t.research}</section>
<div class="lines">${t.note}</div>
<div class="lines verse poem">${t.poem}</div>
<div class="lines summary">${t.summary}</div>
<div class="closing">${t.closing.map((line) => `<p>${line}</p>`).join("")}</div>`;
}
