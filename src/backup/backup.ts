import { makeBackup } from './format'
import { readAllData } from './store'
import type { BackupTarget } from './targets'
import { getMeta, setMeta } from '../db/repo'

const LAST_EXPORT_KEY = 'lastExportAt'

export async function exportTo(target: BackupTarget): Promise<'saved' | 'cancelled'> {
  const backup = makeBackup(await readAllData(), __APP_VERSION__)
  const outcome = await target.save(backup)
  if (outcome === 'saved') await setMeta(LAST_EXPORT_KEY, backup.exportedAt)
  return outcome
}

export function getLastExportAt(): Promise<string | undefined> {
  return getMeta<string>(LAST_EXPORT_KEY)
}
