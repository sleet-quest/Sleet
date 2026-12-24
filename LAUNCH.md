# Launch

The steps in order, how to check each one, and how to go back. Secrets go from your password manager into Vercel, never into a chat, a screenshot or git.

The contracts are already on Robinhood Chain (4663) and stay as they are: nothing below redeploys them. They are unaudited.

| Contract | Address |
|---|---|
| SleetClock | `0x41002cf6189e348394948fAf10b1ab472fbC81ff` |
| SleetRegistry | `0x613BA02a83f67FB47Ba8B7599368b4809B877753` |
| SleetVaultFactory | `0x02a95344916a75c3822A6e2618d081f4495EE6Dd` |

`YOUR-DOMAIN` below is the final domain, for example `sleet.example`. Choose now whether it has `www`, and use that one form everywhere. The other form should redirect to it.

## 1. Before Vercel

1. Run `npm test` and `npm run build`. Both must pass.
2. Run `node --env-file=.env.local scripts/check-db.mjs` and `node --env-file=.env.local scripts/check-data-api.mjs`. Every line must say pass.
3. In Neon, make a second branch called `preview` from the main one. Reset the password of `sleet_app` on that branch, so the two passwords differ.

**Check:** Neon lists two branches, and the pooled connection strings have different hosts.

## 2. Vercel project

1. Import `sleet-quest/Sleet`. The root directory is the top of the repository, the framework is Next.js, and the build settings stay as they are.
2. Add the variables below before the first deployment. Pick the type Secret for the ones marked secret.
3. `vercel.json` already puts the functions in `iad1`, beside the database, and sets the daily cron.

| Variable | Secret | Production | Preview |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | | `https://YOUR-DOMAIN`, no slash at the end | the fixed address of one preview branch, set for that branch only |
| `NEXT_PUBLIC_REOWN_PROJECT_ID` | | your Reown project id | the same |
| `NEXT_PUBLIC_RPC_URL` | | `https://rpc.mainnet.chain.robinhood.com` | the same |
| `NEXT_PUBLIC_CLOCK_ADDRESS` | | SleetClock above | the same |
| `NEXT_PUBLIC_REGISTRY_ADDRESS` | | SleetRegistry above | the same |
| `NEXT_PUBLIC_FACTORY_ADDRESS` | | SleetVaultFactory above | the same |
| `NEXT_PUBLIC_START_BLOCK` | | `145101433` | the same |
| `NEXT_PUBLIC_TOKEN_ADDRESS` | | leave out until there is a token | leave out |
| `DATABASE_URL` | yes | pooled string of the main Neon branch, user `sleet_app` | pooled string of the `preview` branch, user `sleet_app` |
| `RATE_LIMIT_SECRET` | yes | 64 random characters | 64 other random characters |
| `CRON_SECRET` | yes | 64 random characters | 64 other random characters |
| `RPC_URL` | yes | leave out for the public RPC, or your own RPC with its key | leave out |
| `NEON_AUTH_JWKS_URL` | | from Neon Auth on the main branch | from Neon Auth on the `preview` branch |
| `OPS_EMAILS` | yes | the operator's email; commas between several | the same |

Leave these out of Vercel:

- `OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_ACCESS_ID`, `OLLAMA_ACCESS_SECRET`. **Ollama is off on Vercel.** A Vercel function cannot reach a model on your computer. Without these, the fixed rules read the sentence and the page says so.
- `NEON_DATA_API_URL`. Only `scripts/check-data-api.mjs` uses it, on your computer.

Good to know:

- To make a random secret without showing it: `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" | clip` puts one on the Windows clipboard.
- A changed variable does nothing until you redeploy. The `NEXT_PUBLIC_` ones are built into the pages.
- A private RPC with a key belongs in `RPC_URL`, never in `NEXT_PUBLIC_RPC_URL`. The browser's security policy in `next.config.mjs` also blocks every RPC except the public one.
- Sign-in, sync, the assistant and the paper run answer `wrong_site` on any address other than `NEXT_PUBLIC_SITE_URL`. That is why a preview works fully only on its one fixed address.

**Check:** the first deployment is green, and its functions show the region `iad1`. A missing variable does not stop the build: the routes that need it answer `server_error`, and the runtime log names it ("DATABASE_URL is not set"). `/api/status` proves the database, and signing in on `/paper` proves `RATE_LIMIT_SECRET`.

## 3. Domain

1. In Vercel, open Settings, then Domains, and add `YOUR-DOMAIN`. Set the DNS records Vercel shows.
2. Make sure `NEXT_PUBLIC_SITE_URL` for Production is exactly `https://YOUR-DOMAIN`. If you changed it, redeploy.
3. The site sends an HSTS header with `includeSubDomains`. For two years, browsers will open every subdomain of this domain over https only. Check that no other subdomain needs plain http.

**Check:** `https://YOUR-DOMAIN/robots.txt` and `/sitemap.xml` show your domain, not `localhost`. The other form of the domain redirects.

## 4. Reown allowlist

At dashboard.reown.com, open the project and find its domain allowlist. Add `https://YOUR-DOMAIN` and the preview address. An empty list lets any site use your project id. A change takes about 15 minutes.

**Check:** on the live site, press Connect wallet, choose WalletConnect, and see the QR code. The wallet on your phone shows the name Sleet and your domain without a warning. The browser console has no red line about "Content Security Policy" or "origin not allowed".

## 5. Neon Auth, for /ops only

In the Neon console, open Auth, then Configuration, then Domains, on the main branch. Add `https://YOUR-DOMAIN`, with the protocol and no slash at the end. On the `preview` branch, add the preview address. Do not add `https://*.vercel.app`: that would trust every site on Vercel.

**Check:** open `https://YOUR-DOMAIN/ops`, enter the operator's email, and type in the code that arrives. The numbers show. Another email gets the same answer on the page and no code.

## 6. The daily cron

`vercel.json` calls `/api/cron/index` once a day in the hour after 21:30 UTC. Vercel sends `CRON_SECRET` with it. Crons run only on Production, and on the free plan the minute is not exact. Vercel does not repeat a failed run; the next visit to the agents pages also starts the indexer when its copy is older than 10 minutes.

**Check:**

1. `https://YOUR-DOMAIN/api/cron/index` in a browser answers `not_allowed`.
2. In Vercel, the project's Cron Jobs list shows the job. Its logs show status 200 after the first run. A 401 means `CRON_SECRET` changed without a redeploy.
3. `/ops` shows when the cron last ran.
4. `https://YOUR-DOMAIN/api/status` shows a block and a small `lagMinutes`.

## 7. A small real wallet test

Use a wallet you made for this and an amount you can lose. The contracts are unaudited. You sign each step yourself. Read what the wallet shows before each one.

1. Connect on the live site. Check the domain in the wallet.
2. Create a vault, or open yours. Compare its factory with the address above on Blockscout.
3. Deposit 0.001 ETH. The balance on the page and on Blockscout must agree.
4. Add a second wallet of yours as the agent: 0.0002 ETH a spend, 0.0004 a day, 0.0004 in total, 1 day, with one more address of yours on its list.
5. Press Freeze the vault. Run `sleet check` or the check from the docs: it must say the vault is frozen. Unfreeze it.
6. Withdraw everything to the owner's wallet. The vault shows 0 ETH.
7. Revoke the agent.
8. Sign in on `/paper`, make a paper agent, send one call, and revoke its key.

**Check:** every step shows in the vault's history with a Blockscout link, and the owner's wallet has the money back, less network fees.

## 8. Open it

1. Look at the front page, `/app`, `/agents`, `/paper` and `/docs` on a phone.
2. Paste the address into a chat app. The share image and the title appear.
3. Look at the runtime logs in Vercel after an hour. They should have no repeated errors.

The npm packages are separate. Until you publish them, `/docs/tools` tells people how to run both from source.

## If something goes wrong

| What | What to do |
|---|---|
| A bad deployment | In the Production Deployment tile, press Instant Rollback, choose the last good one, and confirm. The free plan can go back only one deployment. |
| After a rollback | Vercel stops putting new pushes live. Fix the code, push, then promote the new deployment by hand to turn that on again. |
| A bad variable | A rollback does not change variables in the settings, and the old build keeps the values it had. Correct the variable, then redeploy. |
| A leaked `DATABASE_URL` | Reset the password of `sleet_app` in Neon, put the new string in Vercel, redeploy. |
| A leaked `CRON_SECRET` or `RATE_LIMIT_SECRET` | Put in a new one and redeploy. Do not roll back to a build with the old one. |
| Everybody must be signed out | In the Neon SQL Editor: `DELETE FROM sleet.sessions;` |
| Damaged data | In Neon, restore the branch to an earlier time. The chain record can also be read again from the start block; paper agents and calls exist only in the database. |
| The site is down | Vaults keep working without it. An owner can call `withdraw` and `setFrozen` in Remix, with the vault's address and the ABI from `data/abi/SleetVault.json`. |
| A fault in a contract | It cannot be patched or rolled back. Tell owners to withdraw, and empty the three `NEXT_PUBLIC_..._ADDRESS` variables and redeploy, so the site takes no new deposits. Owners then withdraw in Remix. |

## Every year: the calendar

**The calendar ends on 31 December 2027 at 21:00 UTC.** Without new sessions, every vault stays in deep freeze from then on. Owners can still withdraw. Put a reminder in your calendar for 1 November 2027.

1. Take the 2028 holidays and early closes from the NYSE website. Do not guess them.
2. Make the open and close times in unix seconds, New York time, in the shape of `contracts/REMIX_SESSIONS.txt`: up to 66 sessions a batch, in time order, the first one after the last close above.
3. Add the same sessions to the end of `data/sessions.json`. In `tests/db-auth.test.mjs`, the line that expects 1 February 2028 to be `deep` must now expect `thaw`. Run `npm test`.
4. In Remix, load SleetClock at its address with the clock owner's wallet, and call `addSessions` once for each batch. **A session can never be changed or removed**, so compare the first and last date of each batch before you sign.
5. Push the new `data/sessions.json`, so the site and the contract agree.

**Check:** on the front page, press Read the clock. The phase and the number of sessions must match.

Keep the clock owner's wallet safe until then. Without it, nobody can add sessions.
