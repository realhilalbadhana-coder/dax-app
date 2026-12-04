# Connector token store: how saves and disconnects survive outages

Applies to `5-connectors.js` (connectors). `2-github.js` has its own store and is NOT covered here.

## Rules
1. Nothing is written to Redis until the first load of `dax:conn_tokens` has succeeded. Loads and saves retry with backoff.
2. After a successful load, Redis data and local data are merged (for each key the NEWER record wins), then pending disconnects are applied to the merged map. If local data won any key, the merged map is written back to Redis.
3. One Redis write is in flight at a time and it always carries the full merged map.
4. Tokens are encrypted with `TOKEN_KEY`. Without a usable key (missing, under 16 characters, or the old default) connections are switched off.

## Disconnects made while Redis is unreachable ("tombstones")
A disconnect is remembered as `key -> {at, v}` (time of the disconnect plus a same-millisecond order, see below) in three places:
| Place | Survives |
|---|---|
| Server memory | nothing (lost on restart) |
| `DATA_DIR/conn_tombs.json` | a process restart when the disk is kept |
| Encrypted cookie `dxd_<service>` in the user's own browser | a wiped disk or a new instance, but only if that browser comes back |

The cookie is encrypted with `TOKEN_KEY` and bound to that session and service, so it cannot be forged and cannot disconnect anyone else.
A tombstone is applied to the merged Redis + local map, and removed after a Redis write without that token has succeeded.
A token saved after the disconnect is newer and is never removed by an old tombstone or cookie.

## Ordering: time plus a per-process version
Every token record and every tombstone carries `{at, v}`:
- `at` is the wall-clock time of the save or disconnect.
- `v` is a strictly increasing per-process counter. It orders events inside one millisecond: a disconnect and a reconnect in the same millisecond get the same `at`, but the reconnect has the higher `v` and is never deleted.
Comparison is lexicographic on `(at, v)`; a record survives a tombstone only when it is strictly newer, and an exact tie goes to the disconnect.
Compatibility: records, deletion-record files and cookies written before `v` existed have no version; they compare by `at` alone, exactly as before. Old `conn_tombs.json` files (`key -> time`) are still read.
Limits of `v`: it resets on every restart, so events in different processes order by `at` (two restarts inside one millisecond are not realistic). DAX runs a single instance; two server processes writing at once would need a shared counter. The merge between Redis and the local file is per key and the newer record wins, so a stale local file can never overwrite a newer Redis token.

## Limits (be honest about these)
- **The deletion cookie expires after 30 days** (`DEL_COOKIE_DAYS` in `5-connectors.js`). If the disk was wiped AND Redis stayed unreachable for longer than 30 days, or the user's browser never returned within 30 days, nothing remembers the deletion. The old token that is still in Redis comes back, and the user has to disconnect again.
- Disk wiped and the browser never returns (cookies cleared, another device, a client that does not keep cookies): the deletion cannot be recovered.
- Between a recovery and the browser's first request, the old token can exist again for that session; the first request with the cookie removes it.
- Redis itself cannot hold the tombstone while it is down. A durable store outside Redis and the local disk would need a new service.
- Old token data is never deleted by the store logic except by an explicit user disconnect.
