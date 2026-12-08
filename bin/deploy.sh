#!/bin/bash

# Copyright 2026 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#       http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

# Usage: bash bin/deploy.sh
#
# Set SKIP_LOCAL_BUILD=1 to skip the local `npm ci` + `npm run build` check
# (the Docker image is built by Cloud Build anyway). Useful on Cloud Shell,
# whose home disk is only ~5 GB.

# Exit on error
set -e

# Navigate to project root
cd "$(dirname "$0")/.."

if [ -z "$SKIP_LOCAL_BUILD" ]; then
  npm ci

  echo "🔨 Running local build to check for TypeScript and linting errors..."
  if ! npm run build; then
    echo "❌ Build failed. Please fix the TypeScript/linting errors before deploying."
    exit 1
  fi
  echo "✅ Local build passed!"
fi

# Load configuration
if [ ! -f configuration.env ]; then
  echo "Error: configuration.env not found. Copy configuration.env.template and fill it in."
  exit 1
fi
set -a
source configuration.env
set +a

# Check if variables are set and not default
if [ -z "$GCP_PROJECT_ID" ] || [ "$GCP_PROJECT_ID" == "your-gcp-project-id" ]; then
  echo "Error: Please set your GCP_PROJECT_ID in configuration.env"
  exit 1
fi

if [ -z "$CLOUD_RUN_GCP_PROJECT_ID" ] || [ "$CLOUD_RUN_GCP_PROJECT_ID" == "your-cloud-run-gcp-project-id" ]; then
  echo "Error: Please set your CLOUD_RUN_GCP_PROJECT_ID in configuration.env"
  exit 1
fi

if [ -z "$CLOUD_RUN_REGION" ]; then
  echo "Error: Please set your CLOUD_RUN_REGION in configuration.env"
  exit 1
fi

if [ -z "$SERVICE_NAME" ]; then
  echo "Error: Please set your SERVICE_NAME in configuration.env"
  exit 1
fi

# The Google Ads developer token is NOT required anymore (sunset 2026-09-09).
for VAR in GOOGLE_ADS_CLIENT_ID GOOGLE_ADS_CLIENT_SECRET GOOGLE_ADS_REFRESH_TOKEN GOOGLE_ADS_CUSTOMER_ID; do
  VALUE="${!VAR}"
  if [ -z "$VALUE" ] || [[ "$VALUE" == your-* ]]; then
    echo "Error: Please set $VAR in configuration.env"
    exit 1
  fi
done

# Access mode: IAP (default) or public + the login page implemented in src/proxy.ts.
# The login page (src/proxy.ts) is only deployed in public mode; IAP is used otherwise.
ALLOW_UNAUTHENTICATED="${ALLOW_UNAUTHENTICATED:-false}"
if [ "$ALLOW_UNAUTHENTICATED" == "true" ]; then
  if [ -z "$APP_LOGIN_USER" ] || [ -z "$APP_LOGIN_PASSWORD" ] || [ "$APP_LOGIN_PASSWORD" == "change-me" ]; then
    echo "Error: ALLOW_UNAUTHENTICATED=true requires APP_LOGIN_USER and APP_LOGIN_PASSWORD in configuration.env"
    exit 1
  fi
  echo "⚠️  Deploying PUBLICLY (no IAP). The app is protected by the login page only."
fi

# Set the project ID
gcloud config set project "$CLOUD_RUN_GCP_PROJECT_ID"

# Enable the required services in a single call. Enabling can be very slow, so it
# can be skipped when the APIs are already on: SKIP_API_ENABLE=1 bash bin/deploy.sh
if [ "$SKIP_API_ENABLE" != "1" ]; then
  gcloud services enable \
    run.googleapis.com \
    cloudresourcemanager.googleapis.com \
    containerregistry.googleapis.com \
    cloudbuild.googleapis.com \
    secretmanager.googleapis.com \
    googleads.googleapis.com \
    --project "$CLOUD_RUN_GCP_PROJECT_ID"
else
  echo "⏭️  Skipping API enablement (SKIP_API_ENABLE=1)."
fi

# Construct the service account email
SERVICE_ACCOUNT_EMAIL="${SERVICE_NAME}@${CLOUD_RUN_GCP_PROJECT_ID}.iam.gserviceaccount.com"

# Check if the service account exists, if not run setup.sh
echo "🔎 Checking for service account: $SERVICE_ACCOUNT_EMAIL..."
if ! gcloud iam service-accounts describe "$SERVICE_ACCOUNT_EMAIL" --project="$CLOUD_RUN_GCP_PROJECT_ID" --quiet &> /dev/null; then
  echo "🤔 Service account not found. Running setup.sh..."
  bash ./bin/setup.sh
else
  echo "✅ Service account found."
fi

# Store the Google Ads secrets in Secret Manager instead of plain env vars.
store_secret() {
  local SECRET_NAME="$1"
  local SECRET_VALUE="$2"
  if gcloud secrets describe "$SECRET_NAME" --project="$CLOUD_RUN_GCP_PROJECT_ID" &> /dev/null; then
    printf '%s' "$SECRET_VALUE" | gcloud secrets versions add "$SECRET_NAME" \
      --project="$CLOUD_RUN_GCP_PROJECT_ID" --data-file=- --quiet
  else
    printf '%s' "$SECRET_VALUE" | gcloud secrets create "$SECRET_NAME" \
      --project="$CLOUD_RUN_GCP_PROJECT_ID" --replication-policy=automatic \
      --data-file=- --quiet
  fi
  # Needs secretmanager.secrets.setIamPolicy. If you only have project-level IAM rights, an
  # admin can instead grant the runtime account secretAccessor on projects/<number>/secrets/<SERVICE_NAME>-*
  # with an IAM condition; the deploy below then fails clearly if access is still missing.
  if ! gcloud secrets add-iam-policy-binding "$SECRET_NAME" \
    --project="$CLOUD_RUN_GCP_PROJECT_ID" \
    --member="serviceAccount:$SERVICE_ACCOUNT_EMAIL" \
    --role="roles/secretmanager.secretAccessor" \
    --quiet > /dev/null; then
    echo "⚠️  Could not grant access on secret $SECRET_NAME; continuing (it must be granted another way)."
  fi
}

echo "🔐 Storing Google Ads credentials in Secret Manager..."
CLIENT_SECRET_NAME="${SERVICE_NAME}-ads-client-secret"
REFRESH_TOKEN_NAME="${SERVICE_NAME}-ads-refresh-token"
store_secret "$CLIENT_SECRET_NAME" "$GOOGLE_ADS_CLIENT_SECRET"
store_secret "$REFRESH_TOKEN_NAME" "$GOOGLE_ADS_REFRESH_TOKEN"
SECRETS="GOOGLE_ADS_CLIENT_SECRET=${CLIENT_SECRET_NAME}:latest,GOOGLE_ADS_REFRESH_TOKEN=${REFRESH_TOKEN_NAME}:latest"

if [ "$ALLOW_UNAUTHENTICATED" == "true" ]; then
  LOGIN_SECRET_NAME="${SERVICE_NAME}-app-login-password"
  store_secret "$LOGIN_SECRET_NAME" "$APP_LOGIN_PASSWORD"
  SECRETS+=",APP_LOGIN_PASSWORD=${LOGIN_SECRET_NAME}:latest"
fi

# Define the image name
IMAGE_NAME="gcr.io/$CLOUD_RUN_GCP_PROJECT_ID/$SERVICE_NAME"

# Use the bucket specified in configuration.env
BUILD_BUCKET="gs://${GCP_BUCKET}"

# Build the Docker image using Google Cloud Build
gcloud builds submit --tag "$IMAGE_NAME" \
  --project "$CLOUD_RUN_GCP_PROJECT_ID" \
  --gcs-source-staging-dir="${BUILD_BUCKET}/source" \
  --gcs-log-dir="${BUILD_BUCKET}/logs"

# Set default memory if not provided in configuration.env
CLOUD_RUN_MEMORY="${CLOUD_RUN_MEMORY:-4Gi}"

# Non-secret settings only; "^@^" makes "~" the separator between KEY=VALUE pairs.
ENV_VARS="^~^GCP_PROJECT_ID=${GCP_PROJECT_ID}"
ENV_VARS+="~GCP_BUCKET=${GCP_BUCKET}"
ENV_VARS+="~GOOGLE_ADS_CLIENT_ID=${GOOGLE_ADS_CLIENT_ID}"
ENV_VARS+="~GOOGLE_ADS_CUSTOMER_ID=${GOOGLE_ADS_CUSTOMER_ID}"
ENV_VARS+="~GOOGLE_ADS_USE_PROTO_PLUS=${GOOGLE_ADS_USE_PROTO_PLUS:-True}"
[ -n "$GEMINI_THINKING_LEVEL" ] && ENV_VARS+="~GEMINI_THINKING_LEVEL=${GEMINI_THINKING_LEVEL}"
# Usage limits (see src/lib/rate-limit.ts). RATE_LIMIT_DISABLED is for local use only and is never deployed.
for VAR in $(compgen -v | grep -E "^(RATE_LIMIT_|MAX_PROMPT_CHARS)" | grep -v "^RATE_LIMIT_DISABLED$"); do
  [ -n "${!VAR}" ] && ENV_VARS+="~${VAR}=${!VAR}"
done

# IAP (default) is the authentication layer. Public mode relies on the login page in src/proxy.ts.
if [ "$ALLOW_UNAUTHENTICATED" == "true" ]; then
  ENV_VARS+="~APP_LOGIN_USER=${APP_LOGIN_USER}"
  ACCESS_FLAGS=(--no-iap --allow-unauthenticated)
else
  ACCESS_FLAGS=(--iap --no-allow-unauthenticated)
fi

# Deploy the image to Google Cloud Run.
gcloud run deploy "$SERVICE_NAME" \
  --image "$IMAGE_NAME" \
  --region "$CLOUD_RUN_REGION" \
  --project "$CLOUD_RUN_GCP_PROJECT_ID" \
  --set-env-vars="$ENV_VARS" \
  --set-secrets="$SECRETS" \
  --service-account "$SERVICE_ACCOUNT_EMAIL" \
  --memory "$CLOUD_RUN_MEMORY" \
  --max-instances "${CLOUD_RUN_MAX_INSTANCES:-2}" \
  "${ACCESS_FLAGS[@]}"

if [ "$ALLOW_UNAUTHENTICATED" == "true" ]; then
  echo "🎉 Deployed publicly with the login page. Service URL:"
  gcloud run services describe "$SERVICE_NAME" \
    --region "$CLOUD_RUN_REGION" \
    --project "$CLOUD_RUN_GCP_PROJECT_ID" \
    --format="value(status.url)"
  exit 0
fi

# Grant IAP access on this service only. Members: IAP_ACCESS_MEMBERS is a
# comma-separated list such as "user:a@x.com,group:team@x.com,domain:x.com";
# IAP_ACCESS_GROUP is kept for backwards compatibility.
MEMBERS="${IAP_ACCESS_MEMBERS:-}"
if [ -n "$IAP_ACCESS_GROUP" ]; then
  MEMBERS="${MEMBERS:+$MEMBERS,}group:$IAP_ACCESS_GROUP"
fi
if [ -z "$MEMBERS" ]; then
  CURRENT_USER=$(gcloud config get-value account 2>/dev/null)
  echo "ℹ️  No IAP_ACCESS_MEMBERS / IAP_ACCESS_GROUP set. Granting access to $CURRENT_USER only."
  MEMBERS="user:$CURRENT_USER"
fi

IFS=',' read -ra MEMBER_LIST <<< "$MEMBERS"
for MEMBER in "${MEMBER_LIST[@]}"; do
  MEMBER="$(echo "$MEMBER" | xargs)"
  [ -z "$MEMBER" ] && continue
  echo "🔑 Granting 'IAP-secured Web App User' to $MEMBER on service $SERVICE_NAME..."
  gcloud iap web add-iam-policy-binding \
    --project="$CLOUD_RUN_GCP_PROJECT_ID" \
    --resource-type=cloud-run \
    --service="$SERVICE_NAME" \
    --region="$CLOUD_RUN_REGION" \
    --member="$MEMBER" \
    --role="roles/iap.httpsResourceAccessor" \
    --quiet > /dev/null
done

echo "🎉 Deployed. Service URL:"
gcloud run services describe "$SERVICE_NAME" \
  --region "$CLOUD_RUN_REGION" \
  --project "$CLOUD_RUN_GCP_PROJECT_ID" \
  --format="value(status.url)"
