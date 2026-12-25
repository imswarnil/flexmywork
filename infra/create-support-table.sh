#!/usr/bin/env bash
# Creates the support chat's table once: flexmywork-support. NOT RUN YET. Safe to run again: each step
# is skipped when its result exists. Creating a table needs rights the everyday deploy user may not have.
#   AWS_PROFILE=<administrator profile> infra/create-support-table.sh
#
# Why its own table. A person writes to the team from the app, and the team answers from the admin
# console. The admin API must never have a way into the app table (flexmywork-app), where the work logs
# are; so the chat lives here, and each side is given this table only.
#   - The app API reaches it as the signed-in person: the same narrowed sign-in as the app table
#     (dynamodb:LeadingKeys = USER#<their id>), so one person can never read another's thread. That right
#     is written in infra/app-data-role-policy.json: run infra/create-app-api.sh after this script to apply it.
#   - The admin API needs its own statement for this table and its index (GetItem, PutItem, UpdateItem,
#     Query on the table and on index/inbox). That belongs to infra/admin-api-role-policy.json and is not
#     written by this script.
#
# Rows (the contract is services/app/API.md, "Support table"):
#   pk USER#<id>   sk THREAD            one per person: status, who wrote last, unread flags, their email
#   pk USER#<id>   sk MSG#<time>#<id>   one message, from "person" or "team"
# Index `inbox` (partition `inbox`, sort `lastAt`): only THREAD rows carry `inbox`, so it holds one row
# per person who ever wrote, newest first. It is how the team lists threads without reading every row.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
TABLE=flexmywork-support

echo "==> Table"
if ! aws dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  # Pay per request, so it costs nothing when nobody writes. Encrypted with the account's KMS key for
  # DynamoDB (no monthly fee). Delete protection: the table cannot be removed by one mistaken command.
  aws dynamodb create-table --table-name "$TABLE" \
    --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S AttributeName=inbox,AttributeType=S AttributeName=lastAt,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
    --global-secondary-indexes 'IndexName=inbox,KeySchema=[{AttributeName=inbox,KeyType=HASH},{AttributeName=lastAt,KeyType=RANGE}],Projection={ProjectionType=ALL}' \
    --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS \
    --deletion-protection-enabled --query TableDescription.TableStatus --output text
  aws dynamodb wait table-exists --table-name "$TABLE"
else
  echo "already there"
fi
# set every run: asking for what is already on changes nothing
aws dynamodb update-continuous-backups --table-name "$TABLE" --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true \
  --query ContinuousBackupsDescription.PointInTimeRecoveryDescription.PointInTimeRecoveryStatus --output text

echo "==> Done. Next:"
echo "    infra/create-app-api.sh        writes what the app API's two roles may do (this table, and the handles of public pages)"
echo "    scripts/deploy-app-api.sh      publishes the code"
echo "    The admin API needs its own right to this table and its index before the console can answer."
