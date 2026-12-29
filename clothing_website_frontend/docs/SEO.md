# Being found: search results and shared links

Everything here is made from the shop's own data, so a new shop gets it without code ([ADR 0032](../decisions/0032-found-faster-and-first.md)).

## Before the site goes public

1. **Set the store's `demo` to `false`.** While it is `true`, every page tells Google to stay away, on purpose: its photos are stand-ins.
2. **Use the real domain** as the store's host. Every link Google sees is built from it.
3. **Replace the stand-in photos**, above all the shoes, which show other brands' marks.
4. Add the site to [Google Search Console](https://search.google.com/search-console) and give it `https://<your-domain>/sitemap.xml`.
5. Claim the shop on Google Maps with the same name, address and hours as the Visit page.

## What each page says

| Page | Title | Description | Share photo | Structured data |
|---|---|---|---|---|
| Home | Closet Nepal · Clothes shop in Lalitpur | your cover line, or what you sell and where | the store's `heroPiece` | site, shop, address, hours |
| Collection | Sports shoes · Closet Nepal | your text, how many pieces, from what price | its photo, or its first piece | list of pieces, breadcrumbs |
| Piece | Royal high-top · Closet Nepal | your text, price, sizes, cash on delivery | its first photo | product, price, stock, delivery fees and days, return window, breadcrumbs |
| Visit | Visit the shop in Lalitpur · Closet Nepal | address, hours, delivery | none | shop, address, hours |

The Bag is kept out of search. Titles and descriptions are in `src/lib/page-meta.js`, structured data in `src/lib/seo.js`.

## What you can write yourself

Your words always win over the made-up ones:

- a piece's `seo.title` and `seo.description`;
- a collection's description;
- the store's `coverLine`.

A good description says what it is, what it is made of and who it is for, in about 100 characters. The price and delivery are added after it if there is room.

## Known limits

- A piece that is gone shows "not found" and tells Google to drop it, but answers with status 200 instead of 404: cached pages can't change their status.
- Each kind on the home page (`/#footwear`) is a place on one page, not a page of its own. Collections are the pages Google can list.
