# End-to-end workflow

## Step 1 — Create a Client

POST /clients
A Client record is the root entity. Everything else (SEO profile, keywords, queue slots, articles) hangs off it.

## Step 2 — Create an SEO Profile

POST /seo-profiles
json{
"clientId": "...",
"blogContext": "...",
"editorialTone": "...",
"articlesPerMonth": 4,
"publicationDay": 15,
"publicationHour": 9,
"publicationMin": 0,
"timezone": "Europe/Madrid"
}
CreateSeoProfileUseCase saves the profile, then calls GenerateQueueSlotsUseCase — but with keywords: [] so 0 slots are created. The queue stays empty. This is expected.

## Step 3 — Add Keywords

POST /seo-profiles/:clientId/keywords
This is where slots actually get created. CreateKeywordUseCase saves the keyword, then fetches all active keywords for the profile and calls GenerateQueueSlotsUseCase with the full set. Slots are generated for the current and next month, each assigned a keyword via round-robin, all with status: PENDING.

Important: the scheduledDate on every slot is a future date (the configured publication day/hour/min in the given timezone). The cron only picks up slots where scheduledDate <= now. If you just created the profile and your publicationDay is, say, the 15th and today is the 13th, nothing will fire until the 15th — or until you manually trigger it (see below).

## Step 4 — Cron fires (every minute)

GenerationOrchestratorService.processDueSlots()
Queries for status = PENDING AND scheduledDate <= now. For each due slot:

Marks slot → PROCESSING
Fetches the SEO profile + keyword from Prisma
Builds the Gemini prompt via PromptBuilderService
Creates an Article record with status: GENERATING
Links the article to the slot
Calls GeminiService.generateArticle(prompt)
Updates the article with the generated title, content, and meta description → status: REVIEW_PENDING
Marks slot → COMPLETED

On any failure, it increments attemptCount and resets to PENDING for retry, up to 3 attempts, after which the slot and article are marked FAILED.

## Step 5 — Review & Publish

POST /articles/:id/approve → pushes to WordPress via WordPressApiService
POST /articles/:id/reject → marks article as rejected
