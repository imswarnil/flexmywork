# Flexmywork

**Log your work. Get your next job.**

A daily work journal that quietly becomes your résumé, project portfolio and career
plan. Open-source and self-hostable, built to run cheaply on AWS (pay-per-use).

> **Status:** early access. The landing page (`web/`) is a waitlist for product
> updates and the changelog. The full app follows.

## Structure

```
flexmywork/
├─ web/            # static site — plain HTML/CSS/JS (the landing/waitlist for now)
│  ├─ index.html       # waitlist landing (email capture → subscribe API)
│  ├─ unsubscribe.html # one-click unsubscribe
│  ├─ robots.txt  sitemap.xml  llms.txt   # SEO + AI-crawler friendly
├─ infra/          # infrastructure as code (coming) — S3 + CloudFront + Lambda + DynamoDB
├─ api/            # serverless handlers (coming) — subscribe / unsubscribe
├─ aws.md          # architecture, pricing, GTM & open-source plan
└─ README.md
```

## Run locally

It's static — open `web/index.html` in a browser, or serve it:

```bash
npx serve web      # or: python3 -m http.server -d web 8080
```

## Host (AWS, ap-south-1)

The site is designed for **S3 + CloudFront** (cheapest sensible static hosting).
The email waitlist is backed by a small **Lambda + DynamoDB** behind a Function URL;
set the deployed URL into `SUBSCRIBE_ENDPOINT` in `web/index.html`. See
[`aws.md`](./aws.md) for the full architecture and costs.

## License

[MIT](./LICENSE).
