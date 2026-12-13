# Online server

One rented Linux server runs the whole game: the rules (Nakama), the database (Postgres), HTTPS (Caddy) and a
database copy every 6 hours.

## What to rent
- Ubuntu 24.04, 4 vCPU, 8 GB RAM, 60 GB disk or more, in Jakarta or Singapore. 2 vCPU and 4 GB is enough for a small test.
- A domain name, with an A record (for example `game.example.com`) to the server's IP address.
- Firewall: open 22 (SSH), 80 and 443 only.

## Start it
1. On the Mac: `./pack.sh`, then copy `crown-server.tgz` to the server (`scp crown-server.tgz user@server:`).
2. On the server: install Docker (docs.docker.com/engine/install/ubuntu), then
   `mkdir crown && tar -xzf crown-server.tgz -C crown && cd crown && ./setup.sh game.example.com && docker compose up -d`
3. Copy `.env` to a safe place. It holds every password.
4. On the Mac: `node check_online.mjs https://game.example.com <SERVER_KEY from .env>`. Every line must say PASS.
5. Build the game for it: `AndroidBuild.BuildOnlineApk` with `COD_ONLINE_HOST` and `COD_ONLINE_KEY`.

## Daily work
- Update: `./pack.sh`, copy, unpack over the old files (`.env` and `backups` stay), `docker compose up -d`, then
  `docker compose restart nakama`. Players wait a few seconds.
- Game masters: put their account ids in `MODERATORS` in `.env`, then `docker compose up -d`.
- Admin console: `ssh -L 7351:127.0.0.1:7351 user@server`, then open http://127.0.0.1:7351.
- Backups: `docker compose logs backup`, files in `backups/`. **Copy them to another place too**: a copy on the same
  server does not help when that server is lost. Old copies are not removed by themselves, so watch the space (`df -h`).
- Go back to a copy: `./restore.sh backups/<file>.dump`. The data from before is kept in the database `before_<time>`.

## Not here yet
A second server if this one fails, alerts to a phone, a push service, and a load test on the rented server.
