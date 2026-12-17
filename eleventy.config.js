// Formats a date consistently regardless of the build machine's timezone.
// Post dates come from the `YYYY-MM-DD-` filename prefix, i.e. UTC midnight.
const formatDate = (date, options) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(date);

// A post's medium is its first category, lowercased for use in URLs.
const mediumOf = (post) => post.data.categories[0].toLowerCase();

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("static");
  eleventyConfig.addPassthroughCopy("favicon");
  eleventyConfig.addPassthroughCopy("CNAME");

  // "November 05, 2024" — matches the previous Jekyll `%B %d, %Y` format.
  eleventyConfig.addFilter("postDate", (date) =>
    formatDate(date, { month: "long", day: "2-digit", year: "numeric" }),
  );

  // "Nov 5, 2024" — matches AngularJS's default `date` filter on the cards.
  eleventyConfig.addFilter("cardDate", (date) =>
    formatDate(date, { month: "short", day: "numeric", year: "numeric" }),
  );

  eleventyConfig.addFilter("related", (posts, url, category) =>
    posts.filter((p) => p.url !== url && p.data.categories[0] === category).reverse(),
  );

  // Fenced blocks for writing verse and plays as plain text. Inline markdown and
  // HTML work inside both; see "Verse" and "Plays" in the README.
  eleventyConfig.amendLibrary("md", (md) => {
    const fence = md.renderer.rules.fence;
    const chunksOf = (text) => text.trim().split(/\n\s*\n/);

    // One verse line per line, with blank lines between stanzas.
    const renderVerse = (text, inline) => {
      const stanzas = chunksOf(text).map((stanza) => {
        const lines = stanza.split("\n").map((line) => `<p>${inline(line)}</p>`);
        return `<div class="stanza">\n${lines.join("\n")}\n</div>`;
      });
      return `<div class="verse">\n${stanzas.join("\n")}\n</div>\n`;
    };

    // Blank lines between speeches. A speech is the speaker's name, then their
    // lines. A [bracketed] line is a stage direction, on its own or mid-speech;
    // one that opens the block is centered.
    const renderPlay = (text, inline) => {
      const directionIn = (line) => line.match(/^\s*\[(.*)\]\s*$/)?.[1];
      const renderDirection = (direction, modifier = "") =>
        `<p class="stage-direction${modifier}">${inline(direction)}</p>\n`;

      const parts = chunksOf(text).map((chunk, i) => {
        const [first, ...lines] = chunk.split("\n");
        const direction = directionIn(first);

        if (direction !== undefined && !lines.length) {
          return renderDirection(direction, i === 0 ? " opening" : "");
        }
        if (direction !== undefined || !lines.length) {
          throw new Error(`Play block: expected a speaker's name, then their lines, at "${first}"`);
        }

        let speech = `<p class="speaker">${inline(first)}</p>\n`;
        let verse = [];
        const flush = () => {
          if (verse.length) speech += renderVerse(verse.join("\n"), inline);
          verse = [];
        };
        for (const line of lines) {
          const aside = directionIn(line);
          if (aside === undefined) {
            verse.push(line);
          } else {
            flush();
            speech += renderDirection(aside);
          }
        }
        flush();
        return `<div class="speech">\n${speech}</div>\n`;
      });
      return `<div class="play">\n${parts.join("")}</div>\n`;
    };

    const blocks = { verse: renderVerse, play: renderPlay };

    md.renderer.rules.fence = (tokens, idx, options, env, self) => {
      const { info, content } = tokens[idx];
      const render = blocks[info.trim()];
      if (!render) return fence(tokens, idx, options, env, self);
      return render(content, (text) => md.renderInline(text.trim(), env));
    };
  });

  // Used by _layouts/sectioned.html: folds each `## Heading` and what follows it
  // into a <details>. Anything before the first heading stays visible as an intro.
  eleventyConfig.addFilter("sections", (html) => {
    const slugify = eleventyConfig.getFilter("slugify");
    const start = html.search(/<h2[\s>]/);
    if (start === -1) return html;

    const intro = html.slice(0, start);
    const sections = html.slice(start).split(/(?=<h2[\s>])/);
    const used = new Set();
    const openAll = '<button type="button" class="sections-toggle js-only">Open all sections</button>';

    // The post title is already an <h2>, so headings move down one level.
    const demote = (s) => s.replace(/(<\/?h)([2-5])(?=[\s>])/g, (_, tag, n) => tag + (Number(n) + 1));

    const rendered = sections.map((section) => {
      const end = section.indexOf("</h2>") + "</h2>".length;
      const heading = section.slice(0, end);

      const slug = slugify(heading.replace(/<[^>]+>|&#?\w+;/g, "")) || "section";
      let id = slug;
      for (let n = 2; used.has(id); n++) id = `${slug}-${n}`;
      used.add(id);

      return `<details class="section" id="${id}">
<summary>${demote(heading)}</summary>
<div class="section-body">${demote(section.slice(end))}</div>
</details>`;
    });

    return [intro, openAll, ...rendered].join("\n");
  });

  // One entry per browse page: every medium (plus "all") in both sort orders.
  // Replaces the Firestore query the AngularJS front end used to run per visit.
  eleventyConfig.addCollection("browse", (api) => {
    const posts = api.getFilteredByTag("post");
    const media = [...new Set(posts.map(mediumOf))].sort();

    return [null, ...media].flatMap((medium) => {
      const scoped = medium ? posts.filter((p) => mediumOf(p) === medium) : posts;

      return ["desc", "asc"].map((order) => {
        const sorted = [...scoped].sort((a, b) =>
          order === "desc" ? b.date - a.date : a.date - b.date,
        );

        return {
          medium,
          media,
          order,
          base: medium ? `/${medium}/` : "/",
          path: `${medium ? medium + "/" : ""}${order === "asc" ? "older/" : ""}index.html`,
          posts: sorted,
        };
      });
    });
  });

  return {
    dir: {
      input: ".",
      includes: "_includes",
      layouts: "_layouts",
      output: "_site",
    },
    markdownTemplateEngine: false,
    htmlTemplateEngine: "liquid",
  };
}
