# Containers of the system

Reference for the deployable parts of Cotizador, the people who use them, and the external systems they depend on, at the container level of the C4 model. It shows the state of `main`. A dashed edge or a box marked "planned" is not built yet. Version 1 ships the mobile app for sellers and the owner, and the admin, the owner's web panel (#14). Cloudflare Workers serves the admin as static files, and GitHub Actions deploys it with Wrangler (#146). `scripts/guards/docs-index.ts` fails when an app under `apps/` is missing from the diagram. A pull request that adds a data store, an external service, or a flow updates the diagram in the same pull request.

```mermaid
flowchart TB
  seller(["Seller (vendedor)<br/>quotes from a phone"])
  owner(["Owner (dueño)<br/>sets costs and mix designs, publishes tariffs, answers approvals, from the phone"])
  maintainer(["Maintainer<br/>develops and deploys"])

  subgraph system["Cotizador"]
    mobile["Mobile app<br/>apps/mobile<br/>Expo, React Native<br/>quotes, approval requests"]
    admin["Admin<br/>apps/admin<br/>React, Vite<br/>the owner's web panel"]
    shared["Shared code<br/>packages/<br/>TypeScript<br/>database types, design tokens"]
    db[("Supabase<br/>supabase/<br/>Postgres with RLS, Auth<br/>every row scoped to a company")]
  end

  subgraph external["External systems"]
    eas["EAS<br/>builds and store submissions"]
    sentry["Sentry<br/>errors from both apps"]
    ci["GitHub Actions<br/>CI, migrations to staging and production, admin deploys"]
    cloudflare["Cloudflare Workers<br/>hosts the admin as static assets"]
    twilio["Twilio Verify<br/>sign-in codes by WhatsApp, SMS as the fallback (planned)"]
  end

  seller -- "uses" --> mobile
  owner -- "uses" --> mobile
  owner -- "uses, browser" --> admin
  maintainer -- "pushes code, approves deploys" --> ci
  mobile -- "signs in, reads and writes data, HTTPS" --> db
  admin -. "reads and writes data, HTTPS (planned)" .-> db
  mobile -- "imports at build time" --> shared
  admin -- "imports at build time" --> shared
  mobile -- "errors, HTTPS" --> sentry
  admin -- "errors, HTTPS" --> sentry
  eas -- "builds and submits" --> mobile
  cloudflare -- "serves, HTTPS" --> admin
  ci -- "applies migrations, Supabase CLI" --> db
  ci -- "deploys the admin build, Wrangler" --> cloudflare
  db -. "sends sign-in codes (planned)" .-> twilio
```

Legend:

| Shape                           | Meaning                                                        |
| ------------------------------- | -------------------------------------------------------------- |
| Rounded box                     | A person                                                       |
| Box inside **Cotizador**        | A container this repository builds                             |
| Cylinder                        | A data store                                                   |
| Box inside **External systems** | A service this repository uses but does not build              |
| Solid arrow                     | A flow that exists on `main`, labelled with what flows and how |
| Dashed arrow, "planned"         | A flow that no code uses yet                                   |
