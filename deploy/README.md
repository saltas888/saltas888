# Deployment στο Cloudflare

Ένας Cloudflare Worker σερβίρει όλα τα εταιρικά sites. Το `etaireia.domain.gr` δείχνει ό,τι βρίσκεται στο `dist/etaireia/`. Κάθε merge στο `main` τρέχει το [deploy.yml](../.github/workflows/deploy.yml), που χτίζει, ελέγχει και δημοσιεύει τα sites.

Το domain δηλώνεται μόνο στο `data/companies.yaml`, στο πεδίο `domain`.

## Γιατί όχι Cloudflare Pages

Το Pages [δεν δέχεται wildcard domain](https://developers.cloudflare.com/pages/platform/known-issues/) όπως `*.domain.gr`, άρα κάθε εταιρεία θα ήθελε χειροκίνητη ρύθμιση. Με τον Worker, μια νέα εγγραφή στο YAML αρκεί.

## Ρύθμιση, μία φορά

1. **Domain:** Πρόσθεσέ το στο [Cloudflare](https://dash.cloudflare.com) και άλλαξε τα nameservers εκεί όπου το αγόρασες. Πρέπει να είναι το ίδιο το domain (`domain.gr`), όχι subdomain, γιατί το δωρεάν πιστοποιητικό [καλύπτει μόνο ένα επίπεδο](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/).
2. **API token:** Στα [API Tokens](https://dash.cloudflare.com/profile/api-tokens) διάλεξε το πρότυπο «Edit Cloudflare Workers» και πρόσθεσε Zone → DNS → Edit. Περιόρισέ το στον λογαριασμό σου και σε αυτό το domain.
3. **Secrets:** Στο GitHub, Settings → Secrets and variables → Actions, βάλε τα `CLOUDFLARE_API_TOKEN` και `CLOUDFLARE_ACCOUNT_ID`.
4. **Ενεργοποίηση:** Γράψε το πραγματικό domain στο `data/companies.yaml` και κάνε merge στο `main`.

Όσο λείπει κάτι από αυτά, το workflow κάνει μόνο τους ελέγχους και γράφει προειδοποίηση για το τι λείπει. Το πρώτο deploy φτιάχνει μόνο του την εγγραφή DNS `*.domain.gr`.

## Να ξέρεις

- Χρησιμοποίησε domain αποκλειστικά για αυτά τα sites. Ο Worker απαντά σε κάθε proxied subdomain του, άρα θα έπιανε και άλλη υπηρεσία που τρέχει εκεί. Το σκέτο `domain.gr` δεν επηρεάζεται.
- Όταν σβήνεις μια εταιρεία από το YAML, το site της κατεβαίνει στο επόμενο deploy.
- Το δωρεάν πλάνο δίνει [100.000 αιτήματα την ημέρα](https://developers.cloudflare.com/workers/platform/limits/) για όλα τα sites μαζί.
- Αν αλλάξεις domain, σβήσε με το χέρι το παλιό route και την παλιά εγγραφή DNS.

## Τοπική προεπισκόπηση

```sh
npm ci && npm run build
cd deploy && npm ci && npm run dev
```

Άνοιξε το `http://<slug>.localhost:8787`. Οι έλεγχοι τρέχουν με `npm test` μέσα στο `deploy/`.
