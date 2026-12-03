#!/usr/bin/env bash
# Build the site and publish it to S3 behind CloudFront.
#
# One-time AWS setup:
#   1. An S3 bucket with Block Public Access left ON (no static website hosting needed).
#   2. A CloudFront distribution whose origin is that bucket, using Origin Access
#      Control (OAC), with "Default root object" set to index.html and
#      "Redirect HTTP to HTTPS" enabled. Apply the bucket policy CloudFront offers.
#   3. Optional: a custom domain via an ACM certificate (us-east-1) and Route 53.
#
# Usage:
#   BUCKET=my-bucket DISTRIBUTION_ID=E123ABC ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

: "${BUCKET:?Set BUCKET to the S3 bucket name}"
: "${DISTRIBUTION_ID:?Set DISTRIBUTION_ID to the CloudFront distribution ID}"

# Node comes from nvm; .nvmrc pins the version.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  set +u; . "$NVM_DIR/nvm.sh"
  nvm use >/dev/null; set -u
fi
npm ci
npm run build

# Assets change rarely: cache for a day. HTML always revalidates so edits show at once.
aws s3 sync dist/ "s3://$BUCKET/" --delete \
  --exclude "*.html" \
  --cache-control "public, max-age=86400"
aws s3 sync dist/ "s3://$BUCKET/" --delete \
  --exclude "*" --include "*.html" \
  --cache-control "no-cache" \
  --content-type "text/html; charset=utf-8"

aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths "/*" \
  --query 'Invalidation.Id' --output text
