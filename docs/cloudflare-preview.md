# Protected review on Cloudflare Pages

Use Cloudflare Pages on the Free plan and Cloudflare Zero Trust on the Free plan. Keep the Custom domains tab empty for this project until launch approval. The existing owner-only Sites review remains available during setup.

## Connect GitHub and create the project

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/) and choose the Righteous Society account. Open **Workers & Pages → Create application**, follow the **Get started** or **Continue to Pages** link, then choose **Import an existing Git repository**.
2. Select **GitHub**. If asked to install **Cloudflare Workers and Pages**, choose **Only select repositories**, authorize `Righteousohio/Website`, then select that repository and choose **Begin setup**.
3. Choose an available project name such as `righteous-society-review`. Set **Production branch** to `main`, **Framework preset** to **None**, **Root directory** to the repository root (leave blank), and **Build output directory** to `dist`. The current `main` contains only the baseline. Use this temporary build command so the initial deployment contains a generic holding page.

   ```sh
   mkdir -p dist && printf '%s\n' '<!doctype html><html lang="en"><meta charset="utf-8"><title>Preview setup</title><h1>Preview setup</h1></html>' > dist/index.html
   ```

4. Choose **Save and Deploy**. In the new project, open **Settings → Build → Branch control**. Turn off automatic production deployments and set preview branches to **None** while setting up Access.

[Cloudflare GitHub integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/) · [Branch deployment controls](https://developers.cloudflare.com/pages/configuration/branch-build-controls/)

## Protect both Cloudflare hostnames

1. If prompted to set up Cloudflare Zero Trust, select its Free plan. In the Pages project, open **Settings → General → Enable access policy**.
2. Select **Manage** on the generated policy. In **Zero Trust → Access controls → Applications**, select the generated application, choose **Configure**, and remove the wildcard from **Public hostname → Subdomain**. Save. This covers the exact project hostname (`<project>.pages.dev`).
3. Return to the Pages project's **Settings → General** and enable the Access policy again. In Access, confirm both applications exist for `<project>.pages.dev` and `*.<project>.pages.dev`.
4. Review both policies. Keep an **Allow** rule for approved reviewer emails or use your existing approved identity provider. Enable **One-time PIN** as a login method if reviewers will sign in by email. Check that neither application has a **Bypass** rule or a broad public allow rule. In a signed-out private window, confirm the exact project hostname requires authentication before continuing.

[Cloudflare Pages preview protection](https://developers.cloudflare.com/pages/configuration/preview-deployments/) · [Protect the production hostname too](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain)

## Deploy the review branch

1. Open the Pages project's **Settings → Build**. Set the real build command to `npm run build`, keep the output directory `dist`, and set `NODE_VERSION` to `24` in the preview build environment under **Settings → Variables and Secrets**. Pages installs dependencies using the checked-in npm lockfile.
2. Under **Branch control**, select **Custom branches** for automatic preview deployments and include only `phase-1/brand-review`. Leave automatic production deployments off.
3. To trigger the first Git build, push a new commit on the review branch. A setup-only commit works if there are no source edits. Run the following from a local clone with GitHub write access.

   ```sh
   git fetch origin
   git switch phase-1/brand-review
   git pull --ff-only
   git commit --allow-empty -m "Trigger protected Cloudflare review build"
   git push origin phase-1/brand-review
   ```

4. Open the Cloudflare project's **Deployments** tab. Find the successful **Preview** build for that branch and copy its URL. In a signed-out private window, test the exact project hostname, the branch preview alias, and the unique deployment URL. Each should display a sign-in screen or deny access. Then sign in with an allowed account and confirm the website and THE GUIDE load.
5. Share only the protected preview URL with approved reviewers. Keep the official domain out of **Custom domains**, and leave its DNS records alone until final approval.

[Build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Node version](https://developers.cloudflare.com/pages/configuration/build-image/)
