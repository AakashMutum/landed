# landed

A picture for your GitHub profile that shows the projects your code landed in.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/example-dark.svg">
  <img src="docs/example-light.svg" width="480" alt="Projects @HeartSaVioR's code landed in">
</picture>

Example made from [@HeartSaVioR](https://github.com/HeartSaVioR)'s public pull requests.

## Why another card

PyTorch, curl and Apache Spark don't use GitHub's merge button. They push your commit themselves, and GitHub marks your pull request as closed, the same as one that was turned down. Cards that only ask GitHub for merged pull requests leave all of that work out.

For the account above, 470 of 1041 pull requests that landed are marked closed.

landed finds them by looking at the commit that closed the pull request, or that names it as its source the way Node.js does. It counts only if that commit is in the same project and you are its author.

## Set it up

In your profile repository (the one named after you), add `.github/workflows/landed.yml`:

```yaml
name: landed
on:
  schedule:
    - cron: '23 4 * * *'
  workflow_dispatch:
permissions:
  contents: write
jobs:
  card:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: AakashMutum/landed@v0.1.0
      - run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add landed-*.svg
          git diff --cached --quiet || (git commit -m "update landed card" && git push)
```

Run it once from the Actions tab, then put this in your README:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="landed-dark.svg">
  <img src="landed-light.svg" width="480" alt="Projects my code landed in">
</picture>
```

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `user` | you | GitHub username |
| `limit` | `6` | how many projects to draw |
| `min-stars` | `100` | smaller projects are left out |
| `exclude` | `firstcontributions/first-contributions` | owners or owner/name, separated by commas |
| `dir` | `.` | where the pictures go |

## What it leaves out

- your own repositories
- private repositories
- commits that carry your work under someone else's name
- pull requests pushed only to a release branch, because GitHub does not record which commit closed them

Commits made with an email that is not on your GitHub account can't be matched to you either.

## License

MIT
