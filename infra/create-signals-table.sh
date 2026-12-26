#!/usr/bin/env bash
# Creates the table for counts and journeys once: flexmywork-signals. Safe to run again: each
# step is skipped when its result exists. Creating a table may need an administrator's sign-in.
#   AWS_PROFILE=<administrator profile> infra/create-signals-table.sh
#
# Rows (services/DATA.md, section 2; services/api/src/signals.mjs):
#   pk DAY#<date>   sk <kind>#<value>        counts, about nobody           400 days
#   pk V#<vid>      sk <time>#<4 hex>, ABOUT one browser, only after Allow  90 days
#   pk CAP#<date>   sk values                how many values the day has    2 days
# Every row carries `expiresAt` and deletes itself.
#
# No point-in-time recovery, on purpose: these are counts, and a journey that was forgotten at someone's
# request should not live on in a backup.
# To undo: aws dynamodb update-table --table-name flexmywork-signals --no-deletion-protection-enabled
#          aws dynamodb delete-table --table-name flexmywork-signals      (the counts are gone for good)
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
TABLE=flexmywork-signals

echo "==> Table"
if ! aws dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  # Pay per request: nothing to pay when nobody visits. Encrypted with the account's KMS key for DynamoDB
  # (no monthly fee). Delete protection: the table cannot be removed by one mistaken command.
  aws dynamodb create-table --table-name "$TABLE" \
    --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS \
    --deletion-protection-enabled --query TableDescription.TableStatus --output text
  aws dynamodb wait table-exists --table-name "$TABLE"
else
  echo "already there"
fi
TTL=$(aws dynamodb describe-time-to-live --table-name "$TABLE" --query TimeToLiveDescription.TimeToLiveStatus --output text)
if [ "$TTL" != ENABLED ] && [ "$TTL" != ENABLING ]; then
  aws dynamodb update-time-to-live --table-name "$TABLE" --time-to-live-specification Enabled=true,AttributeName=expiresAt --query TimeToLiveSpecification.Enabled --output text
fi
echo "==> Done. Next: infra/set-api-role.sh, then scripts/deploy-api.sh"
