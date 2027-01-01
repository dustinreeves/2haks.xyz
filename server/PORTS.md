# Port registry

Apps listen on 127.0.0.1 only (never 0.0.0.0: Docker-published ports skip UFW).
Caddy runs on the host and forwards each subdomain to its port.
Take the next free number, add a row here, and append (never replace) your block in /etc/caddy/Caddyfile.

| Port | App | Service | Subdomain |
|---|---|---|---|
| 8001 | showcase | web (nginx) | projects.2haks.xyz |
| 8002 | showcase | api | projects.2haks.xyz/api/* |
| 8101 | pixel | app | pixel.2haks.xyz |
| 8102 | bossbuilder | web (nginx) | bossbuilder.2haks.xyz |
| 8103 | bossbuilder | api | bossbuilder.2haks.xyz/api/* |
| 8201 | quiz | web (nginx) | quiz.2haks.xyz |
| 8202 | quiz | api | quiz.2haks.xyz/api/* |
| 8301 | portal | web (nginx) | portal.2haks.xyz |
| 8302 | portal | api | portal.2haks.xyz/api/* |
| 8401 | gundesigner | web (nginx) | gundesigner.2haks.xyz |
| 8402 | gundesigner | api | gundesigner.2haks.xyz/api/* |
| 8501 | podcasts | web (nginx) | podcasts.2haks.xyz |
| 8502 | podcasts | api | podcasts.2haks.xyz/api/* |
| 8601 | (private site) | web (nginx) | not listed |
| 8602 | (private site) | api | not listed |
| 8701 | trendy | web (nginx) | trendy.2haks.xyz (not live yet) |
| 8702 | trendy | api | trendy.2haks.xyz/api/* (not live yet) |
| 8801 | trippsdelivery | web (nginx) | trippsdelivery.2haks.xyz |
| 8802 | trippsdelivery | api | trippsdelivery.2haks.xyz/api/* |
| 8901 | firepong | web (nginx) | firepong.2haks.xyz |
| 8902 | firepong | api | firepong.2haks.xyz/api/* |
| 9001 | firesnake | web (nginx) | firesnake.2haks.xyz |
| 9002 | firesnake | api | firesnake.2haks.xyz/api/* |
| 9101 | firebreakout | web (nginx) | firebreakout.2haks.xyz |
| 9102 | firebreakout | api | firebreakout.2haks.xyz/api/* |
| 9201 | fireracer | web (nginx) | fireracer.2haks.xyz |
| 9202 | fireracer | api | fireracer.2haks.xyz/api/* |
| 9301 | firetetris | web (nginx) | firetetris.2haks.xyz |
| 9302 | firetetris | api | firetetris.2haks.xyz/api/* |
| 9401 | fireflappy | web (nginx) | fireflappy.2haks.xyz |
| 9402 | fireflappy | api | fireflappy.2haks.xyz/api/* |
| 9501 | fireasteroids | web (nginx) | fireasteroids.2haks.xyz |
| 9502 | fireasteroids | api | fireasteroids.2haks.xyz/api/* |
| 9601 | firememory | web (nginx) | firememory.2haks.xyz |
| 9602 | firememory | api | firememory.2haks.xyz/api/* |
| 9701 | firedodge | web (nginx) | firedodge.2haks.xyz |
| 9702 | firedodge | api | firedodge.2haks.xyz/api/* |
| 9801 | fireember | web (nginx) | fireember.2haks.xyz |
| 9802 | fireember | api | fireember.2haks.xyz/api/* |
| 9901 | backrooms | web (nginx) | backrooms.2haks.xyz |
| 9902 | backrooms | api | backrooms.2haks.xyz/api/* |
| 10001 | firechess | web (nginx) | firechess.2haks.xyz |
| 10002 | firechess | api | firechess.2haks.xyz/api/* |
| 10101 | arcade | web (nginx) | arcade.2haks.xyz |
| 10201 | wip | api | 2haks.xyz/api/wip/* |
| 49374 | opencode | opencode serve --service (host, user dustin) | opencode.2haks.xyz |
