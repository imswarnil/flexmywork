# Where each environment of the marketing site and of the app lives. Nothing here is secret.
# Sourced by scripts/deploy-web.sh and scripts/deploy-app.sh, locally and in GitHub Actions.
#   BUCKET, DISTRIBUTION, URL   the marketing site
#   APP_BUCKET, APP_FOLDER      where the app's files go. On staging they are a folder of the site's own staging bucket,
#                               which the pipeline may already write to, so it needed no new rights
#   APP_MODE                    live: sign-in and the app API. sample: the made-up person, nothing sent or saved
#   APP_CLIENT                  the app's id at the sign-in service (an identifier, not a secret)
AWS_REGION=ap-south-1
case "$1" in
  production)
    BUCKET=flexmywork-web-424052746059
    DISTRIBUTION=E3NYV6QR2SS78M
    URL=https://flexmywork.com
    APP_BUCKET=flexmywork-app-424052746059
    APP_FOLDER=
    APP_DISTRIBUTION=E2QJTY9IJ5H3JA
    APP_URL=https://app.flexmywork.com
    APP_MODE=live
    APP_CLIENT=7anptoo7senphlgv70ihs3a2a8
    ;;
  staging)
    BUCKET=flexmywork-web-staging-424052746059
    DISTRIBUTION=E6A7N09RR3B5J
    URL=https://staging.flexmywork.com
    APP_BUCKET=$BUCKET
    APP_FOLDER=/_app
    APP_DISTRIBUTION=
    APP_URL=https://staging-app.flexmywork.com
    # After infra/create-staging-api.sh has run: APP_MODE=live, and the client id it prints
    APP_MODE=sample
    APP_CLIENT=
    ;;
  *) echo "usage: $0 staging|production" >&2; exit 2 ;;
esac
