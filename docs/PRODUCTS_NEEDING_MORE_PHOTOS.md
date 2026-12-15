# Products Needing More Photos (TODO)

Products should showcase multiple angles (front, back/flair, embroidery close-up, size scale) up to 7 photos in the PDP gallery.
Any product with fewer than 2 persisted images displays cleanly without empty thumbnail slots on the product page, and should be prioritized for photography below.

Run `npx tsx scripts/migrate-size-variants.ts` with Supabase access to auto-scan and list live products having 0 or 1 photos here.
