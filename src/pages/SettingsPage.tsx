import { useRef, useState, type ChangeEvent } from 'react'
import { TopBar } from '../components/TopBar'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import { exportTo, getLastExportAt } from '../backup/backup'
import { backupTargets, type BackupTarget } from '../backup/targets'
import { countRecords, parseBackupText, type BackupFile } from '../backup/format'
import { getSnapshot, isEmpty, mergeData, readAllData, replaceAllData, undoLastRestore } from '../backup/store'
import { daysSince, formatTimestamp } from '../lib/dates'
import { isStandalone, requestPersistentStorage } from '../lib/platform'
import { errorText } from '../lib/errors'

const REPO_URL = 'https://github.com/DuaneShaffer/weekly-notes'

async function loadSettings() {
  const [lastExportAt, snapshot, data] = await Promise.all([getLastExportAt(), getSnapshot(), readAllData()])
  const persisted = (await navigator.storage?.persisted?.()) ?? false
  const estimate = await navigator.storage?.estimate?.().catch(() => undefined)
  return { lastExportAt, snapshot, counts: countRecords(data), empty: isEmpty(data), persisted, usage: estimate?.usage }
}

function Counts({ counts }: { counts: ReturnType<typeof countRecords> }) {
  return (
    <dl className="meta-grid">
      <dt>Projects</dt>
      <dd>{counts.projects}</dd>
      <dt>Questions</dt>
      <dd>{counts.questions}</dd>
      <dt>Sessions</dt>
      <dd>{counts.sessions}</dd>
      <dt>Answers</dt>
      <dd>{counts.answers}</dd>
    </dl>
  )
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function SettingsPage() {
  const toast = useToast()
  const { data } = useQuery(loadSettings, [])
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [pending, setPending] = useState<{ backup: BackupFile; fileName: string } | null>(null)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [confirmUndo, setConfirmUndo] = useState(false)

  const targets = backupTargets.filter((t) => t.isAvailable())

  async function runExport(target: BackupTarget) {
    setExportError('')
    try {
      const outcome = await exportTo(target)
      if (outcome === 'saved') toast('Backup exported')
    } catch (e) {
      setExportError(errorText(e, 'The backup could not be exported.'))
    }
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportErrors([])
    const result = parseBackupText(await file.text())
    if (!result.ok) {
      setImportErrors(result.errors)
      return
    }
    setPending({ backup: result.backup, fileName: file.name })
  }

  async function restore(kind: 'merge' | 'replace') {
    if (!pending) return
    setBusy(true)
    try {
      if (kind === 'replace') {
        await replaceAllData(pending.backup.data)
        toast('Backup restored')
      } else {
        const result = await mergeData(pending.backup.data)
        toast(`Merged: ${result.added} added, ${result.updated} updated`)
      }
      setPending(null)
      setConfirmReplace(false)
    } catch (e) {
      setImportErrors([errorText(e, 'The backup could not be restored. Nothing was changed.')])
      setPending(null)
      setConfirmReplace(false)
    } finally {
      setBusy(false)
    }
  }

  async function undo() {
    setBusy(true)
    try {
      await undoLastRestore()
      toast('Restore undone')
    } finally {
      setBusy(false)
      setConfirmUndo(false)
    }
  }

  async function keepData() {
    const granted = await requestPersistentStorage()
    toast(granted ? 'Storage is now persistent' : 'The browser declined. Installing the app usually allows it.')
  }

  return (
    <div className="screen">
      <TopBar back={{ to: '/', label: 'Home' }} title="Settings" />
      <main className="content stack">
        <section className="panel">
          <h2>Back up</h2>
          <p>
            {data?.lastExportAt
              ? `Last backup ${formatTimestamp(data.lastExportAt)} (${daysSince(data.lastExportAt) === 0 ? 'today' : `${daysSince(data.lastExportAt)} days ago`}).`
              : 'No backup has been exported from this device yet.'}{' '}
            The file holds every project, question, session and answer.
          </p>
          {targets.map((target, i) => (
            <button
              key={target.id}
              type="button"
              className={`button block ${i === 0 ? 'primary' : ''}`}
              onClick={() => runExport(target)}
            >
              {target.label}
            </button>
          ))}
          {exportError && (
            <div className="callout warning" role="alert" style={{ marginTop: 12 }}>
              <p>{exportError}</p>
            </div>
          )}
        </section>

        <section className="panel">
          <h2>Restore</h2>
          <p>Open a backup file to merge it with this device’s notes or replace them. You can undo a restore.</p>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={onFile}
            aria-label="Backup file"
          />
          <button type="button" className="button block" onClick={() => fileInput.current?.click()}>
            Choose backup file
          </button>
          {importErrors.length > 0 && (
            <div className="callout warning" role="alert" style={{ marginTop: 12 }}>
              <p>
                <strong>This file can’t be restored.</strong> Nothing was changed.
              </p>
              <ul className="error-list">
                {importErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          {data?.snapshot && (
            <button type="button" className="button block plain" onClick={() => setConfirmUndo(true)}>
              Undo restore from {formatTimestamp(data.snapshot.takenAt)}
            </button>
          )}
        </section>

        <section className="panel">
          <h2>Storage</h2>
          <p>
            Notes are stored only on this device, in this browser. Nothing is sent to a server.
            {data?.usage !== undefined ? ` The app is using about ${formatBytes(data.usage)}.` : ''}
          </p>
          {data && <Counts counts={data.counts} />}
          {isStandalone() && (
            <p className="muted small" style={{ marginTop: 14 }}>
              Removing Weekly Notes from your Home Screen deletes its notes. Export a backup first.
            </p>
          )}
          {data && !data.persisted && (
            <>
              <p className="muted small" style={{ marginTop: 14 }}>
                The browser may clear data from sites you haven’t used in a while.{' '}
                {isStandalone() ? '' : 'Installing the app to your Home Screen protects it. '}
                You can also ask the browser to keep it.
              </p>
              <button type="button" className="button block" onClick={keepData}>
                Keep data on this device
              </button>
            </>
          )}
        </section>

        <section className="panel">
          <h2>About</h2>
          <dl className="meta-grid">
            <dt>Version</dt>
            <dd>
              {__APP_VERSION__} ({__BUILD_DATE__})
            </dd>
            <dt>Mode</dt>
            <dd>{isStandalone() ? 'Installed app' : 'Browser'}</dd>
            <dt>Source</dt>
            <dd>
              <a href={REPO_URL} target="_blank" rel="noreferrer">
                GitHub
              </a>
            </dd>
          </dl>
          {!isStandalone() && (
            <p className="muted small" style={{ marginTop: 14, marginBottom: 0 }}>
              To install on iPhone, open this page in Safari, tap Share, then Add to Home Screen.
            </p>
          )}
        </section>
      </main>

      <Sheet open={!!pending && !confirmReplace} onClose={() => setPending(null)} label="Restore backup">
        {pending && (
          <>
            <h2>Restore this backup?</h2>
            <p>
              {pending.fileName}
              {pending.backup.exportedAt ? `, exported ${formatTimestamp(pending.backup.exportedAt)}` : ''}.
            </p>
            <Counts counts={countRecords(pending.backup.data)} />
            <div className="sheet-actions">
              {data?.empty ? (
                <button type="button" className="button primary block" disabled={busy} onClick={() => restore('replace')}>
                  Restore backup
                </button>
              ) : (
                <>
                  <button type="button" className="button primary block" disabled={busy} onClick={() => restore('merge')}>
                    Merge with this device
                  </button>
                  <p className="muted small" style={{ margin: '-4px 4px 4px' }}>
                    Adds what’s missing. Where both have the same item, the newer edit wins.
                  </p>
                  <button type="button" className="button danger block" disabled={busy} onClick={() => setConfirmReplace(true)}>
                    Replace everything
                  </button>
                </>
              )}
              <button type="button" className="button plain block" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmReplace}
        title="Replace everything on this device?"
        message={
          <>
            <p>These will be replaced by the backup:</p>
            {data && <Counts counts={data.counts} />}
            <p>You can undo this from Settings afterward.</p>
          </>
        }
        confirmLabel="Replace everything"
        danger
        busy={busy}
        onConfirm={() => restore('replace')}
        onCancel={() => {
          setConfirmReplace(false)
          setPending(null)
        }}
      />

      <ConfirmSheet
        open={confirmUndo}
        title="Undo the last restore?"
        message={<p>Everything goes back to how it was just before that restore. Changes made since then are lost.</p>}
        confirmLabel="Undo restore"
        danger
        busy={busy}
        onConfirm={undo}
        onCancel={() => setConfirmUndo(false)}
      />
    </div>
  )
}
