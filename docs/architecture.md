# Architecture for accounts, private data and AI

Decided, **not built yet**. This is the shape to build towards when sign-in arrives, so that every
earlier piece (data shapes, API, app screens) already fits it.

## The promise

A person's log, resumes and documents belong to that person. Everything is encrypted, and one person
can never read another's data, not through the app, the API, the command line or an AI assistant.

## One private space per person

Every signed-in person gets an id from Cognito. That id is the first part of every place their data
is kept:

| Data | Where | Key |
| --- | --- | --- |
| Entries, profile, resumes, jobs, companies | DynamoDB table `flexmywork-app` | partition key `USER#<id>` |
| Files: documents, resume PDFs, the imported resume | S3 bucket, private | prefix `users/<id>/` |
| Search index of the log (embeddings) | with the entries, or one vector index per person | `USER#<id>` |

The separation is enforced by AWS, not only by our code:

- The API never takes a user id from the request. It takes it from the verified sign-in token.
- The role the API uses is narrowed per request to that one person: DynamoDB with
  `dynamodb:LeadingKeys = USER#<id>`, S3 with the resource `users/<id>/*`. A bug in a query then
  cannot return someone else's rows; AWS refuses it.
- Files are uploaded and downloaded with short-lived signed links made for that one prefix. The bucket
  blocks all public access.

## Encryption

- In transit: TLS everywhere.
- At rest: DynamoDB and S3 encrypted with a KMS key we control (as the newsletter tables are today).
- Per person: documents are encrypted with a data key made for that person (KMS envelope encryption,
  with the user id as the encryption context). Decrypting needs both the key and the matching id, and
  every use is written to CloudTrail. Deleting a person's key makes their files unreadable for good,
  which is how "delete my account" is made final.

What this does and does not mean, said plainly: the data is unreadable to anyone outside, and to
other users. The service itself must be able to read an entry at the moment it answers a question or
writes a resume, so this is not end-to-end encryption. Admin roles get no access to entries or
documents; support works from counts and metadata. If end-to-end is wanted later for documents only
(they are never read by AI unless the person says so), the browser can encrypt them before upload.

## The log as the AI's memory (retrieval)

The log is small per person (hundreds to a few thousand short entries), which decides the design:

1. **On write:** an entry is saved, then a background step (DynamoDB stream to a Lambda) makes an
   embedding for it with a Bedrock embedding model and stores the vector beside the entry. One short
   text per entry, so one embedding per entry: no chunking. Editing an entry re-embeds only that one.
2. **On a question or a resume:** load that person's vectors, score them in the function, and also
   filter by date, tag, project and kind. A few thousand vectors compare in milliseconds, so no vector
   database is needed and nothing runs when nobody asks. If one person's log grows very large, move
   their vectors to a managed vector index (S3 Vectors) behind the same function; check its price and
   regions then.
3. **Answering:** the model gets only the retrieved entries plus the person's plain-text resume, and
   must cite the entry behind each line. A line with no entry behind it is dropped. That rule is what
   "it never invents" means in code, and the app shows the source under each line.
4. **Cost control:** embed once and keep it; cache a tailored resume by (job text, log version);
   use a small model to pick entries and a larger one only to write.

A resume is stored as data, not as a picture: the chosen lines (each with the ids of its entries),
plus a separate `design` object (theme, layout, colour, fonts, hidden sections). Saved versions are
rows. The same lines can then be shown in any theme, compared, or tailored again.

## Connecting Claude, and the command line

Both use the same API as the app; neither gets a side door.

- **Claude connector:** a remote MCP server (one more Lambda behind the API) that signs the person in
  with OAuth through Cognito. Tools: add an entry, search the log, read entries, list resumes, tailor
  a resume to a job. Each call runs as that person, inside their private space, with a scope the
  person approved (read only, or read and write). They can disconnect it from the app at any time.
- **Command line:** `flex log "what I did"` and `flex ask "..."`. Sign-in opens the browser once
  (device code); the token is kept in the computer's keychain. No long-lived keys in files.
- Everything an assistant or the command line does is written to the person's own activity list, so
  they can see what was read and added.

## What this costs when nobody uses it

Nothing: DynamoDB on demand, S3, Lambda, Cognito (free up to a large number of monthly users) and
Bedrock are all pay per use. A KMS key has a small monthly fee per key, so data keys are generated
from one key per environment rather than one KMS key per person.

## Build order

1. Sign-in (Cognito) and the `flexmywork-app` table with the per-person rule.
2. Entries: write, list, search by text. The app's sample data is replaced by this.
3. Files in the private bucket.
4. Embeddings and "Ask your log".
5. Resumes: tailor from the log, versions, design.
6. The Claude connector and the command line.
