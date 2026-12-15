# Adding Real Customer Reviews (`data/testimonials.json`)

Only genuine, consented customer reviews may appear on the storefront. Never add invented names, cities, ratings, or quotes.

## Step 1: Ask the Customer for Permission on WhatsApp

After an order is delivered and the customer shares positive feedback on WhatsApp (or Google / Instagram):

1. Reply politely on WhatsApp asking if you may feature their feedback on the Kanhaiya Collection website:
   > "Radhe Radhe! Thank you so much for your kind words about your order. With your permission, may we feature this review with your first name and city on our website?"
2. Only add a review **after receiving clear consent**.
3. If you also want to include a WhatsApp chat screenshot or photo internally, only use images the customer explicitly approved, and blur phone numbers / personal chat headers before saving.

## Step 2: Copy the Review Text As-Is

Copy the customer's exact message word-for-word (fix nothing unless shortening with `[...]`). Honest, natural customer wording builds real trust.

## Step 3: Edit `data/testimonials.json`

Add a JSON object matching this exact schema inside the top-level array in `data/testimonials.json`:

```json
[
  {
    "name": "Meera Agarwal",
    "city": "Mathura",
    "rating": 5,
    "text": "Ordered size 3 velvet winter poshak for our Laddu Gopal ji, fitting aur zari work bahut pyara aaya.",
    "product": "Laddu Gopal Size 3 Winter Velvet Poshak",
    "source": "whatsapp",
    "verified": true,
    "date": "2026-12-15"
  }
]
```

### Field Reference

- `name`: Customer name (first name + last initial or full name as approved by customer).
- `city`: Customer's city (e.g. `"Jaipur"`, `"Mathura"`, `"Delhi"`).
- `rating`: Integer from `1` to `5`.
- `text`: Verbatim customer review text.
- `product`: Exact product title (including size/type if applicable, e.g. `"Laddu Gopal size 3 winter dress"`) so the review also appears on that matching product page.
- `source`: One of `"whatsapp"`, `"google"`, or `"instagram"` — renders the matching `"Verified via ..."` badge.
- `verified`: `true` if verified from a real conversation/order.
- `date`: Review date in `"YYYY-MM-DD"` format.

## Notes

- Leaving `data/testimonials.json` as `[]` automatically hides the Testimonials section everywhere on the website (no empty box or heading is shown).
- Reviews added to `data/testimonials.json` appear on the homepage and automatically filter onto matching product pages based on the `product` field.
