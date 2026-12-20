import { makeBackup, type BackupFile } from './format'
import { LAST_EXPORT_KEY, readAllData } from './store'
import type { BackupTarget } from './targets'
import { getMeta, setMeta } from '../db/repo'

export async function createBackup(): Promise<BackupFile> {
  return makeBackup(await readAllData(), __APP_VERSION__)
}

export async function exportTo(target: BackupTarget): Promise<'saved' | 'cancelled'> {
  const backup = await createBackup()
  const outcome = await target.save(backup)
  if (outcome === 'saved') await setMeta(LAST_EXPORT_KEY, backup.exportedAt)
  return outcome
}

export function getLastExportAt(): Promise<string | undefined> {
  return getMeta<string>(LAST_EXPORT_KEY)
}
