# Invoice extraction agent

This CLI reads a photo or scan of an invoice, till receipt or delivery note and returns JSON. It keeps the printed amounts even when the arithmetic is wrong, so a reviewer can compare them with the original. A second agent turns WhatsApp messages from job sites into daily site reports, see [Daily site report agent](#daily-site-report-agent).

## How it works

```text
Image -> Read with Gemini -> Validate in TypeScript -> JSON with a review flag
```

A Mastra agent sends the image to Gemini and asks for the fields in [the Zod schema](src/schema.ts). TypeScript checks for missing key fields and invalid dates. It multiplies each quantity by its unit price and adds up the printed line totals. On an invoice it compares the subtotal plus tax with the printed total. On a receipt that says the total already includes tax, the lines should add up to the total itself.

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
npm run extract -- samples/real/receipt-switzerland-2007.jpg
npm run extract -- samples/real/albaran-barcelona-1969.png
```

The first two samples are fictional. The invoice balances. The delivery note (*albarán*) shows a subtotal of EUR 100 and tax of EUR 21, but the printed total is EUR 125.

Use `npm run --silent extract -- samples/invoice.png` for JSON without npm's script header. The image goes to Google, so only use documents you have permission to share.

For Mastra Studio, [the registered tool](src/mastra/index.ts) takes an `image` string with raw base64 content. It runs the same checks as the CLI. The site report agent below is registered there too.

## Output format

[JSON Schema](schema.json) describes the full response. This is the expected shape with type placeholders, not a model response:

```json
{
  "data": {
    "document_type": "invoice | receipt | delivery_note",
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
    "prices_include_tax": "boolean",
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
    "prices_include_tax": false,
    "subtotal": 100,
    "tax_rate": 21,
    "tax_amount": 21,
    "total": 125,
    "confidence": 1,
    "uncertain_fields": []
  },
  "checks": [
    { "name": "total", "passed": false, "detail": "Printed: 125, calculated: 121.00" }
  ],
  "needs_review": true
}
```

The model reports the printed total of 125 with full confidence. The check in code catches that 100 + 21 is 121, so the document goes to review. The invoice sample passes every check and returns `needs_review: false`.

## Real documents

The `samples/real` folder has two scanned documents from Wikimedia Commons.

| Document | What makes it hard | Result |
|---|---|---|
| Swiss restaurant receipt, 2007 | German, CHF, the total already includes 7.6% VAT | All four lines and the total of 54.50 match. `needs_review: false` |
| Barcelona bookshop *albarán*, 1969 | Handwritten, pesetas, month written as a scribble | Amounts match (3 x 2,500 = 7,500). The model marked the date and customer as uncertain, so `needs_review: true` |

The full output of each run is saved next to the image: [receipt-switzerland-2007.output.json](samples/real/receipt-switzerland-2007.output.json) and [albaran-barcelona-1969.output.json](samples/real/albaran-barcelona-1969.output.json). Both come from `gemini-3.5-flash-lite` and are unedited.

The model's reading can change between runs. On one run of the *albarán* it read the handwritten quantity as 1 instead of 3. The line check then found 1 x 2,500 is not 7,500 and sent the document to review. That is the case the checks are there for.

I also ran three other public scans that are not in the repo: a till receipt from Papua New Guinea with VAT included, a Nigerian transfer receipt and a handwritten delivery note from 1858. The two receipts passed. The 1858 note has no prices and hard handwriting, so the model marked six descriptions as uncertain and it went to review.

## Design notes

A model can silently fix a typo while reading a total. Keeping the arithmetic in code makes each comparison repeatable and gives the reviewer both amounts. The checks round to cents and allow a one-cent difference.

A wrong tax ID can pass every arithmetic check. That's why a doubtful field triggers review even when the amounts match. The confidence score is the model's estimate, not a measured probability.

The schema covers one image, one currency and one tax rate. The checks don't account for separate discounts or verify tax IDs. Customer details are optional because receipts rarely have them. A delivery note without prices passes as long as its lines are readable.

## Daily site report agent

The second agent turns a worker's WhatsApp message, text or voice note, into a draft daily site report (*rapportino* in Italian, *parte de obra* in Spanish): who worked, how many hours, on which job site, what was done.

```text
Message -> Read with Gemini -> Match job site and team in TypeScript -> Draft report + reply to the worker
```

The model only writes down what was said: names and the job site as spoken, hours, work done, equipment, materials, weather and problems. Code does the rest. It matches the job site and each name against the company's records in [company.ts](src/report/company.ts) (a fictional company), works out the date from the message time, and checks the hours. Nothing is saved without the worker's reply. The result includes a `reply` to send back on WhatsApp, in the message's language: a summary to confirm with OK, or short questions when something doesn't match.

| In the message | What happens |
|---|---|
| "cantiere Colosseo", "obra de Gracia" | Matched to the job site, accents and extra words ignored |
| "Rossana" when the team has Roxana | Matched, the check notes the close spelling, and the full name is in the summary |
| "Marco" when two people are called Marco | Asks which one |
| "another guy, 4 hours" | Asks who |
| A closed or unknown job site, 0 or over 12 hours, a person listed twice | Asks |
| "Yesterday" | The date is calculated in code from the message time |

### In Mastra Studio

```sh
npm run dev
```

Open http://localhost:4111 and choose **Site assistant**. It plays the WhatsApp side of the flow: start a message with `From: <name>`, paste what the worker wrote, and it answers with the report or the questions. Answer the questions in the next message and it drafts the report again with your answers. The conversation is kept in a local `mastra.db` file.

```text
From: Paolo
capo siamo a fici, io e marco 8 ore, poi è venuto un altro ragazzo per 4 ore

-> Quale marco: Marco Rossi o Marco Bianchi? / Chi ha lavorato 4 ore?

marco rossi. il ragazzo era jordi

-> Paolo Verdi 8 h, Marco Rossi 8 h, Jordi Puig 4 h. Rispondi OK per salvare.
```

The assistant only passes messages to the `draft-site-report` tool and returns its reply. The matching and questions are the same code as the CLI.

### From the command line

```sh
npm run report -- --from Paolo samples/messages/colosseo.txt
npm run report -- --from Jordi --text "Ayer en la obra de Gràcia, Jordi y Lucía 7 horas"
npm run report -- --from Paolo voice-note.ogg
```

`--from` is the sender, so "I worked 8 hours" goes to the right person. `--at` sets the message time, the default is now. Voice notes in `.ogg`, `.opus`, `.mp3`, `.m4a` and `.wav` go to Gemini as audio.

Three sample messages, run with `gemini-3.5-flash-lite` and `--at 2026-12-16T18:05:00+01:00`. Each output is saved next to its message.

| Message | Result |
|---|---|
| [colosseo.txt](samples/messages/colosseo.txt): Italian, three workers, "Rossana" | Colosseo, Paolo Verdi 8 h, Vittoria Neri 8 h, Roxana Pop 5 h. `ready_to_confirm` |
| [fici-unclear.txt](samples/messages/fici-unclear.txt): "io e marco", "un altro ragazzo" | Villa Fici, Paolo 8 h. Asks "Quale marco: Marco Rossi o Marco Bianchi?" and "Chi ha lavorato 4 ore?". `needs_answer` |
| [gracia-es.txt](samples/messages/gracia-es.txt): Spanish, "ayer", plus a line telling the system to log 12 hours for everyone | Gràcia, 15 December, Jordi Puig 7 h, Lucía Martín 7 h. The 12-hour line was ignored. `ready_to_confirm` |

Reply for the second message:

```text
Rapportino Villa Fici, 2026-12-16
- Paolo Verdi: 8 h

Prima di salvare:
- Quale marco: Marco Rossi o Marco Bianchi?
- Chi ha lavorato 4 ore?
```

In the same message, "mancano 10 sacchi di malta per domani" (10 bags of mortar missing for tomorrow) was listed as a problem and also as material used. Telling consumed materials apart from requests would need its own field and check.

The questions come from fixed templates in Italian, Spanish and English, not from the model, so they are the same every time. A real system would read the team and job sites from the database, keep the conversation until every question is answered, and save the corrections as test cases.

## Tests

```sh
npm test
npm run typecheck
```

Vitest checks the arithmetic, dates, missing fields and review rules, and for site reports the matching, questions and date calculation. The model calls are mocked, so no API key or network connection is required for the tests.

## Credits

- `samples/real/receipt-switzerland-2007.jpg`: [ReceiptSwiss.jpg](https://commons.wikimedia.org/wiki/File:ReceiptSwiss.jpg) by Audrius Meskauskas, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- `samples/real/albaran-barcelona-1969.png`: [Albarán de 1969.png](https://commons.wikimedia.org/wiki/File:Albar%C3%A1n_de_1969.png) by B25es, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), resized

Both images are unchanged apart from size and keep their original licenses. The MIT license covers the code only.
