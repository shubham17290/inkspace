import "dotenv/config";
import { randomBytes } from "node:crypto";
import { PrismaClient, type BlogStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Safety: refuse to seed demo accounts in production.
if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1") {
  console.error(
    "Refusing to run demo seed in production. Set ALLOW_DEMO_SEED=1 only for a confirmed dev environment.",
  );
  process.exit(1);
}

// Dev-only demo password. Never hard-code a publicly known credential for
// production: set SEED_PASSWORD in your local .env, otherwise a random
// password is generated for this run and printed once to the console.
const seedPasswordGenerated = !process.env.SEED_PASSWORD;
const SEED_PASSWORD =
  process.env.SEED_PASSWORD ??
  randomBytes(12).toString("base64url").slice(0, 20);

const DEMO_PASSWORD = SEED_PASSWORD;

type SeedBlog = {
  title: string;
  slug: string;
  category: string;
  coverImage: string;
  status: BlogStatus;
  publishedAt: Date | null;
  author: "mira" | "elias";
  content: string;
};

const blogs: SeedBlog[] = [
  {
    title: "The Quiet Web",
    slug: "the-quiet-web",
    category: "Culture",
    coverImage: "/covers/quiet-web.svg",
    status: "PUBLISHED",
    publishedAt: new Date("2026-11-05T09:00:00.000Z"),
    author: "mira",
    content: `
      <p>There is a particular kind of silence that arrives when a page asks nothing of you. No banner sliding into view, no counter ticking upward, no small red dot promising that something urgent has happened elsewhere. Just words, a margin, and the time it takes to read them.</p>
      <p>I have been thinking about that silence lately — not as a design trend, but as a resource. The web is extraordinarily good at filling space. It is less practiced at leaving space alone.</p>
      <h2>The cost of constant arrival</h2>
      <p>Most of the internet is built around the moment of arrival. A notification lands, a feed refreshes, a recommendation appears. Each of these is a small invitation to begin again, and each one makes it slightly harder to stay with what is already in front of us.</p>
      <p>Writers know this problem intimately. A sentence needs a certain density of attention before it will reveal what it is doing. Interrupt that attention often enough and the sentence stops being an idea and becomes a sequence of words you have seen before.</p>
      <blockquote><p>A page doesn't have to be empty to be quiet. It only has to stop asking for something else.</p></blockquote>
      <h2>Quiet is a form of editorial judgment</h2>
      <p>The quiet web is not a minimal palette or a lack of features. It is a series of decisions about what to leave out. It is a homepage that trusts you to find the second story. It is an article that ends without a carousel of eleven more. It is a publication that believes the thing you came for is the thing worth giving you.</p>
      <p>This is harder than it sounds. Every element earns its place by proving it serves the reader, not by proving it can be built. The restraint is the work.</p>
      <h2>Reading as a pace</h2>
      <p>When we talk about reading on screens, we usually talk about legibility: type size, contrast, line length. All of that matters. But reading also has a pace, and pace is set by everything around the text.</p>
      <p>A quiet page says: there is no hurry here. It makes a small promise that the rest of the internet rarely makes. In return, it asks us to keep the promise ourselves — to finish the paragraph before reaching for the next tab, to let an idea settle before deciding what we think of it.</p>
      <hr />
      <p>I don't think the quiet web will ever be the loudest part of the internet. That isn't the point. The point is that it should remain possible: a corner where the writing is the main event, and the page has the good sense to get out of its way.</p>
    `,
  },
  {
    title: "A Notebook Is a Thinking Machine",
    slug: "a-notebook-is-a-thinking-machine",
    category: "Productivity",
    coverImage: "/covers/notebook.svg",
    status: "PUBLISHED",
    publishedAt: new Date("2026-10-29T09:00:00.000Z"),
    author: "mira",
    content: `
      <p>My notebooks are not archives. They are workshops. Pages are torn, arrows cross the margins, and half the sentences end in a dash because the thought was still moving when the pen caught up. This is not a failure of organization. It is what thinking looks like before it has been tidied for an audience.</p>
      <h2>The page as a place to be wrong</h2>
      <p>A notebook gives you somewhere to be wrong without consequence. You can write the bad version of an idea, cross it out, and find the better one in the space it leaves behind. On a screen, deletion is frictionless; on paper, the crossed-out line remains visible. It becomes part of the record of how you arrived.</p>
      <p>That visible record is useful. It reminds you that clarity is usually the last stage of a process, not the first. The polished paragraph was once three confused notes and a question mark.</p>
      <h2>Why paper still earns its place</h2>
      <ul>
        <li><strong>It has one affordance.</strong> A notebook cannot notify you, update itself, or suggest a related note. It can only hold what you put there.</li>
        <li><strong>It slows the hand.</strong> Writing by hand is slow enough that the mind has time to change its mind.</li>
        <li><strong>It keeps the mess.</strong> The bad drafts are still there, which makes the good ones feel less mysterious.</li>
      </ul>
      <p>None of this makes digital tools worse. It makes them different. I draft in a text editor when I know roughly what I want to say. I use a notebook when I don't — when the idea is still a shape in the fog and I need to walk around it a few times.</p>
      <blockquote><p>The notebook is not where the writing gets stored. It is where the writing gets found.</p></blockquote>
      <h2>A small ritual that works</h2>
      <p>Each morning, before opening email, I write one page. Not a journal entry, not a to-do list. A page about whatever question is currently occupying me. Sometimes it produces a paragraph worth keeping. More often it produces a clearer sense of what I actually don't know yet.</p>
      <p>That is enough. A thinking machine doesn't need to output answers. It needs to give the next thought somewhere to land.</p>
    `,
  },
  {
    title: "The Sentences We Keep",
    slug: "the-sentences-we-keep",
    category: "Writing",
    coverImage: "/covers/sentences.svg",
    status: "PUBLISHED",
    publishedAt: new Date("2026-10-21T09:00:00.000Z"),
    author: "mira",
    content: `
      <p>I keep a file of sentences I wish I had written. It is not a collection of famous lines, mostly. It is a collection of small effects: a sentence that turns at the last possible moment, a sentence that makes a plain fact feel inevitable, a sentence that ends before you expect it to.</p>
      <h2>What a good sentence does</h2>
      <p>A good sentence does two things at once. It carries information, and it carries the reader. The first is a matter of clarity. The second is a matter of rhythm — the order of clauses, the placement of a pause, the decision to let the verb arrive late or early.</p>
      <p>When a sentence works, we tend to say it sounds right. That is not a mystical judgment. It means the sentence has matched its shape to its thought. The reader's attention moves through it without catching on a corner that shouldn't be there.</p>
      <h3>Three things to listen for</h3>
      <ol>
        <li><strong>The end.</strong> The last word carries more weight than any other. Put the idea there, not the qualifier.</li>
        <li><strong>The breath.</strong> Read the sentence aloud. If you run out of air before the point arrives, the sentence is doing too much.</li>
        <li><strong>The interruption.</strong> Every comma is a small request to slow down. Only ask when slowing down helps.</li>
      </ol>
      <blockquote><p>Style is not decoration added to a thought. It is the thought's most exact shape.</p></blockquote>
      <h2>The discipline of the plain sentence</h2>
      <p>Writers are often drawn to sentences that announce themselves. You can feel the effort in them, the small pleasure of a clever turn. But the sentences I return to are usually quieter. They do the work without asking to be admired for it.</p>
      <p>This is why editing is mostly subtraction. The first draft is a place to try everything. The second is a place to notice which sentence was already doing the job, and to remove the one standing next to it, explaining.</p>
      <h2>Keep what teaches you</h2>
      <p>The point of a sentence collection is not to imitate. It is to learn what is possible. A sentence you love is evidence that a certain move can be made. The move is not yours until you have found a thought that needs it.</p>
      <p>So keep the sentences. Read them when your own prose feels flat. Then close the file and write something that belongs only to you.</p>
    `,
  },
  {
    title: "Reading as a Form of Attention",
    slug: "reading-as-a-form-of-attention",
    category: "Culture",
    coverImage: "/covers/reading.svg",
    status: "PUBLISHED",
    publishedAt: new Date("2026-10-12T09:00:00.000Z"),
    author: "elias",
    content: `
      <p>We often describe reading as an activity of the mind: comprehension, interpretation, memory. But reading is also physical. It is the weight of a book in the hand, the shift of the eyes across a line, the small pause when a sentence asks us to stay.</p>
      <h2>Attention is not a mood</h2>
      <p>We talk about attention as though it were a mood that descends on us — something we are either in or out of. In practice it behaves more like a muscle. It responds to routine, environment, and the amount of friction we place between ourselves and the thing we want to attend to.</p>
      <p>A phone on the desk is friction. A browser with seventeen tabs is friction. A book with a bookmark in it is a small invitation to continue. The environment is not separate from the reading. It is part of it.</p>
      <blockquote><p>To read well is to allow another person's sequence of thought to become, for a while, your own.</p></blockquote>
      <h2>The page as a shared pace</h2>
      <p>Text on paper moves at the pace you give it. There is no autoplay, no infinite scroll, no recommendation waiting at the bottom. The page ends, and the ending is a real ending. You have to decide what to do next.</p>
      <p>That decision is part of the reading. It gives you a moment to notice what the piece did to you, rather than being carried immediately into the next one.</p>
      <h2>A practice, not a performance</h2>
      <p>I have stopped trying to read more. The number of books finished in a year is a poor measure of anything worth measuring. What I want instead is to read with less splitting of attention: to give one piece the same sustained presence I would give a friend who is telling me something important.</p>
      <p>This is not nostalgia for paper. It is a preference for a certain quality of attention, wherever it can be found. A well-made page can offer it. So can a quiet room, a long train ride, or an hour that nobody else has claimed.</p>
    `,
  },
  {
    title: "The Tools We Actually Need",
    slug: "the-tools-we-actually-need",
    category: "Technology",
    coverImage: "/covers/tools.svg",
    status: "PUBLISHED",
    publishedAt: new Date("2026-09-30T09:00:00.000Z"),
    author: "elias",
    content: `
      <p>Every few months I find myself rebuilding my writing setup. A new editor, a new note-taking app, a new system for organizing the systems. The work of choosing the tool can feel almost exactly like the work of making something with it. It isn't.</p>
      <h2>The cost of a new tool</h2>
      <p>A tool is not just software. It is a set of habits waiting to be learned. Every new app asks you to remember where things live, which gesture does what, and how its author thought the world should be arranged. That cost is paid in the currency of attention, and it is easy to underestimate.</p>
      <p>The tools I return to are rarely the most capable. They are the ones whose behavior I have stopped noticing. The keyboard goes down, the thought arrives on the page, and the software does not ask me to admire it in between.</p>
      <blockquote><p>A good tool disappears. A great tool leaves your work more visible than itself.</p></blockquote>
      <h2>What to keep</h2>
      <ul>
        <li><strong>One place to write.</strong> Fragmentation is the enemy of momentum. Choose a home for finished thoughts and return to it.</li>
        <li><strong>One way to find things.</strong> Search is worth more than an elaborate folder hierarchy you will stop maintaining.</li>
        <li><strong>One unnecessary feature you actually use.</strong> Utility is personal. The test is not whether a feature is impressive, but whether it removes a step you used to dread.</li>
      </ul>
      <h2>The discipline of staying</h2>
      <p>The hardest tool decision is often not which one to adopt but which one to keep using when something new arrives. Staying still is a form of technical judgment. It says that the problem I care about is my writing, not my workflow.</p>
      <p>I have a note pinned above my desk that reads: <em>the tool is not the work</em>. I wrote it after a weekend spent migrating notes between two apps that did, in the end, almost the same thing. The weekend had felt productive. It was not.</p>
    `,
  },
  {
    title: "Making Things That Last",
    slug: "making-things-that-last",
    category: "Design",
    coverImage: "/covers/making.svg",
    status: "PUBLISHED",
    publishedAt: new Date("2026-09-18T09:00:00.000Z"),
    author: "mira",
    content: `
      <p>There is a particular satisfaction in a well-made object that has no ambition beyond being useful. A wooden spoon worn smooth at the handle. A chair that has outlived three apartments. A website that still loads quickly ten years after it was built.</p>
      <h2>Durability is a design decision</h2>
      <p>We tend to think of durability as a property of materials. In software, it is a property of choices. The page that still works is the page that was built from things that did not need replacing every season: plain HTML, meaningful links, images with sensible sizes, text that can be read without being rescued by the latest framework.</p>
      <p>This is not an argument against new tools. It is an argument for knowing which parts of the work should be permanent and which parts are scaffolding. The scaffolding can change. The shelf should hold.</p>
      <blockquote><p>Make the thing that will still make sense when the trend has moved on.</p></blockquote>
      <h2>The user is not the demo</h2>
      <p>Products that last tend to be built for people who are not paying attention to the product. They work on a slow connection, with a cracked screen, after a long day. They respect the fact that no one has read the documentation and no one is going to.</p>
      <p>That is a humbler standard than delight. It is also a more durable one. Delight is a moment. Usefulness is a relationship.</p>
      <h3>A small checklist</h3>
      <ul>
        <li>Can the essential task be completed in one obvious path?</li>
        <li>Does the page still make sense with images turned off?</li>
        <li>Will the structure survive a redesign?</li>
        <li>Is the copy honest about what the thing does?</li>
      </ul>
      <p>None of these questions appear in a launch announcement. They show up years later, when someone returns to the thing you made and finds that it still works.</p>
    `,
  },
  {
    title: "On Editing Your Own Work",
    slug: "on-editing-your-own-work",
    category: "Writing",
    coverImage: "/covers/editing.svg",
    status: "DRAFT",
    publishedAt: null,
    author: "mira",
    content: `
      <p>The first draft is a conversation with yourself. The second draft is a conversation with a reader who is not in the room. The difficulty is that the reader keeps changing places with you.</p>
      <h2>Reading it cold</h2>
      <p>The most useful editing trick I know is time. Put the draft away long enough to forget what you meant, and the page becomes a fairly honest record of what you actually said. The gaps are no longer invisible. You can see where you expected the reader to make a leap you had not earned.</p>
      <blockquote><p>Editing is not making the writing better. It is making the meaning harder to miss.</p></blockquote>
      <p>This draft is still being worked on. The section on reading aloud needs another pass, and the ending is doing that thing where it explains itself twice.</p>
    `,
  },
  {
    title: "Designing for Attention",
    slug: "designing-for-attention",
    category: "Design",
    coverImage: "/covers/attention.svg",
    status: "DRAFT",
    publishedAt: null,
    author: "mira",
    content: `
      <p>There is a difference between designing something people look at and designing something people can stay with. The first is a matter of composition. The second is a matter of pace.</p>
      <p>This piece is still a set of notes: a hierarchy that gives the eye somewhere to rest, a type scale that does not shout, and a rule about how much can happen on the page at once. I want to write about the ethics of the interrupt — when it is useful to break a reader's attention, and when the break is only there to serve the interface.</p>
    `,
  },
];

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const mira = await prisma.user.upsert({
    where: { email: "demo@inkspace.blog" },
    update: { name: "Mira Voss", passwordHash },
    create: {
      name: "Mira Voss",
      email: "demo@inkspace.blog",
      passwordHash,
    },
  });

  const elias = await prisma.user.upsert({
    where: { email: "elias@inkspace.blog" },
    update: { name: "Elias Hart", passwordHash },
    create: {
      name: "Elias Hart",
      email: "elias@inkspace.blog",
      passwordHash,
    },
  });

  const authors = { mira, elias };

  for (const blog of blogs) {
    await prisma.blog.upsert({
      where: { slug: blog.slug },
      update: {
        title: blog.title,
        content: blog.content.trim(),
        coverImage: blog.coverImage,
        category: blog.category,
        status: blog.status,
        publishedAt: blog.publishedAt,
        authorId: authors[blog.author].id,
      },
      create: {
        title: blog.title,
        slug: blog.slug,
        content: blog.content.trim(),
        coverImage: blog.coverImage,
        category: blog.category,
        status: blog.status,
        publishedAt: blog.publishedAt,
        authorId: authors[blog.author].id,
      },
    });
  }

  const published = blogs.filter((blog) => blog.status === "PUBLISHED").length;
  const drafts = blogs.length - published;

  console.log(
    `Seeded ${blogs.length} stories (${published} published, ${drafts} drafts) for ${Object.keys(authors).length} authors.`,
  );
  console.log(
    `Demo / local login: demo@inkspace.blog / ${DEMO_PASSWORD}${seedPasswordGenerated ? " (generated for this run — set SEED_PASSWORD to fix it)" : ""}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
