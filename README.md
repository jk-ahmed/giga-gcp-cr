<!--
Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
-->

<img align="left" width="150" src="assets/logo.png" alt="logo" />

# GIGA: Gemini Insights Generation Analysis

[![GitHub last commit](https://img.shields.io/github/last-commit/google-marketing-solutions/giga)](https://github.com/google-marketing-solutions/giga/commits)

**Disclaimer: This is not an official Google product.**

[Overview](#overview) •
[Challenge Addressed](#challenge-addressed) •
[Outcome & Impact](#outcome--impact) •
[Services Used](#services-used) •
[Limitations](#limitations) •
[Prerequisites](#prerequisites) •
[Get Started](#get-started) •

## Latest Updates

- **May 2026:** Initial version of GIGA on Google Cloud Run.
- **April 2026:** Account ID selector for Google Ads Manager accounts and added multi-select growth metrics.
- **March 2026:**
  - Agentic Insights Follow-up to power dynamic, ongoing chat analysis functionality.
  - Geographic features including support for location and language criterion lookups using Gemini.
  - [Copy Cat](https://github.com/google-marketing-solutions/copycat) format for campaign output generation.
- **February 2026:** Introduced user-specific property management to allow individual overrides of the Ads Account ID and Developer Token.
- **January 2026:** Added an option to specify the output language for generated insights.
- **December 2025:** Added performance metrics for campaign creation and introduced Dark Mode.
- **November 2025:** Added a direct "Export to Sheet" functionality for generated insights and keyword trends. Allowed customization of growth metrics (YoY, MoM, Last Month vs Average).

## Overview

GIGA is an AI-powered keyword intelligence and campaign generation tool. It
discovers trending search terms, clusters keywords semantically using Gemini,
and generates actionable insights and campaign recommendations to help advertisers
optimize their marketing strategies.

<p align="center">
  <img src="assets/screencast_demo_data.gif" alt="Demo Screencast" width="600"/>
</p>

_Please note: Search volume and other metrics are randomized for demonstration purposes._

## Challenge Addressed

Clients want to stay ahead of current search/keyword trends and capitalize on them quickly. Up-to-date insights into search trends are crucial for optimizing ad campaigns and driving sales in key product categories.

## Outcome & Impact

GIGA provides a clustering of all keyword ideas related to the input topic keywords. The solution also provides an insights summary page and recommendations for campaigns to create in order to capture current trending topics.

This provides clients with actionable, strategic insights for making marketing decisions and helps them create campaigns based on these insights.

Explore the search volume history of your seed keywords:

<p align="center">
  <img src="assets/explore_search_volume.png" alt="Explore Search Volume" width="400"/>
</p>

Analyze generated clusters to identify trending topics:

<p align="center">
  <img src="assets/explore_clusters.png" alt="Explore Clusters" width="400"/>
</p>

Inspect trending keywords:

<p align="center">
  <img src="assets/trends.png" alt="Explore Clusters" width="400"/>
</p>

## Services Used

This project utilizes the following Google services:

- **[Vertex AI](https://cloud.google.com/vertex-ai/docs):** Used for generating intelligent insights and clustering keywords using Gemini models.
- **[Google Ads API (Keyword Planner)](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas):** Used for fetching keyword ideas, search volumes, and historical metrics.

## Limitations

- **[Keyword Idea Service](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas):** This service provides data based on full months. Consequently, data for the current month is not yet available; it becomes accessible only after the month has concluded. Additionally, there is a ≈10 days delay (e.g. on 10th March, data for complete February will be available).
- **[Keyword Volume](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-keyword-ideas#historical_metrics):** Please note that keyword volume figures are rounded.

## Prerequisites

- **Google Ads API access on your Google Cloud project:** Since September 9, 2026 Google Ads developer tokens are sunset (optional and ignored by the API). Access is determined by the access level of the Cloud project that owns your OAuth client. Apply for **Explorer**, **Basic** or **Standard** access on the project's [Google Ads API overview page](https://console.cloud.google.com/apis/library/googleads.googleapis.com) ("Test" access only works on test accounts). See [developer token sunset](https://developers.google.com/google-ads/api/docs/get-started/dev-token).
- Google Cloud Project with [Vertex AI](https://cloud.google.com/vertex-ai) enabled

## Get Started

To get started with GIGA, clone the repository and copy `configuration.env.template` to `configuration.env` and add all necessary information.

### Obtaining a Google Ads Refresh Token

The Google Ads agent in GIGA authenticates with an OAuth refresh token created from an OAuth client in your GCP project; no developer token is needed. The API access level (see Prerequisites) is tied to that GCP project, so team members who need different access levels must use OAuth clients from different GCP projects. This does not affect shared BigQuery data or other GCP resources.

First navigate to your desired project in GCP, enable the [Google Ads API](https://console.cloud.google.com/apis/library/googleads.googleapis.com) then follow the steps below.

> Note: The Google Ads user that authorizes the refresh token must have access to the Google Ads account whose ID you set as `GOOGLE_ADS_CUSTOMER_ID`.

#### Step 1: Configure OAuth Consent Screen

1. Go to the [OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent) page in the Google Cloud Console.
2. Choose **External** for the User Type and click **Create**.
3. Enter **GIGA** as the **App name**.
4. Enter your email address for the **User support email**.
5. Click **Save and Continue** through the rest of the sections.

#### Step 2: Create OAuth Client ID

1. Go to the [Credentials](https://console.cloud.google.com/apis/credentials) page.
2. Click **+ Create Credentials** and select **OAuth client ID**.
3. Select **Web application** as the **Application type**.
4. Enter **GIGA Google Ads OAuth Client** as the **Name**.
5. Add the following URI under **Authorized redirect URIs**: `https://developers.google.com/oauthplayground`
6. Click **Create**.
7. A dialog will appear showing your **Client ID** and **Client Secret**. Click **Download JSON** to have a persistent version of the settings.

#### Step 3: Obtain an OAuth Refresh Token

1. Navigate to the [OAuth Playground](https://developers.google.com/oauthplayground/#step1&scopes=https%3A//www.googleapis.com/auth/adwords&url=https%3A//&content_type=application/json&http_method=GET&useDefaultOauthCred=checked&oauthEndpointSelect=Google&oauthAuthEndpointValue=https%3A//accounts.google.com/o/oauth2/auth&oauthTokenEndpointValue=https%3A//oauth2.googleapis.com/token&includeCredentials=unchecked&accessTokenType=bearer&autoRefreshToken=unchecked&accessType=offline&forceAprovalPrompt=checked&response_type=code)
2. On the right-hand-side in the **OAuth 2.0 Configuration**
   * Select "Server-side" **OAuth flow**
   * Select "Google" as the **OAuth endpoint**
   * Enter your OAuth Client ID and secret (Step 2.7 above)
3. On the left-hand-side in **Select & authorize APIs**
   * Add https://www.googleapis.com/auth/adwords
   * Click **Authorize APIs** and complete the popup OAuth flow
4. In the new screen on the left-hand-side, click **Exchange authorization code for tokens**
5. Copy the resulting JSON in the **Request/Response** view and save it locally to have a persistent version of the settings.

## Run locally

Run the server locally

```bash
sh bin/run_local.sh
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Deploy

This deploys GIGA on Cloud Run and uses Identity Aware Proxy (IAP) for authentication so that only authenticated users can access the app.
The app has no login of its own, so do not deploy it with `--allow-unauthenticated` unless IAP is enabled.

```sh
bash bin/deploy.sh
```

The deploy script stores the OAuth client secret and refresh token in Secret Manager, deploys with `--iap --no-allow-unauthenticated`
and grants `roles/iap.httpsResourceAccessor` on the service to the members in `IAP_ACCESS_MEMBERS`
(by default only the deploying user). Set `SKIP_LOCAL_BUILD=1` to skip the local `npm ci`/`npm run build` check (e.g. on Cloud Shell with a small home disk).

After deployment is done, you'll see a link to the deployed app in the terminal output.


## Deploy with a Cloud Build trigger

`cloudbuild.yaml` builds the image and deploys it to Cloud Run on every push to `main` (public, protected by the app's own login page). Defaults for project, region, service name and Google Ads IDs are in the `substitutions` block and can be overridden in the trigger.

One-time setup:

1. **Secrets.** In Secret Manager create three secrets named `<service>-ads-client-secret`, `<service>-ads-refresh-token` and `<service>-app-login-password` (default service name `giga-app`) holding the OAuth client secret, the Google Ads refresh token and the login password.
2. **Runtime access to the secrets.** Grant the runtime service account (`giga-app@<project>.iam.gserviceaccount.com`) `Secret Manager Secret Accessor`, ideally only on those three secrets (or with an IAM condition on names starting `giga-app-`) because the project may hold other secrets.
3. **Build service account.** Create the trigger (Cloud Build > Triggers > Create, repository connection, branch `^main$`, configuration file `cloudbuild.yaml`) and choose a service account with `Cloud Run Admin`, `Artifact Registry Writer` and `Logs Writer`. That account also needs `Service Account User` on the runtime service account.
4. Push to `main` (or run the trigger manually) and open the service URL from the build log.

Local `bin/deploy.sh` still works as an alternative; set `SKIP_API_ENABLE=1` to skip the slow API enablement.
