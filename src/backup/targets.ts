import { backupFileName, type BackupFile } from './format'

/**
 * Somewhere a backup can be sent. Local files are the only target today; a
 * cloud target (for example Google Drive's appDataFolder) can implement the
 * same interface later without touching the export logic.
 */
export interface BackupTarget {
  id: string
  label: string
  isAvailable(): boolean
  save(backup: BackupFile): Promise<'saved' | 'cancelled'>
}

function toFile(backup: BackupFile): File {
  return new File([JSON.stringify(backup, null, 2)], backupFileName(backup.exportedAt), {
    type: 'application/json',
  })
}

/** iOS share sheet, which offers "Save to Files", AirDrop and mail. */
export const shareSheetTarget: BackupTarget = {
  id: 'share',
  label: 'Share or save to Files',
  isAvailable() {
    if (typeof navigator.canShare !== 'function') return false
    const probe = new File(['{}'], 'probe.json', { type: 'application/json' })
    return navigator.canShare({ files: [probe] })
  },
  async save(backup) {
    try {
      await navigator.share({ files: [toFile(backup)], title: 'Weekly Notes backup' })
      return 'saved'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  },
}

export const downloadTarget: BackupTarget = {
  id: 'download',
  label: 'Download file',
  isAvailable: () => true,
  async save(backup) {
    const file = toFile(backup)
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return 'saved'
  },
}

export const backupTargets: BackupTarget[] = [shareSheetTarget, downloadTarget]
