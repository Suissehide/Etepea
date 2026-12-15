import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import App from "./App";
import {
  CONTACT_EMAIL,
  CONTENT,
  isContent,
  type Lang,
  LINKEDIN_URL,
  NOINDEX,
  PAGES,
  type Page,
  pageDescription,
  pageLangs,
  pagePath,
  pageTitle,
  SITE_URL,
} from "./content";
import { type ContentId, contentPage } from "./pages";

const esc = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");

const url = (lang: Lang, page: Page) => SITE_URL + pagePath(lang, page);

// Texte brut d'un passage enrichi (**gras**, [lien](url)).
const plain = (text: string) =>
  text.replaceAll("**", "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: "Etepea",
  url: SITE_URL,
  logo: `${SITE_URL}/favicon.svg`,
  email: CONTACT_EMAIL,
  ...(LINKEDIN_URL ? { sameAs: [LINKEDIN_URL] } : {}),
};

const trail = (id: ContentId): ContentId[] => {
  const parent = contentPage(id).parent as ContentId | undefined;
  return parent ? [...trail(parent), id] : [id];
};

// Données structurées de chaque page : organisation et logiciel sur l'accueil,
// fil d'Ariane, FAQ et article sur les pages de contenu.
const graph = (lang: Lang, page: Page): object[] => {
  if (page === "home") {
    return [
      ORGANIZATION,
      {
        "@type": "SoftwareApplication",
        name: "Etepea",
        applicationCategory: "BusinessApplication",
        applicationSubCategory:
          "Logiciel de gestion de l'éducation thérapeutique",
        operatingSystem: "Web",
        url: url(lang, "home"),
        inLanguage: lang,
        description: CONTENT[lang].meta.description,
        publisher: { "@id": ORGANIZATION["@id"] },
      },
    ];
  }
  if (!isContent(page)) {
    return [];
  }
  const p = contentPage(page);
  const nodes: object[] = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: CONTENT.fr.article.home, item: url("fr", "home") },
        ...trail(page).map((step) => ({
          name: contentPage(step).label,
          item: url("fr", step),
        })),
      ].map((entry, i) => ({ "@type": "ListItem", position: i + 1, ...entry })),
    },
  ];
  if (p.faq) {
    nodes.push({
      "@type": "FAQPage",
      mainEntity: p.faq.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: plain(answer) },
      })),
    });
  }
  if (p.kind === "article") {
    nodes.push(ORGANIZATION, {
      "@type": "Article",
      headline: p.h1,
      description: p.description,
      inLanguage: "fr",
      datePublished: p.published,
      dateModified: p.updated ?? p.published,
      image: `${SITE_URL}/og.png`,
      mainEntityOfPage: url("fr", page),
      author: { "@id": ORGANIZATION["@id"] },
      publisher: { "@id": ORGANIZATION["@id"] },
    });
  }
  return nodes;
};

const head = (lang: Lang, page: Page) => {
  const title = esc(pageTitle(lang, page));
  const description = esc(pageDescription(lang, page));
  const langs = pageLangs(page);
  const nodes = graph(lang, page);
  const article = isContent(page) ? contentPage(page) : undefined;
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    ...(NOINDEX.includes(page)
      ? [`<meta name="robots" content="noindex, follow" />`]
      : []),
    `<link rel="canonical" href="${url(lang, page)}" />`,
    ...(langs.length > 1
      ? [
          ...langs.map(
            (l) =>
              `<link rel="alternate" hreflang="${l}" href="${url(l, page)}" />`,
          ),
          `<link rel="alternate" hreflang="x-default" href="${url("fr", page)}" />`,
        ]
      : []),
    `<meta property="og:type" content="${article?.kind === "article" ? "article" : "website"}" />`,
    `<meta property="og:site_name" content="Etepea" />`,
    `<meta property="og:locale" content="${lang === "fr" ? "fr_FR" : "en_GB"}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url(lang, page)}" />`,
    `<meta property="og:image" content="${SITE_URL}/og.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    ...(article?.published
      ? [
          `<meta property="article:published_time" content="${article.published}" />`,
          `<meta property="article:modified_time" content="${article.updated ?? article.published}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...(nodes.length
      ? [
          `<script type="application/ld+json">${JSON.stringify({
            "@context": "https://schema.org",
            "@graph": nodes,
          }).replaceAll("<", "\\u003c")}</script>`,
        ]
      : []),
  ].join("\n    ");
};

// Date de dernière modification pour le sitemap : celle de l'article, sinon le jour du build.
const lastmod = (page: Page) =>
  (isContent(page) && contentPage(page).updated) ||
  new Date().toISOString().slice(0, 10);

export const routes = PAGES.flatMap((page) =>
  pageLangs(page).map((lang) => ({
    lang,
    path: pagePath(lang, page),
    url: url(lang, page),
    indexed: !NOINDEX.includes(page),
    lastmod: lastmod(page),
    head: head(lang, page),
    html: renderToString(
      <StrictMode>
        <App lang={lang} page={page} />
      </StrictMode>,
    ),
  })),
);

export { SITE_URL };
