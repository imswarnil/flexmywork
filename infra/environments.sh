# Where each environment of the marketing site lives. Nothing here is secret.
# Sourced by scripts/deploy-web.sh, locally and in GitHub Actions.
AWS_REGION=ap-south-1
case "$1" in
  production)
    BUCKET=flexmywork-web-424052746059
    DISTRIBUTION=E3NYV6QR2SS78M
    URL=https://d3qanum1ftbksl.cloudfront.net
    ;;
  staging)
    BUCKET=flexmywork-web-staging-424052746059
    DISTRIBUTION=E6A7N09RR3B5J
    URL=https://d5iuajm8yhbwa.cloudfront.net
    ;;
  *) echo "usage: $0 staging|production" >&2; exit 2 ;;
esac
