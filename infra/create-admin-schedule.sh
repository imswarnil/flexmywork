#!/usr/bin/env bash
# Creates the timer for email journeys once: every 15 minutes it asks the admin API to look who is due.
# Safe to run again: each step is skipped when its result exists. It starts looking at once, but nothing is
# sent until a journey is turned on in the console. Creating the role needs IAM rights (an administrator sign-in).
#   AWS_PROFILE=<administrator profile> infra/create-admin-schedule.sh
# To stop every journey at once: turn "All email" off in the console, or disable the schedule.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-admin-api ROLE=flexmywork-admin-schedule-role NAME=flexmywork-journeys
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
FN_ARN="arn:aws:lambda:$AWS_REGION:$ACCOUNT:function:$FN"

echo "==> The function must be there"
aws lambda get-function-configuration --function-name "$FN" --query FunctionArn --output text >/dev/null

echo "==> Role: may call that one function and nothing else"
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --description "Lets the journeys timer call the admin API function" \
    --assume-role-policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"scheduler.amazonaws.com\"},\"Action\":\"sts:AssumeRole\",\"Condition\":{\"StringEquals\":{\"aws:SourceAccount\":\"$ACCOUNT\"}}}]}" >/dev/null
  sleep 10   # a new role takes a moment before it can be used
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name call-admin-api \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"lambda:InvokeFunction\",\"Resource\":\"$FN_ARN\"}]}"

echo "==> Every 15 minutes"
if aws scheduler get-schedule --name "$NAME" >/dev/null 2>&1; then
  echo "it is there already"
else
  # the input is the one shape the function takes as the timer (services/admin/src/journeys.mjs, isTimer).
  # No retries: the next look does what this one missed.
  aws scheduler create-schedule --name "$NAME" --schedule-expression "rate(15 minutes)" --flexible-time-window Mode=OFF \
    --description "Email journeys: look who is due" \
    --target "{\"Arn\":\"$FN_ARN\",\"RoleArn\":\"arn:aws:iam::$ACCOUNT:role/$ROLE\",\"Input\":\"{\\\"source\\\":\\\"flexmywork.schedule\\\",\\\"job\\\":\\\"journeys\\\"}\",\"RetryPolicy\":{\"MaximumRetryAttempts\":0,\"MaximumEventAgeInSeconds\":600}}" >/dev/null
fi
echo "==> Done. The Journeys page shows when the timer last looked."
