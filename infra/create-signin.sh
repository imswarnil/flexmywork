#!/usr/bin/env bash
# Creates the sign-in for Flexmywork, once, by hand: one Cognito user pool in Mumbai.
# - Nobody can sign up by themselves: accounts are created by the owner only (until the product opens).
# - Every sign-in needs the password AND a code sent by email.
# - Two app clients, one for app.flexmywork.com and one for admin.flexmywork.com (no client secret: they are web pages).
# - Groups `owner` and `admin`: the admin site only lets people in those groups through.
# It prints the ids the two sites need. None of them is a secret.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
PREFIX="${SIGNIN_PREFIX:-flexmywork}"   # the sign-in pages live at https://$PREFIX.auth.ap-south-1.amazoncognito.com

# run again after a failure with POOL=<id> to carry on with the pool that already exists
if [ -z "${POOL:-}" ]; then
POOL=$(aws cognito-idp create-user-pool --pool-name flexmywork \
  --username-attributes email --auto-verified-attributes email \
  --user-pool-tier ESSENTIALS --deletion-protection ACTIVE \
  --admin-create-user-config AllowAdminCreateUserOnly=true \
  --policies "PasswordPolicy={MinimumLength=12,RequireUppercase=true,RequireLowercase=true,RequireNumbers=true,RequireSymbols=false,TemporaryPasswordValidityDays=3}" \
  --account-recovery-setting "RecoveryMechanisms=[{Priority=1,Name=admin_only}]" \
  --email-configuration "EmailSendingAccount=DEVELOPER,SourceArn=arn:aws:ses:ap-south-1:$ACCOUNT:identity/flexmywork.com,From=Flexmywork <noreply@flexmywork.com>" \
  --query UserPool.Id --output text)
fi

aws cognito-idp set-user-pool-mfa-config --user-pool-id "$POOL" --mfa-configuration ON \
  --email-mfa-configuration '{"Message":"Your Flexmywork sign-in code is {####}","Subject":"Your Flexmywork sign-in code"}' >/dev/null

aws cognito-idp create-group --user-pool-id "$POOL" --group-name owner --description "The owner" >/dev/null
aws cognito-idp create-group --user-pool-id "$POOL" --group-name admin --description "People who may open the admin panel" >/dev/null
aws cognito-idp create-user-pool-domain --user-pool-id "$POOL" --domain "$PREFIX" >/dev/null

client() { # name, hours a sign-in lasts
  aws cognito-idp create-user-pool-client --user-pool-id "$POOL" --client-name "$1" --no-generate-secret \
    --allowed-o-auth-flows-user-pool-client --allowed-o-auth-flows code --allowed-o-auth-scopes openid email \
    --supported-identity-providers COGNITO --prevent-user-existence-errors ENABLED --enable-token-revocation \
    --callback-urls "https://$1.flexmywork.com/" --logout-urls "https://$1.flexmywork.com/" \
    --explicit-auth-flows ALLOW_USER_SRP_AUTH ALLOW_REFRESH_TOKEN_AUTH \
    --token-validity-units AccessToken=minutes,IdToken=minutes,RefreshToken=hours \
    --access-token-validity 60 --id-token-validity 60 --refresh-token-validity "$2" \
    --query UserPoolClient.ClientId --output text
}
APP=$(client app 720)      # the app: stay signed in for 30 days
ADMIN=$(client admin 8)    # the admin panel: sign in again every working day

echo "pool=$POOL  app-client=$APP  admin-client=$ADMIN  sign-in=https://$PREFIX.auth.ap-south-1.amazoncognito.com"
