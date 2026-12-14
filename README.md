# Invoice extraction agent

This CLI reads a photo or scan of an invoice or delivery note and returns JSON. It keeps the printed amounts even when the arithmetic is wrong, so a reviewer can compare them with the original.

## How it works

```text
Image -> Read with Gemini -> Validate in TypeScript -> JSON with a review flag
```

A Mastra agent sends the image to Gemini and asks for the fields in [the Zod schema](src/schema.ts). TypeScript checks for missing values and invalid dates. It multiplies each quantity by its unit price, adds up the printed line totals and compares the subtotal plus tax with the printed total.

If any check fails or the model lists an uncertain field, `needs_review` is true. The CLI leaves the decision to the person reading the result.

## Setup

Use Node.js 26 and npm 11. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```sh
npm ci
cp .env.example .env
```

Set `GOOGLE_GENERATIVE_AI_API_KEY` in `.env`. The default `MODEL` is `gemini-3.5-flash-lite`. To switch models, use a Gemini model ID without the `google/` prefix.

## Usage

```sh
npm run extract -- samples/invoice.png
npm run extract -- samples/delivery-note.png
```

Both samples are fictional. The invoice balances. The delivery note (*albarán*) shows a subtotal of EUR 100 and tax of EUR 21, but the printed total is EUR 125.

Use `npm run --silent extract -- samples/invoice.png` for JSON without npm's script header. The image goes to Google, so only use documents you have permission to share.

For Mastra Studio, [the registered tool](src/mastra/index.ts) takes an `image` string with raw base64 content. It runs the same checks as the CLI.

## Output format

[JSON Schema](schema.json) describes the full response. This is the expected shape with type placeholders, not a model response:

```json
{
  "data": {
    "document_type": "invoice | delivery_note",
    "supplier": { "name": "string", "tax_id": "string" },
    "customer": { "name": "string", "tax_id": "string" },
    "document_number": "string",
    "issue_date": "YYYY-MM-DD",
    "currency": "string",
    "line_items": [{
      "description": "string",
      "quantity": "number | null",
      "unit": "string",
      "unit_price": "number | null",
      "line_total": "number | null"
    }],
    "subtotal": "number | null",
    "tax_rate": "number | null",
    "tax_amount": "number | null",
    "total": "number | null",
    "confidence": "number from 0 to 1",
    "uncertain_fields": ["field path"]
  },
  "checks": [{ "name": "string", "passed": "boolean", "detail": "string" }],
  "needs_review": "boolean"
}
```

The reader uses `null` for missing numbers and an empty string for missing text. A tax rate of 21 means 21%. If the response does not match the schema, the CLI reports an error and exits with a nonzero status.

## Example run

The delivery note sample, read with `gemini-3.5-flash-lite`:

<img src="samples/delivery-note.png" alt="Sample delivery note" width="420">

```sh
npm run --silent extract -- samples/delivery-note.png
```

Output, with the line items and the passing checks left out:

```json
{
  "data": {
    "document_type": "delivery_note",
    "supplier": { "name": "Obras Norte SL", "tax_id": "B-FAKE001" },
    "document_number": "A-019",
    "issue_date": "2026-04-14",
    "subtotal": 100,
    "tax_rate": 21,
    "tax_amount": 21,
    "total": 125,
    "confidence": 0.98,
    "uncertain_fields": []
  },
  "checks": [
    { "name": "total", "passed": false, "detail": "Printed: 125, calculated: 121.00" }
  ],
  "needs_review": true
}
```

The model reports the printed total of 125 and is confident about it. The check in code catches that 100 + 21 is 121, so the document goes to review. The invoice sample passes every check and returns `needs_review: false`.

## Design notes

A model can silently fix a typo while reading a total. Keeping the arithmetic in code makes each comparison repeatable and gives the reviewer both amounts. The checks round to cents and allow a one-cent difference.

A wrong tax ID can pass every arithmetic check. That's why a doubtful field triggers review even when the amounts match. The confidence score is the model's estimate, not a measured probability.

The schema covers one image, one currency and one tax rate. The checks don't account for separate discounts or verify tax IDs. A delivery note without prices will need review.

## Tests

```sh
npm test
npm run typecheck
```

Vitest checks the arithmetic, dates, missing fields and review rules. The extraction test reads the sample PNG and mocks the model call. No API key or network connection is required for the tests.
