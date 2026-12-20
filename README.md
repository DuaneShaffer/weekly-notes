# Weekly Notes

A personal journal for recurring group discussions. Import a discussion guide's questions from a PDF, start a session each week, write notes against each question, and see what was said about the same question in earlier weeks.

It is a Progressive Web App built for iPhone. Everything is stored on the device in IndexedDB: there is no server, no account, and nothing you write leaves the device unless you export a backup.

**Use it:** https://duaneshaffer.github.io/weekly-notes/

## Install on iPhone

1. Open the link above in Safari.
2. Tap the Share button, then **Add to Home Screen**.
3. Open Weekly Notes from the Home Screen. After the first launch it works with no connection.

Installing matters: Safari may clear storage for websites that haven't been visited in a while, but not for apps added to the Home Screen. Export a backup from Settings now and then as well.

## How it works

- **Projects** hold the questions for one recurring discussion. Import them from a PDF (or paste text), then fix anything the importer got wrong before saving. Numbered lists, bullet lists, section headings and wrapped lines are recognised; scanned PDFs with no text layer can't be read, so paste the text instead.
- **Sessions** are one meeting each. Start one from the project page, then move through the questions with Previous and Next, or tap a dot to jump. Notes save as you type.
- **History**: every question shows earlier sessions' answers below the current notes, most recent first. Answers belong to one session and are never overwritten by later sessions.
- **Editing questions** keeps their IDs, so history stays attached when wording changes. Removing a question that already has answers archives it rather than deleting those answers.
- **Backup** (Settings) exports a versioned JSON file with every project, question, session and answer. Restoring validates the file first, then either merges it (the newer copy of each item wins) or replaces everything after a confirmation. The last restore can be undone.

## Development

Requires Node 20 or newer.

```sh
npm install
npm run dev        # http://localhost:5173/weekly-notes/
npm test           # unit tests: data layer, backup, PDF parsing
npm run build      # type-check and build to dist/
npm run preview    # serve the production build, service worker included
```

Pushing to `main` runs the tests and deploys `dist/` to GitHub Pages with `.github/workflows/deploy.yml`. In the repository settings, Pages must use **GitHub Actions** as its source.

### Layout

| Path | What it holds |
| --- | --- |
| `src/db/` | IndexedDB schema and all reads and writes |
| `src/backup/` | Backup file format and validation, restore and merge, export targets |
| `src/pdf/` | Text extraction with pdf.js and question detection |
| `src/pages/`, `src/components/` | Screens and shared UI |
| `src/hooks/useAutosave.ts` | Debounced saving that also flushes on navigation, page hide and app update |

### Adding Google Drive backup later

Export goes through the `BackupTarget` interface in `src/backup/targets.ts`. A Drive target that writes to the private `appDataFolder` can implement the same interface, and restore already accepts any validated `BackupFile`, so neither the data layer nor the backup format needs to change.

## Privacy

Discussion notes and source PDFs never belong in this repository. `.gitignore` excludes `*.pdf` and exported backup files as a guard.
