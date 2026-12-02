# FitTrack AI

## Deploy on Render

This repository includes a Render Blueprint and a Dockerfile that build the React
frontend and run it with the existing FastAPI API in a single web service.

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint**, connect this repository, and apply the
   `render.yaml` Blueprint.
3. Wait for the service health check at `/api/health` to pass, then open the
   `onrender.com` URL shown in the Render dashboard and create an account.

The included Blueprint uses Render's free web-service plan and SQLite at
`/tmp/fittrack.sqlite3`. Free services have an ephemeral filesystem and spin down
when idle, so account, workout, and nutrition data can be lost when the service
restarts, spins down, or is redeployed. This is configured for a demo, not
reliable long-term storage. Upgrade to a paid service with persistent storage
before relying on it for ongoing personal data.

The local SQLite database is intentionally excluded from the Docker build and
is not uploaded by this deployment configuration.
