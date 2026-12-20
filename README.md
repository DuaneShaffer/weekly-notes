# Weekly Notes

A personal journal for recurring group meetings. Import a discussion guide's questions from a PDF, or list the people in a prayer group, then start a session each week and write notes against each question or person. Every question and person shows what was written about them in earlier weeks.

It is a Progressive Web App built for iPhone. Everything is stored on the device in IndexedDB: there is no server, no account, and nothing you write leaves the device unless you export a backup.

**Use it:** https://duaneshaffer.github.io/weekly-notes/

## Install on iPhone

1. Open the link above in Safari (iOS 16.4 or newer).
2. Tap the Share button, then **Add to Home Screen**.
3. Open Weekly Notes from the Home Screen. After the first launch it works with no connection.

Installing matters: Safari may clear storage for websites that haven't been visited in a while, but not for apps added to the Home Screen. Export a backup from Settings now and then as well.

On iPhone, the installed app and Safari keep separate storage. Install first and use the app from the Home Screen; anything entered in Safari has to be exported and restored to appear in the app. Removing the app from the Home Screen deletes its notes.

## How it works

- **Projects** hold the questions for one recurring discussion. Import them from a PDF (or paste text), pick which pages to use, then fix anything the importer got wrong before saving. Numbered lists, bullet lists, follow-up bullets under a numbered question, section headings and wrapped lines are recognised. Scanned PDFs with no text layer can't be read, so paste the text instead. Importing more than one PDF into a project adds to its questions. A question whose text matches one the project already has reuses it, so its history stays attached when you re-import a revised guide.
- **People projects** are for groups where each person gets notes every week, such as prayers and praises. Each person is an item: step through the group person by person, and open anyone to see their entries over time. The heading above the notes defaults to "Prayers & praises" and can be renamed per project.
- **Sessions** are one meeting each. Start one from the project page, then move through the questions with Previous and Next, or tap a dot to jump. Notes save as you type.
- **History**: every question shows earlier sessions' answers below the current notes, most recent first. The note screen shows the session's date, and warns when it isn't the latest session. Answers belong to one session and are never overwritten by later sessions.
- **Editing questions or people** keeps their IDs, so history stays attached when wording or names change. Removing one that already has notes archives it: its notes stay visible in past sessions and on the project page, and the editor can bring it back.
- **Backup** (Settings) exports a versioned JSON file with every project, question, session and answer. Restoring validates the file first, then either merges it (the newer copy of each item wins) or replaces everything after a confirmation. The last restore can be undone. Merging adds and updates but never deletes, so something deleted on this device comes back if an older backup still has it.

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
