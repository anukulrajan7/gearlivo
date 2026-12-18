# spikes/storage-put

Throwaway spike (never promoted). Settles how evidence photos are uploaded (EVD v1: one presigned PUT) and which S3-compatible store the docker stack and CI use. Result: [RESULT.md](RESULT.md).

Runs RustFS and Garage in Docker, then drives each from Chromium (Playwright) at origin `http://localhost:5173`.

## Run

```sh
cd spikes/storage-put && npm install && npm run all
```

`npm run all` starts both stores (`docker-compose.yml`, host ports 19000 and 19001, 127.0.0.1 only), sets up Garage (`setup-garage.sh`), runs `run.mjs` and writes `results/results.json`. Stop with `npm run down`.

Needs Node 24, Docker and the Playwright Chromium that the repo already uses (playwright 1.66.0). This folder is outside the pnpm workspace on purpose, so use `npm`, not `pnpm`.

Optional real R2: copy `.env.example` to `.env`, fill the `R2_*` values and run `STORES=r2 node --env-file=.env run.mjs`. Without them the R2 store is skipped. Port 5173 must be free.

## Files

| File | Purpose |
|---|---|
| `docker-compose.yml`, `garage/garage.toml`, `setup-garage.sh` | the two stores |
| `stores.mjs` | store settings, S3 client, bucket CORS |
| `run.mjs` | all checks; prints PASS/FAIL per check |
| `page.html` | the browser page that does PUT and POST |
