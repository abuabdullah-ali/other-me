# Contributing to Other Me

You can help without writing code, and without installing anything. All you need is a GitHub account.

## Without code

| You want to | Do this |
| --- | --- |
| Share a price from your city | [Fill in the price form](https://github.com/abuabdullah-ali/other-me/issues/new?template=city-price.yml) |
| Send a claim for us to check | [Fill in the claim form](https://github.com/abuabdullah-ali/other-me/issues/new?template=claim.yml) |
| Report a problem | [Fill in the problem form](https://github.com/abuabdullah-ali/other-me/issues/new?template=bug.yml) |

A price needs a link that anyone can open, and a date. We can't use a price without them.
[What a basic month includes](docs/bamietech-basic-month.md) lists the prices we need and what to leave out.

### Sending a file in your browser

1. Open the folder the file belongs in, for example [`docs`](docs).
2. Click **Add file**, then **Upload files**, and drag your file in.
3. Under **Commit changes**, write what you added in one short line.
4. Choose **Create a new branch for this commit and start a pull request**, and click **Propose changes**.
5. On the next page, click **Create pull request**.

The tests then run on their own. Wait for the green check. If you see a red cross, click it to read
what went wrong, or leave a comment and someone will help. The project lead merges the change.

To change a text file, open it, click the pencil at the top right, and finish with steps 3 to 5.

## With code

You need Node 20 or newer. There is nothing else to install.

```sh
git clone https://github.com/abuabdullah-ali/other-me.git
cd other-me
npm test
npm start        # then open http://localhost:8080
```

Work on a branch and open a pull request. The README explains [what is where](README.md#what-is-where).

Rules we don't bend:

- **Ordinary code decides the verdict.** AI may read a claim and write a postcard, nothing more.
- **Savings are private.** They are never sent to the AI or to a copy.
- **Every price names its source and date.**
- **No keys in the code.** OpenRouter is reached through the Sprites connector.
- **No npm dependencies** unless there is no sensible way around one.

## Commit messages

Start with the kind of change, then the part it touches, then what it does:

```
feat(page): add a pause button
fix(visit): delete the copies when a visit fails
data(prices): add rents for Lagos
```

We use `feat`, `fix`, `data`, `docs`, `test`, `ci` and `chore`.
