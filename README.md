# Familienchronik – family tree app

A self-hosted family tree and people register: an interactive tree view, a searchable list of people, reports, an archive for scanned certificates, Excel and GEDCOM exchange, full backups, and an API that also works as an MCP server.

It runs on your own PC, or in the cloud on Cloudflare's free tier with Google sign-in. The user interface is in German. The German user manual is in [README.de.md](README.de.md), developer notes are in [ARCHITECTURE.md](ARCHITECTURE.md), and changes are listed in [CHANGELOG.md](CHANGELOG.md).

Built with React 19 and [vinext](https://github.com/cloudflare/vinext) on the Cloudflare Workers runtime, with D1 (SQLite) for data and R2 for uploaded files.

## Install locally

Everything stays on your machine. No account and no sign-in are needed; the app only accepts requests from `localhost`.

### Requirements

- [Node.js](https://nodejs.org) 22.13 or newer
- Git

### Windows

1. Get the code and install the dependencies. They are pinned with pnpm, so use pnpm rather than `npm install`:

   ```powershell
   git clone https://github.com/AndiPostl/familytree.git
   cd familytree
   npx --yes pnpm@10 install --frozen-lockfile
   ```

2. Double-click `Start.cmd`.

`Start.cmd` checks the Node.js version, builds the app if the source has changed, copies the current data to `Sicherungen/`, starts the app and opens `http://localhost:3000`. Close its window to stop the app. `Start.cmd dev` starts the development server with live reload instead.

### macOS and Linux

```bash
git clone https://github.com/AndiPostl/familytree.git
cd familytree
npx --yes pnpm@10 install --frozen-lockfile
npm run build
npx wrangler dev --config dist/server/wrangler.json --port 3000 --persist-to .wrangler/state
```

Then open `http://localhost:3000`. For development with live reload, run `npm run dev` instead of the last two commands.

### Your data

- On first start the app creates an invented sample family so the tree is not empty. Replace it with your own data under **Einstellungen → Daten: Export und Import**.
- The database and all uploaded files live in the folder `.wrangler/state`. It is not part of the repository. Back it up, or download a full backup (ZIP) under **Einstellungen → Komplettsicherung**.
- `Start.cmd` keeps the last ten copies of that folder in `Sicherungen/`.

## Install in the cloud

The repository contains a GitHub Actions workflow (`.github/workflows/deploy.yml`). On every push to `main` it runs the tests, builds the app and deploys it to Cloudflare Workers. It creates the database and the file storage itself if they do not exist yet.

For a family tree the Cloudflare free tier is normally enough.

### 1. Prepare Cloudflare

1. Create a [Cloudflare](https://dash.cloudflare.com) account.
2. Enable **R2** once: in the dashboard's left sidebar open *Storage & databases → R2 → Overview* and complete the checkout to add the R2 subscription. Usage within the free allowance costs nothing, but Cloudflare asks for a payment method.
3. Create an API token: select your profile icon in the top-right corner of the dashboard, then *Settings → User settings → API credentials → API tokens → Create token* (direct link: <https://dash.cloudflare.com/profile/api-tokens>). Start from the template **Edit Cloudflare Workers** and add the permission **Account → D1 → Edit**. The template covers Workers and R2 but not D1.
4. Note your **Account ID**. It is shown on the right of the *Workers & Pages* page.

### 2. Add the secrets to GitHub

Fork this repository, or push the code to a repository of your own. Then open *Settings → Secrets and variables → Actions* and add these repository secrets:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | The API token from step 1 |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID |

Without these two secrets the workflow only runs the checks and does not deploy.

### 3. Deploy

Push to `main`, or start the workflow by hand under *Actions → Test und Deployment → Run workflow*.

The address of the app is shown on the page of the workflow run, under *Annotations* and in the summary. It has the form `https://familienchronik.<your-subdomain>.workers.dev`, where `<your-subdomain>` is the workers.dev subdomain of your Cloudflare account.

At this point the app is deployed but **locked for everyone**: it answers every request with an error until sign-in is configured in the next step. Nobody can reach your data by guessing the address.

### 4. Set up Google sign-in

Do this after the first deployment: you need the address of the app from step 3.

Four values are needed. Two come from Google, two you make up yourself:

| Secret | Where it comes from |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Shown by Google when you create the OAuth client (part C) |
| `GOOGLE_CLIENT_SECRET` | Shown by Google at the same moment, **only once** (part C) |
| `SESSION_SECRET` | A random string you generate yourself (part D) |
| `ADMIN_EMAILS` | You type it: the Google addresses of the administrators, separated by commas (part D) |

**A. Create a Google Cloud project**

1. Open <https://console.cloud.google.com> and sign in with a Google account. Any account works; it does not have to be an administrator of the app.
2. Click the project selector in the top bar, then **New project**. Enter a name such as `Familienchronik` and click **Create**.
3. Make sure the new project is selected in the top bar.

**B. Register the app with Google (once per project)**

1. Open the Google Auth Platform: <https://console.cloud.google.com/auth/overview>. You also find it through the menu (☰) under *APIs & Services → OAuth consent screen*.
2. Click **Get started** and fill in the four short steps:
   - *App Information*: an app name such as `Familienchronik` (people see it on the Google sign-in page) and your address as user support email.
   - *Audience*: choose **External**. Do not choose *Personal*: it only lets your own account sign in and cannot be changed later.
   - *Contact Information*: your e-mail address.
   - *Finish*: accept the policy and click **Create**.
3. Open **Audience** in the left menu. A new app is in the publishing status *Testing*: only accounts listed on that page under **Test users** can sign in. Click **Add users** and enter every Google address that should be able to sign in – the administrators and, later, each read-only account (up to 100). For a family this is all that is needed.

   An account that is missing from this list is turned away by Google before it reaches the app, so a read-only account has to be entered in two places: here and in the app under *Einstellungen → Zugriff*.

   **Publish app** removes the list, but Google only enables that button once the *Branding* page has a homepage URL and a privacy policy URL.

**C. Create the OAuth client: client ID and client secret**

1. Open **Clients** in the left menu (<https://console.cloud.google.com/auth/clients>) and click **Create client**.
2. *Application type*: **Web application**. Give it any name.
3. Under **Authorized redirect URIs** click **Add URI** and enter the address of your app followed by `/api/auth/callback`:

   ```
   https://familienchronik.<your-subdomain>.workers.dev/api/auth/callback
   ```

   It must match exactly: `https`, no slash at the end. Leave *Authorized JavaScript origins* empty.
4. Click **Create**. Google now shows the **Client ID** (it ends in `.apps.googleusercontent.com`) and the **Client secret**. Copy both right away: the secret is not shown again later. If you lose it, open the client and add a new secret.

**D. The two values you make up yourself**

- `SESSION_SECRET`: a long random string that signs the sign-in cookies. Generate one with Node.js, which is installed already:

  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  ```

  Changing it later signs everyone out.
- `ADMIN_EMAILS`: the Google addresses of the people who may change data, separated by commas and without spaces, for example `anna@gmail.com,ben@gmail.com`.

**E. Store the four values on GitHub and deploy**

1. In your repository open *Settings → Secrets and variables → Actions*.
2. For each of the four names click **New repository secret**, enter the name exactly as written in the table above, paste the value and click **Add secret**.
3. Run the workflow again: *Actions → Test und Deployment → Run workflow*. It passes the four values on to Cloudflare as encrypted secrets. They are never stored in a file.
4. Open the address of the app and click the sign-in button. Sign in with one of the administrator accounts.

Administrators can change everything. Under **Einstellungen → Zugriff** they add further Google accounts, which get read-only access. Nobody else can sign in. While the Google app is in *Testing*, add each of these accounts as a test user as well (part B, step 3).

Google deletes OAuth clients that have not been used for six months. If sign-in stops working after a long pause, create a new client (part C) and update the two Google secrets.

### 5. Move your data to the cloud

The cloud database starts empty and is separate from the local one. To copy your data:

1. Locally: **Einstellungen → Komplettsicherung → Herunterladen**.
2. In the deployed app: **Einstellungen → Komplettsicherung → Wiederherstellen …** and choose the ZIP file.

### Custom domain

If your domain is managed in the same Cloudflare account, uncomment the `routes` line in `deploy/wrangler.jsonc` and enter your host name. Cloudflare issues the certificate. Remember to add the new address as a redirect URI at Google as well.

### Deploying from your PC instead

On Windows, `Cloud.cmd` offers a menu for the same steps without GitHub: sign in to Cloudflare, create the database and file storage, build and deploy, and store the sign-in secrets.

## Development

```bash
npm test          # unit tests
npm run lint      # oxlint
npx tsc --noEmit  # type check
npm run build     # production build into dist/
```

On Windows, `Test.cmd` runs the tests with a double-click.

## License

Apache License 2.0, see [LICENSE](LICENSE).
