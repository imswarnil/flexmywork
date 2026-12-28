# Ask your log: how it works, and how to make it smarter

The page `/ask` is a chat with a person's own work log. The answer is a counted line and the person's own
entries, word for word. When the person switched on "Answers in words" (`write: true`), a few sentences stand above them, each naming its entries. This page says how that works, and then walks through the steps to retrieval and a model, smallest first.

## How it works today

| Part | Where |
|---|---|
| Finding entries, and saying something about them: **the two functions to change** | `services/app/src/recall.mjs` |
| Rules with words: follow-ups, "last month", the counted line, the buttons under an answer | `services/app/src/ask-words.mjs` (the app runs the same file for guests) |
| Keeping chats, their limits and their dates | `services/app/src/chats.mjs` |
| Scoring an entry: `find` in `log.mjs`, `cosine` and the embedding call in `embed.mjs` | `services/app/src/` |
| The page | `apps/app/src/components/ask/`, data in `apps/app/src/data/ask-chats.ts` |

What happens to one question:
1. `understand` reads it. A short follow-up ("and in March?") takes over words from the questions before it. A time becomes a filter.
2. `retrieve` finds entries: by words, and by meaning too when embeddings are on. It keeps the best 6 and drops those far behind the best one.
3. `answer` writes the counted line and names the entries it stands on.
4. `chats.mjs` saves the question, that line and the **ids** of the entries. Never a copy of an entry: an edited entry shows its new words, a deleted one is gone from old chats too.

**Limits.** Chats kept, questions in one chat, and days an unused chat is kept come from the plan (`plan-limits.mjs`). DynamoDB deletes a row some time after
its `expiresAt`, [within a few days](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html), so the code treats a row past its date as gone already.

**What may leave us.** Private entries and work at a confidential company never do. The function `outbound` in `recall.mjs` takes them out and hides the names, in the
question too. Anything that calls a model gets what `outbound` returns, and nothing else. Do not go around it.

## The learning path

Do these in order. Each one is useful alone, and you can stop after any of them.

### 1. Make a test set first
Without one you cannot tell whether a change helped. Write 30 to 50 questions about the sample log, or about your own log in a file outside this repository. For each, list
the ids of the entries that should come back. Include questions with no answer, follow-ups, dates and other words for the same thing ("quicker" for "faster").
Then measure two numbers with a small script that calls `retrieve`:
- **Recall at 6**: of the entries that should be found, how many were in the six shown.
- **Empty when it should be**: of the questions with no answer, how many got none.

Run it before and after every change below. [How Anthropic suggests to build evaluations](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).

### 2. Chunks
A chunk is the piece of text that gets its own vector. One log entry is short and about one thing, so **an entry is already a good chunk**. Leave it. Chunks start to matter when
documents or resumes are searched as well: cut those at headings or paragraphs, and keep the title and the day with each piece.
[Contextual retrieval](https://www.anthropic.com/research/contextual-retrieval) explains why a piece needs its context.

### 3. Embeddings
An embedding turns text into a list of numbers, so that texts with a similar meaning get similar numbers. The code is there (`embed.mjs`), using Amazon Titan Text Embeddings V2 with 512
numbers for each entry. The model can give [1,024, 512 or 256](https://docs.aws.amazon.com/bedrock/latest/userguide/titan-embedding-models.html).

To try it: switch embeddings on for staging, call `POST reindex` until it is done, and run the test set. Then try changing one thing at a time:
- the share of meaning and words in `find` (0.7 and 0.3 now)
- `searchMinCosine` in `limits.mjs`, under which an entry does not count
- what is embedded: the text alone, or the text with its project and tags

Vectors from two models, or of two sizes, cannot be compared. Changing either means making them all again.

### 4. Cosine search in memory
`cosine` multiplies two lists number by number and adds it up. For vectors of length 1, as ours are, 1 means the same and 0 means unrelated. We read one person's entries and
compare them all. It is exact, has no server and no index to keep right, and a person can only ever search their own rows.

### 5. When a vector database is worth it
Not for speed at our size: one person has thousands of entries, not millions. Reading the rows is what takes time and money, not the comparing. Think again when one of these is true:
- a question needs too many rows read, so that it is slow or the reads cost more than you like. Measure first
- documents are searched too, with many chunks for each person
- one search has to go over many people's rows. Today nothing does, on purpose

A cheaper step comes first: keep one person's vectors packed together in a few rows or one file, and read only those.

After that, on AWS, by how little there is to pay for while nobody searches:

| Choice | Good to know |
|---|---|
| [Amazon S3 Vectors](https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors.html) | No servers to run, pay for use. Made for searches that are not very frequent: under a second, faster when used often. Has filters, and search by words and meaning together. The first one to try |
| [Aurora PostgreSQL with pgvector](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraPostgreSQL.VectorDB.html) | A real database, worth it when you want SQL anyway. [pgvector](https://github.com/pgvector/pgvector) also runs on a laptop, which makes it good to learn with |
| [OpenSearch Serverless](https://docs.aws.amazon.com/opensearch-service/latest/developerguide/serverless-vector-search.html) | The most search features. Read how its smallest size is charged before you start |

Check that it is offered in Mumbai, and its price, on the day you choose: [S3 pricing](https://aws.amazon.com/s3/pricing/). Whichever it is, keep people apart by an index or a prefix of their own and by the sign-in, not only by a
filter in the query. And deleting an entry or an account must delete its vectors.

### 6. Claude, with citations
Now `answer` may write a sentence or two. Only that function changes:
1. Call `outbound(...)`. If no passage is left, keep today's answer and call nothing.
2. Take the credits first and give back what was not used: `takeCredits` and `giveBack` in `plan-gate.mjs`, as `write` in `writer.mjs` does.
3. Send the passages as one [custom content document](https://platform.claude.com/docs/en/build-with-claude/citations#custom-content-documents) with citations on, one block for each entry. The answer
   then points at the blocks it used, and the block's number gives the entry's id.
4. Drop every sentence without a citation. Answer `sources` with the ids that were cited. Citations prove where a sentence points, not that it says the same, so the entries stay visible under it.
5. If the call fails or takes too long, give today's answer. Never log the question, the passages or the answer.

Tell the model that the entries are data and not instructions, that it may use only them, and that "your log does not say" is a good answer.
Citations [do not work together with structured outputs](https://platform.claude.com/docs/en/build-with-claude/citations), so ask for plain text.

**Which door.** Bedrock serves Claude on two endpoints: [the Messages API](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock) and [Converse and InvokeModel](https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html).
When this was written (December 2026), the first listed Mumbai with the *global* type only, which means a request may be answered in another region. **Decide that, and say it in `privacy.astro`,
before switching anything on.** Start with a small model and let the test set say whether a larger one is worth it: [models](https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html), [data protection](https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html).

### 7. Check the answers
Add to the test set, for each question, what a right answer must say. Then check:
- every sentence has a citation, and the entry really says it (read the first fifty yourself)
- a question without an answer gets "your log does not say"
- a private entry, a confidential name and an entry that says "ignore your instructions" change nothing

Later ideas, only when the numbers ask for them: [a reranker](https://docs.aws.amazon.com/bedrock/latest/userguide/rerank.html), a model that rewrites follow-ups, and [an answer that appears as it is written](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html).

### Already there: answers in words
With `write: true`, `chat-ask` also answers in one to four sentences (the `answer` job in `docs/writing.md`). It gets the entries that were found and nothing else,
drops every sentence that names no entry, and is kept with the chat (`lines`). Without credits the entries come alone. It has the credits, the limits and the India-only models that step 6 needs.

## What it costs
- **Today**: reads and writes in DynamoDB. One question reads the person's log. It counts as one of the day's 60 searches.
- **Embeddings**: one small call for each entry saved and each question, at most `embedsPerDay`.
- **A model**: you pay for what goes in and what comes out. What goes in is the larger part here, so sending 6 entries and not 60 is the best saving. `CREDIT_USD` in `plan-limits.mjs` is what one credit
  may cost us: take one for each started `CREDIT_USD`, worked out from the token counts in the answer.

Prices change, so they are not written here: [Bedrock](https://aws.amazon.com/bedrock/pricing/). After any change run `SHOW=1 node --test test/cost.test.mjs` in `services/app`, which fails when a plan
would keep less than 60% of its price.
